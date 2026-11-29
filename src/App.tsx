import { useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  FileSpreadsheet,
  FileText,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { DashboardOverview } from './components/DashboardOverview';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InvoiceBuilderModal } from './components/InvoiceBuilderModal';
import { InvoicePrintPreview } from './components/InvoicePrintPreview';
import { InvoicesView } from './components/InvoicesView';
import { LandingAuthView } from './components/LandingAuthView';
import { LedgerSheetView } from './components/LedgerSheetView';
import { PartiesManagerView } from './components/PartiesManagerView';
import { UsersAdminView } from './components/UsersAdminView';
import { VerifyInvoiceView } from './components/VerifyInvoiceView';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import { BUSINESS_INFO, t } from './lib/i18n';
import { syncUserProfileOnLogin } from './lib/ledgerService';
import {
  AppView,
  Invoice,
  Language,
  LedgerEntry,
  Party,
  UserProfile,
} from './types';

function getInitialVerifyCode(): string {
  const params = new URLSearchParams(window.location.search);
  return params.get('verify') || '';
}

function AppShell() {
  const initialVerifyCode = useMemo(() => getInitialVerifyCode(), []);
  const [lang, setLang] = useState<Language>('en');
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [activeView, setActiveView] = useState<AppView>(
    initialVerifyCode ? 'verify' : 'overview'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [parties, setParties] = useState<Party[]>([]);
  const [selectedPartyId, setSelectedPartyId] = useState<string>('');
  const [invoices, setInvoices] = useState<Invoice[]>([]);

  const [invoiceBuilderOpen, setInvoiceBuilderOpen] = useState(false);
  const [invoiceBuilderParty, setInvoiceBuilderParty] = useState<Party | null>(
    null
  );
  const [invoiceBuilderEntries, setInvoiceBuilderEntries] = useState<
    LedgerEntry[]
  >([]);
  const [previewInvoiceId, setPreviewInvoiceId] = useState<string | null>(null);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const synced = await syncUserProfileOnLogin(BUSINESS_INFO.adminEmail);
          setUserProfile(synced.profile);
          setIsAdmin(synced.isAdmin);
        } catch (err) {
          setAuthError(
            err instanceof Error ? err.message : 'Failed to load user profile.'
          );
        }
      } else {
        setUserProfile(null);
        setIsAdmin(false);
        setParties([]);
        setInvoices([]);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Attach Firestore listeners only when authenticated & ready
  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    const userEmail = (firebaseUser.email || '').toLowerCase();
    const partiesQuery = isAdmin
      ? query(collection(db, 'parties'), orderBy('name', 'asc'))
      : query(
          collection(db, 'parties'),
          where('linkedEmail', '==', userEmail)
        );

    const unsubParties = onSnapshot(
      partiesQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Party, 'id'>),
        }));
        list.sort((a, b) => a.name.localeCompare(b.name));
        setParties(list);
        setSelectedPartyId((prev) =>
          prev && list.some((p) => p.id === prev) ? prev : list[0]?.id || ''
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'parties');
      }
    );

    const invoicesQuery = isAdmin
      ? query(collection(db, 'invoices'), orderBy('issueDate', 'desc'))
      : query(
          collection(db, 'invoices'),
          where('partyLinkedEmail', '==', userEmail)
        );

    const unsubInvoices = onSnapshot(
      invoicesQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Invoice, 'id'>),
        }));
        list.sort((a, b) => b.issueDate.localeCompare(a.issueDate));
        setInvoices(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'invoices');
      }
    );

    return () => {
      unsubParties();
      unsubInvoices();
    };
  }, [authReady, firebaseUser, isAdmin]);

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google sign-in failed.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveView('overview');
  };

  const previewInvoice = useMemo(
    () => invoices.find((inv) => inv.id === previewInvoiceId) || null,
    [invoices, previewInvoiceId]
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8F9FC] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-[#1E40AF] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-[#4B5563]">
            {BUSINESS_INFO.name}
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <LandingAuthView
        lang={lang}
        onToggleLang={() => setLang((l) => (l === 'en' ? 'bn' : 'en'))}
        onGoogleSignIn={handleGoogleSignIn}
        authLoading={authLoading}
        authError={authError}
        initialVerifyCode={initialVerifyCode}
      />
    );
  }

  const navItems: Array<{
    id: AppView;
    label: string;
    icon: typeof LayoutDashboard;
    adminOnly?: boolean;
  }> = [
    { id: 'overview', label: t(lang, 'navOverview'), icon: LayoutDashboard },
    { id: 'ledger', label: t(lang, 'navLedger'), icon: FileSpreadsheet },
    { id: 'parties', label: t(lang, 'navParties'), icon: Users, adminOnly: true },
    { id: 'invoices', label: t(lang, 'navInvoices'), icon: FileText },
    { id: 'verify', label: t(lang, 'navVerify'), icon: QrCode },
    { id: 'users', label: t(lang, 'navUsers'), icon: Shield, adminOnly: true },
  ];

  const visibleNavItems = navItems.filter((item) => !item.adminOnly || isAdmin);
  const currentNavLabel =
    visibleNavItems.find((n) => n.id === activeView)?.label || t(lang, 'navOverview');

  return (
    <div className="min-h-screen bg-[#F8F9FC] text-[#111827] flex">
      {/* Desktop Material 3 Navigation Drawer */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col bg-white border-r border-[#E2E6F0] shrink-0 sticky top-0 h-screen">
        <div className="h-16 px-5 border-b border-[#E2E6F0] flex items-center">
          <span className="font-display text-base font-bold tracking-tight text-[#111827] truncate">
            {lang === 'bn' ? BUSINESS_INFO.nameBn : BUSINESS_INFO.name}
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#EEF2FF] text-[#1E3A8A] font-semibold'
                    : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E2E6F0] space-y-3">
          <div className="flex items-center gap-3">
            {firebaseUser.photoURL ? (
              <img
                src={firebaseUser.photoURL}
                alt={firebaseUser.displayName || 'User'}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border border-[#D1D5DB] shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-[#EEF2FF] text-[#1E3A8A] flex items-center justify-center text-xs font-bold shrink-0">
                {(firebaseUser.displayName || 'U')[0].toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#111827] truncate">
                {userProfile?.displayName || firebaseUser.displayName}
              </div>
              <div className="text-[11px] text-[#6B7280] truncate">
                {isAdmin ? t(lang, 'adminBadge') : t(lang, 'portalBadge')} ·{' '}
                {firebaseUser.email}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#F1F4FA] text-[#374151] text-xs font-semibold hover:bg-[#E5E9F2] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            {t(lang, 'signOut')}
          </button>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col z-10 border-r border-[#E2E6F0]">
            <div className="h-16 px-5 border-b border-[#E2E6F0] flex items-center justify-between">
              <span className="font-display text-base font-bold text-[#111827]">
                {lang === 'bn' ? BUSINESS_INFO.nameBn : BUSINESS_INFO.name}
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-[#6B7280]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveView(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                      active
                        ? 'bg-[#EEF2FF] text-[#1E3A8A] font-semibold'
                        : 'text-[#4B5563]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[#E2E6F0]">
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-[#F1F4FA] text-[#374151] text-xs font-semibold"
              >
                <LogOut className="w-4 h-4" />
                {t(lang, 'signOut')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Contextual Top Bar */}
        <header className="no-print h-16 bg-white border-b border-[#E2E6F0] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl text-[#374151] hover:bg-[#F3F4F6]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-[#6B7280] whitespace-nowrap">
                {BUSINESS_INFO.name}
              </span>
              <span className="hidden sm:inline text-[#9CA3AF]" aria-hidden="true">
                /
              </span>
              <h1 className="font-display font-bold text-[#111827] truncate">
                {currentNavLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setLang((l) => (l === 'en' ? 'bn' : 'en'))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F1F4FA] text-[#374151] text-xs font-semibold hover:bg-[#E5E9F2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5" />
              {lang === 'bn' ? 'English' : 'বাংলা'}
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setInvoiceBuilderParty(
                    parties.find((p) => p.id === selectedPartyId) ||
                      parties[0] ||
                      null
                  );
                  setInvoiceBuilderEntries([]);
                  setInvoiceBuilderOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E40AF] text-white text-xs font-semibold hover:bg-[#1E3A8A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                {t(lang, 'createInvoice')}
              </button>
            )}
          </div>
        </header>

        <main
          className={`${
            previewInvoice ? 'no-print ' : ''
          }flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto`}
        >
          {!isAdmin && parties.length === 0 && activeView !== 'verify' && (
            <div className="mb-6 rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] p-5 text-sm text-[#92400E]">
              {lang === 'bn'
                ? `আপনি (${firebaseUser.email}) লগইন করেছেন, কিন্তু আপনার ইমেইলের সাথে এখনো কোনো কাস্টমার বা সাপ্লায়ার খাতা যুক্ত করা হয়নি। অনুগ্রহ করে অ্যাডমিনের সাথে যোগাযোগ করুন অথবা QR কোড যাচাই করুন।`
                : `Signed in as ${firebaseUser.email}. Your account is not yet linked to a Customer or Supplier ledger. Ask Sukdeb Sharee Center admin to link your email, or use Verify QR.`}
            </div>
          )}

          {activeView === 'overview' && (
            <DashboardOverview
              lang={lang}
              parties={parties}
              invoices={invoices}
              isAdmin={isAdmin}
              onNavigate={setActiveView}
              onOpenPartyLedger={(partyId) => {
                setSelectedPartyId(partyId);
                setActiveView('ledger');
              }}
              onOpenInvoiceBuilder={() => {
                setInvoiceBuilderParty(parties[0] || null);
                setInvoiceBuilderEntries([]);
                setInvoiceBuilderOpen(true);
              }}
              onSelectInvoice={(inv) => setPreviewInvoiceId(inv.id)}
            />
          )}

          {activeView === 'ledger' && (
            <LedgerSheetView
              lang={lang}
              parties={parties}
              selectedPartyId={selectedPartyId}
              onSelectParty={setSelectedPartyId}
              isAdmin={isAdmin}
              onCreateInvoiceFromEntries={(party, entries) => {
                setInvoiceBuilderParty(party);
                setInvoiceBuilderEntries(entries);
                setInvoiceBuilderOpen(true);
              }}
            />
          )}

          {activeView === 'parties' && isAdmin && (
            <PartiesManagerView
              lang={lang}
              parties={parties}
              isAdmin={isAdmin}
              onOpenLedger={(partyId) => {
                setSelectedPartyId(partyId);
                setActiveView('ledger');
              }}
              onOpenInvoiceForParty={(party) => {
                setInvoiceBuilderParty(party);
                setInvoiceBuilderEntries([]);
                setInvoiceBuilderOpen(true);
              }}
            />
          )}

          {activeView === 'invoices' && (
            <InvoicesView
              lang={lang}
              invoices={invoices}
              isAdmin={isAdmin}
              onCreateInvoice={() => {
                setInvoiceBuilderParty(parties[0] || null);
                setInvoiceBuilderEntries([]);
                setInvoiceBuilderOpen(true);
              }}
              onSelectInvoice={(inv) => setPreviewInvoiceId(inv.id)}
            />
          )}

          {activeView === 'verify' && (
            <VerifyInvoiceView lang={lang} initialCode={initialVerifyCode} />
          )}

          {activeView === 'users' && isAdmin && (
            <UsersAdminView
              lang={lang}
              parties={parties}
              currentUid={firebaseUser.uid}
            />
          )}
        </main>
      </div>

      {/* Invoice Builder Modal */}
      {invoiceBuilderOpen && isAdmin && (
        <InvoiceBuilderModal
          lang={lang}
          parties={parties}
          initialParty={invoiceBuilderParty}
          initialEntries={invoiceBuilderEntries}
          nextSequenceNumber={invoices.length + 1}
          onClose={() => setInvoiceBuilderOpen(false)}
          onCreated={(newInvoiceId) => {
            setInvoiceBuilderOpen(false);
            setActiveView('invoices');
            setPreviewInvoiceId(newInvoiceId);
          }}
        />
      )}

      {/* Printable Invoice & QR Preview Modal */}
      {previewInvoice && (
        <InvoicePrintPreview
          lang={lang}
          invoice={previewInvoice}
          isAdmin={isAdmin}
          onClose={() => setPreviewInvoiceId(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
