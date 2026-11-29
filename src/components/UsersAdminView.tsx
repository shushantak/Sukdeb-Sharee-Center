import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { Check, Shield, Users } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { adminUpdateUserRoleAndParty } from '../lib/ledgerService';
import { BUSINESS_INFO, t } from '../lib/i18n';
import { Language, Party, UserProfile, UserRole } from '../types';

interface UsersAdminViewProps {
  lang: Language;
  parties: Party[];
  currentUid: string;
}

export const UsersAdminView: React.FC<UsersAdminViewProps> = ({
  lang,
  parties,
  currentUid,
}) => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [drafts, setDrafts] = useState<
    Record<string, { role: UserRole; partyId: string }>
  >({});
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [savedUid, setSavedUid] = useState<string | null>(null);

  useEffect(() => {
    const q = query(collection(db, 'users'), orderBy('displayName', 'asc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as UserProfile);
        setUsers(list);
        const nextDrafts: Record<string, { role: UserRole; partyId: string }> =
          {};
        list.forEach((u) => {
          nextDrafts[u.uid] = { role: u.role, partyId: u.partyId || '' };
        });
        setDrafts(nextDrafts);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'users');
      }
    );
    return () => unsub();
  }, []);

  const handleSaveUser = async (user: UserProfile) => {
    const draft = drafts[user.uid];
    if (!draft) return;
    setSavingUid(user.uid);
    try {
      await adminUpdateUserRoleAndParty(user, draft.role, draft.partyId);
      setSavedUid(user.uid);
      setTimeout(() => setSavedUid(null), 2000);
    } finally {
      setSavingUid(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="m3-surface rounded-2xl p-6 flex items-start gap-4">
        <div className="w-11 h-11 rounded-2xl bg-[#EEF2FF] text-[#1E40AF] flex items-center justify-center shrink-0">
          <Shield className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-[#111827]">
            {lang === 'bn'
              ? 'ইউজার রোল ও পার্টি অ্যাক্সেস নিয়ন্ত্রণ'
              : 'User Roles & Portal Access'}
          </h2>
          <p className="text-sm text-[#4B5563] mt-1">
            {lang === 'bn'
              ? 'গুগল দিয়ে লগইন করা ইউজারদের রোল (অ্যাডমিন / কাস্টমার / সাপ্লায়ার) পরিবর্তন করুন এবং নির্দিষ্ট খাতার সাথে যুক্ত করুন।'
              : 'Assign roles to signed-in Google users and link them to their Customer or Supplier ledger so they can view their own statements and QR invoices.'}
          </p>
        </div>
      </div>

      <div className="m3-surface rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-12 rounded-xl bg-[#F1F4FA] animate-pulse"
              />
            ))}
          </div>
        ) : users.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="w-10 h-10 text-[#9CA3AF] mx-auto mb-3" />
            <p className="text-sm text-[#6B7280]">
              {lang === 'bn'
                ? 'কোনো নিবন্ধিত ইউজার পাওয়া যায়নি।'
                : 'No registered users yet.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8F9FC] border-b border-[#E2E6F0] text-xs font-semibold text-[#4B5563]">
                  <th className="py-3.5 px-4">{lang === 'bn' ? 'ইউজার' : 'User'}</th>
                  <th className="py-3.5 px-4">{lang === 'bn' ? 'রোল' : 'Role'}</th>
                  <th className="py-3.5 px-4">
                    {lang === 'bn' ? 'সংযুক্ত পার্টি খাতা' : 'Linked Party Ledger'}
                  </th>
                  <th className="py-3.5 px-4 text-right">{t(lang, 'actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1F7] text-sm">
                {users.map((u) => {
                  const isPrimaryAdmin =
                    u.email.toLowerCase() === BUSINESS_INFO.adminEmail.toLowerCase();
                  const draft = drafts[u.uid] || {
                    role: u.role,
                    partyId: u.partyId || '',
                  };
                  return (
                    <tr key={u.uid} className="hover:bg-[#F8FAFF]">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#111827]">
                          {u.displayName}
                          {u.uid === currentUid && (
                            <span className="ml-2 text-xs font-normal text-[#1E40AF]">
                              (You)
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#6B7280]">{u.email}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          disabled={isPrimaryAdmin}
                          value={draft.role}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [u.uid]: {
                                ...draft,
                                role: e.target.value as UserRole,
                              },
                            }))
                          }
                          className="h-9 px-3 rounded-lg bg-[#F8F9FC] border border-[#D1D5DB] text-xs font-medium disabled:opacity-60"
                        >
                          <option value="customer">{t(lang, 'customer')}</option>
                          <option value="supplier">{t(lang, 'supplier')}</option>
                          <option value="admin">{t(lang, 'adminBadge')}</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          value={draft.partyId}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [u.uid]: {
                                ...draft,
                                partyId: e.target.value,
                              },
                            }))
                          }
                          className="h-9 px-3 rounded-lg bg-[#F8F9FC] border border-[#D1D5DB] text-xs max-w-[240px]"
                        >
                          <option value="">
                            {lang === 'bn' ? 'কোনোটি নয়' : '— Not linked —'}
                          </option>
                          {parties.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.mobile})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          disabled={savingUid === u.uid}
                          onClick={() => void handleSaveUser(u)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1E40AF] text-white text-xs font-semibold hover:bg-[#1E3A8A] disabled:opacity-50 cursor-pointer"
                        >
                          {savedUid === u.uid ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              {lang === 'bn' ? 'সেভ হয়েছে' : 'Saved'}
                            </>
                          ) : savingUid === u.uid ? (
                            '...'
                          ) : (
                            t(lang, 'save')
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
