import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Database,
  FilePlus2,
  FileSpreadsheet,
  Printer,
  UserPlus,
} from 'lucide-react';
import { formatINR, formatNumber, t } from '../lib/i18n';
import { seedSampleSheetData } from '../lib/ledgerService';
import { AppView, Invoice, Language, Party } from '../types';
import { MonthlyStatementModal } from './MonthlyStatementModal';

interface DashboardOverviewProps {
  lang: Language;
  parties: Party[];
  invoices: Invoice[];
  isAdmin: boolean;
  onNavigate: (view: AppView) => void;
  onOpenPartyLedger: (partyId: string) => void;
  onOpenInvoiceBuilder: () => void;
  onSelectInvoice: (invoice: Invoice) => void;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  lang,
  parties,
  invoices,
  isAdmin,
  onNavigate,
  onOpenPartyLedger,
  onOpenInvoiceBuilder,
  onSelectInvoice,
}) => {
  const [seeding, setSeeding] = useState(false);
  const [statementOpen, setStatementOpen] = useState(false);

  const metrics = useMemo(() => {
    const customerDue = parties
      .filter((p) => p.partyType === 'customer')
      .reduce((s, p) => s + (p.currentDue || 0), 0);
    const supplierDue = parties
      .filter((p) => p.partyType === 'supplier')
      .reduce((s, p) => s + (p.currentDue || 0), 0);
    const totalPieces = parties.reduce((s, p) => s + (p.totalPieces || 0), 0);
    const totalBilled = parties.reduce((s, p) => s + (p.totalBilled || 0), 0);
    return {
      customerDue,
      supplierDue,
      totalPieces,
      totalBilled,
      invoiceCount: invoices.length,
    };
  }, [parties, invoices]);

  const handleLoadSample = async () => {
    setSeeding(true);
    try {
      await seedSampleSheetData();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Sample Data Banner when Firestore has no parties yet */}
      {isAdmin && parties.length === 0 && (
        <div className="rounded-2xl bg-[#EEF2FF] border border-[#C7D2FE] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-[#1E3A8A]">
              {lang === 'bn'
                ? 'আপনার ফায়ারবেস খাতা প্রস্তুত!'
                : 'Your Firebase Ledger Workspace Is Ready'}
            </h3>
            <p className="text-sm text-[#374151] mt-1">
              {lang === 'bn'
                ? 'দ্রুত শুরু করতে আপনার এক্সেল শিটের S.K.D, Majedul Islam, Lalmiah Rana ও Shaid এর নমুনা হিসাব লোড করতে পারেন।'
                : 'Load the sample sheet records (S.K.D, Majedul Islam, Lalmiah Rana, Shaid) into Firestore or create your first customer.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleLoadSample()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1E40AF] text-white text-xs font-semibold hover:bg-[#1E3A8A] disabled:opacity-60 cursor-pointer"
            >
              <Database className="w-4 h-4" />
              {seeding
                ? lang === 'bn'
                  ? 'লোড হচ্ছে...'
                  : 'Loading...'
                : t(lang, 'loadSampleSheet')}
            </button>
          </div>
        </div>
      )}

      {/* 4-column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="m3-surface rounded-2xl p-5">
          <div className="text-xs font-medium text-[#6B7280]">
            {lang === 'bn' ? 'কাস্টমার বাকি পাওনা' : 'Customer Receivable'}
          </div>
          <div className="text-2xl font-bold font-mono-num text-[#B91C1C] mt-1.5">
            {formatINR(metrics.customerDue)}
          </div>
          <div className="text-xs text-[#6B7280] mt-2">
            {parties.filter((p) => p.partyType === 'customer').length}{' '}
            {t(lang, 'customersOnly')}
          </div>
        </div>

        <div className="m3-surface rounded-2xl p-5">
          <div className="text-xs font-medium text-[#6B7280]">
            {lang === 'bn' ? 'সাপ্লায়ার দেনা' : 'Supplier Payable'}
          </div>
          <div className="text-2xl font-bold font-mono-num text-[#B45309] mt-1.5">
            {formatINR(metrics.supplierDue)}
          </div>
          <div className="text-xs text-[#6B7280] mt-2">
            {parties.filter((p) => p.partyType === 'supplier').length}{' '}
            {t(lang, 'suppliersOnly')}
          </div>
        </div>

        <div className="m3-surface rounded-2xl p-5">
          <div className="text-xs font-medium text-[#6B7280]">
            {t(lang, 'totalPieces')}
          </div>
          <div className="text-2xl font-bold font-mono-num text-[#111827] mt-1.5">
            {formatNumber(metrics.totalPieces)}
          </div>
          <div className="text-xs text-[#6B7280] mt-2">
            {t(lang, 'totalBilled')}:{' '}
            <span className="font-mono-num font-semibold text-[#111827]">
              {formatINR(metrics.totalBilled)}
            </span>
          </div>
        </div>

        <div className="m3-surface rounded-2xl p-5">
          <div className="text-xs font-medium text-[#6B7280]">
            {t(lang, 'navInvoices')}
          </div>
          <div className="text-2xl font-bold font-mono-num text-[#1E40AF] mt-1.5">
            {formatNumber(metrics.invoiceCount)}
          </div>
          <div className="text-xs text-[#6B7280] mt-2">
            {lang === 'bn'
              ? 'QR ভেরিফিকেশন সক্রিয়'
              : 'Printable & QR Verified'}
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      {isAdmin && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('ledger')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1E40AF] text-white text-sm font-semibold hover:bg-[#1E3A8A] transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            {t(lang, 'navLedger')}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('parties')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#D1D5DB] text-[#111827] text-sm font-semibold hover:bg-[#F3F4F6] transition-colors cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            {t(lang, 'addParty')}
          </button>
          <button
            type="button"
            onClick={onOpenInvoiceBuilder}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#EEF2FF] text-[#1E3A8A] text-sm font-semibold hover:bg-[#E0E7FF] transition-colors cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" />
            {t(lang, 'createInvoice')}
          </button>
          {parties.length > 0 && (
            <button
              type="button"
              onClick={() => setStatementOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#D1D5DB] text-[#1E3A8A] text-sm font-semibold hover:bg-[#EEF2FF] transition-colors cursor-pointer"
            >
              <Calendar className="w-4 h-4" />
              {lang === 'bn' ? 'মাসিক হিসাব PDF' : 'Monthly Statement PDF'}
            </button>
          )}
        </div>
      )}

      {/* Two-column Workspace Watchlists */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Party Balances */}
        <div className="lg:col-span-7 m3-surface rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E6F0] flex items-center justify-between">
            <h3 className="text-base font-bold text-[#111827]">
              {lang === 'bn' ? 'পার্টি অনুযায়ী বাকি হিসাব' : 'Party Ledger Balances'}
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('parties')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E40AF] hover:underline cursor-pointer"
            >
              {lang === 'bn' ? 'সব দেখুন' : 'View all'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {parties.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#6B7280]">
              {lang === 'bn' ? 'কোনো পার্টি যুক্ত করা হয়নি।' : 'No parties added yet.'}
            </div>
          ) : (
            <div className="divide-y divide-[#EEF1F7]">
              {parties.slice(0, 6).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onOpenPartyLedger(p.id)}
                  className="w-full px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[#F8FAFF] text-left transition-colors cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-semibold text-[#111827]">
                      {p.name}
                    </div>
                    <div className="text-xs text-[#6B7280] mt-0.5">
                      {p.partyType === 'customer'
                        ? t(lang, 'customer')
                        : t(lang, 'supplier')}{' '}
                      · <span className="font-mono-num">{p.mobile}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold font-mono-num text-[#B91C1C]">
                      {formatINR(p.currentDue)}
                    </div>
                    <div className="text-xs text-[#6B7280] font-mono-num">
                      {formatNumber(p.totalPieces)} pcs
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Recent Invoices */}
        <div className="lg:col-span-5 m3-surface rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E6F0] flex items-center justify-between">
            <h3 className="text-base font-bold text-[#111827]">
              {lang === 'bn' ? 'সাম্প্রতিক ইনভয়েস' : 'Recent Invoices'}
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('invoices')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E40AF] hover:underline cursor-pointer"
            >
              {lang === 'bn' ? 'সব দেখুন' : 'View all'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {invoices.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#6B7280]">
              {lang === 'bn'
                ? 'এখনো কোনো ইনভয়েস তৈরি হয়নি।'
                : 'No invoices issued yet.'}
            </div>
          ) : (
            <div className="divide-y divide-[#EEF1F7]">
              {invoices.slice(0, 6).map((inv) => (
                <button
                  key={inv.id}
                  type="button"
                  onClick={() => onSelectInvoice(inv)}
                  className="w-full px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F8FAFF] text-left transition-colors cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-bold font-mono-num text-[#1E3A8A]">
                      {inv.invoiceNumber}
                    </div>
                    <div className="text-xs text-[#6B7280] mt-0.5">
                      {inv.partyName} · {inv.issueDate}
                    </div>
                  </div>
                  <div className="text-right flex items-center gap-2.5">
                    <div>
                      <div className="text-sm font-bold font-mono-num text-[#111827]">
                        {formatINR(inv.grandTotal)}
                      </div>
                      <div className="text-xs text-[#6B7280]">
                        {t(lang, inv.status)}
                      </div>
                    </div>
                    <Printer className="w-4 h-4 text-[#6B7280]" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {statementOpen && (
        <MonthlyStatementModal
          lang={lang}
          parties={parties}
          initialScope="all"
          onClose={() => setStatementOpen(false)}
        />
      )}
    </div>
  );
};
