import React, { useMemo, useState } from 'react';
import {
  Edit3,
  FileSpreadsheet,
  FileText,
  Plus,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { formatINR, formatNumber, t } from '../lib/i18n';
import {
  createParty,
  deletePartyAndEntries,
  updateParty,
} from '../lib/ledgerService';
import { Language, Party, PartyType } from '../types';

interface PartiesManagerViewProps {
  lang: Language;
  parties: Party[];
  isAdmin: boolean;
  onOpenLedger: (partyId: string) => void;
  onOpenInvoiceForParty: (party: Party) => void;
}

interface PartyFormState {
  name: string;
  partyType: PartyType;
  code: string;
  mobile: string;
  address: string;
  linkedEmail: string;
  openingBalance: string;
}

const emptyForm: PartyFormState = {
  name: '',
  partyType: 'customer',
  code: '',
  mobile: '',
  address: '',
  linkedEmail: '',
  openingBalance: '0',
};

export const PartiesManagerView: React.FC<PartiesManagerViewProps> = ({
  lang,
  parties,
  isAdmin,
  onOpenLedger,
  onOpenInvoiceForParty,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | PartyType>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingParty, setEditingParty] = useState<Party | null>(null);
  const [form, setForm] = useState<PartyFormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return parties.filter((p) => {
      if (typeFilter !== 'all' && p.partyType !== typeFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.mobile.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q) ||
        p.linkedEmail.toLowerCase().includes(q)
      );
    });
  }, [parties, search, typeFilter]);

  const openCreateModal = () => {
    setEditingParty(null);
    setForm(emptyForm);
    setErrorMsg('');
    setModalOpen(true);
  };

  const openEditModal = (party: Party) => {
    setEditingParty(party);
    setForm({
      name: party.name,
      partyType: party.partyType,
      code: party.code,
      mobile: party.mobile,
      address: party.address,
      linkedEmail: party.linkedEmail,
      openingBalance: String(party.openingBalance ?? 0),
    });
    setErrorMsg('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.mobile.trim()) {
      setErrorMsg(
        lang === 'bn'
          ? 'নাম এবং মোবাইল নম্বর আবশ্যক।'
          : 'Party name and mobile number are required.'
      );
      return;
    }

    setSaving(true);
    setErrorMsg('');
    try {
      const payload = {
        name: form.name,
        partyType: form.partyType,
        code: form.code,
        mobile: form.mobile,
        address: form.address,
        linkedEmail: form.linkedEmail,
        openingBalance: Number(form.openingBalance) || 0,
      };
      if (editingParty) {
        await updateParty(editingParty.id, payload);
      } else {
        await createParty(payload);
      }
      setModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save party.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (partyId: string) => {
    setSaving(true);
    try {
      await deletePartyAndEntries(partyId);
      setConfirmDeleteId(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="m3-surface rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t(lang, 'searchPartyPlaceholder')}
              className="w-full h-10 pl-10 pr-4 rounded-xl bg-[#F8F9FC] border border-[#D1D5DB] text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/20 focus:border-[#1E40AF]"
            />
          </div>

          <div className="inline-flex items-center p-1 rounded-xl bg-[#F1F4FA] border border-[#E2E6F0] self-start">
            {(['all', 'customer', 'supplier'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setTypeFilter(tab)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  typeFilter === tab
                    ? 'bg-white text-[#1E3A8A] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {tab === 'all'
                  ? t(lang, 'allParties')
                  : tab === 'customer'
                  ? t(lang, 'customersOnly')
                  : t(lang, 'suppliersOnly')}
              </button>
            ))}
          </div>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1E40AF] text-white text-sm font-semibold hover:bg-[#1E3A8A] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start lg:self-auto"
          >
            <UserPlus className="w-4 h-4" />
            {t(lang, 'addParty')}
          </button>
        )}
      </div>

      {/* Parties Table */}
      <div className="m3-surface rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <UserPlus className="w-10 h-10 text-[#9CA3AF] mx-auto mb-3" />
            <h3 className="text-base font-semibold text-[#111827]">
              {lang === 'bn'
                ? 'কোনো কাস্টমার বা সাপ্লায়ার পাওয়া যায়নি'
                : 'No Customers or Suppliers Found'}
            </h3>
            <p className="text-sm text-[#6B7280] mt-1 max-w-md mx-auto">
              {lang === 'bn'
                ? 'নতুন কাস্টমার বা সাপ্লায়ার তৈরি করে তাদের শাড়ির হিসাব ও ইনভয়েস শুরু করুন।'
                : 'Create a customer or supplier account to maintain their sharee ledger and issue invoices.'}
            </p>
            {isAdmin && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1E40AF] text-white text-sm font-semibold hover:bg-[#1E3A8A] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {t(lang, 'addParty')}
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8F9FC] border-b border-[#E2E6F0] text-xs font-semibold text-[#4B5563]">
                  <th className="py-3.5 px-4">{lang === 'bn' ? 'নাম ও ধরন' : 'Party Name'}</th>
                  <th className="py-3.5 px-4">{lang === 'bn' ? 'যোগাযোগ ও ঠিকানা' : 'Contact & Address'}</th>
                  <th className="py-3.5 px-4 text-right">{t(lang, 'totalPieces')}</th>
                  <th className="py-3.5 px-4 text-right">{t(lang, 'totalBilled')}</th>
                  <th className="py-3.5 px-4 text-right">{t(lang, 'totalPaid')}</th>
                  <th className="py-3.5 px-4 text-right">{t(lang, 'netDue')}</th>
                  <th className="py-3.5 px-4 text-right">{t(lang, 'actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1F7] text-sm">
                {filtered.map((party) => (
                  <tr
                    key={party.id}
                    className="hover:bg-[#F8FAFF] transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => onOpenLedger(party.id)}
                        className="text-left group cursor-pointer"
                      >
                        <div className="font-semibold text-[#111827] group-hover:text-[#1E40AF] transition-colors">
                          {party.name}
                        </div>
                        <div className="text-xs text-[#6B7280] mt-0.5 flex items-center gap-1.5">
                          <span>
                            {party.partyType === 'customer'
                              ? t(lang, 'customer')
                              : t(lang, 'supplier')}
                          </span>
                          {party.code && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num">{party.code}</span>
                            </>
                          )}
                        </div>
                      </button>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-mono-num text-xs font-medium text-[#111827]">
                        {party.mobile}
                      </div>
                      <div className="text-xs text-[#6B7280] max-w-[240px] truncate mt-0.5">
                        {party.address || '—'}
                      </div>
                      {party.linkedEmail && (
                        <div className="text-xs text-[#1E40AF] truncate max-w-[240px]">
                          {party.linkedEmail}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num text-[#374151]">
                      {formatNumber(party.totalPieces)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num text-[#111827]">
                      {formatINR(party.totalBilled)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num text-[#15803D]">
                      {formatINR(party.totalPaid)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num font-bold">
                      <span
                        className={
                          party.currentDue > 0
                            ? 'text-[#B91C1C]'
                            : party.currentDue < 0
                            ? 'text-[#15803D]'
                            : 'text-[#374151]'
                        }
                      >
                        {formatINR(party.currentDue)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenLedger(party.id)}
                          title={t(lang, 'navLedger')}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#EEF2FF] text-[#1E3A8A] text-xs font-semibold hover:bg-[#E0E7FF] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          {lang === 'bn' ? 'খাতা' : 'Ledger'}
                        </button>
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenInvoiceForParty(party)}
                              title={t(lang, 'createInvoice')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F1F4FA] text-[#374151] text-xs font-semibold hover:bg-[#E5E9F2] transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              {lang === 'bn' ? 'বিল' : 'Invoice'}
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(party)}
                              title={t(lang, 'edit')}
                              className="p-1.5 rounded-lg text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827] transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            {confirmDeleteId === party.id ? (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleDelete(party.id)}
                                className="px-2 py-1 rounded-lg bg-[#B91C1C] text-white text-xs font-semibold hover:bg-[#991B1B] cursor-pointer"
                              >
                                {lang === 'bn' ? 'নিশ্চিত?' : 'Confirm'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(party.id)}
                                title={t(lang, 'delete')}
                                className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#FEE2E2] hover:text-[#B91C1C] transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E6F0] rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-[#E2E6F0]">
              <h3 className="text-lg font-bold text-[#111827]">
                {editingParty
                  ? lang === 'bn'
                    ? 'তথ্য সম্পাদনা'
                    : 'Edit Customer / Supplier'
                  : t(lang, 'addParty')}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {errorMsg && (
                <div className="p-3 rounded-xl bg-[#FEE2E2] text-xs font-medium text-[#B91C1C]">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                  {lang === 'bn' ? 'পার্টির ধরন' : 'Account Type'}
                </label>
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F1F4FA]">
                  {(['customer', 'supplier'] as const).map((pt) => (
                    <button
                      key={pt}
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, partyType: pt }))}
                      className={`py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        form.partyType === pt
                          ? 'bg-white text-[#1E3A8A] shadow-xs'
                          : 'text-[#4B5563]'
                      }`}
                    >
                      {t(lang, pt)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                    {lang === 'bn' ? 'নাম *' : 'Party Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. S.K.D"
                    className="w-full h-10 px-3.5 rounded-xl bg-[#F8F9FC] border border-[#D1D5DB] text-sm focus:outline-none focus:border-[#1E40AF]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                    {t(lang, 'partyCode')}
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={form.code}
                    onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
                    placeholder="SKD-01"
                    className="w-full h-10 px-3.5 rounded-xl bg-[#F8F9FC] border border-[#D1D5DB] text-sm font-mono-num focus:outline-none focus:border-[#1E40AF]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                    {t(lang, 'mobile')} *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={30}
                    value={form.mobile}
                    onChange={(e) => setForm((p) => ({ ...p, mobile: e.target.value }))}
                    placeholder="8926400990"
                    className="w-full h-10 px-3.5 rounded-xl bg-[#F8F9FC] border border-[#D1D5DB] text-sm font-mono-num focus:outline-none focus:border-[#1E40AF]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                    {t(lang, 'openingBalance')} (₹)
                  </label>
                  <input
                    type="number"
                    step="1"
                    value={form.openingBalance}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, openingBalance: e.target.value }))
                    }
                    className="w-full h-10 px-3.5 rounded-xl bg-[#F8F9FC] border border-[#D1D5DB] text-sm font-mono-num focus:outline-none focus:border-[#1E40AF]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                  {t(lang, 'address')}
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={form.address}
                  onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                  placeholder="Fulia, Buicha Basak Para, Shantipur, Nadia"
                  className="w-full h-10 px-3.5 rounded-xl bg-[#F8F9FC] border border-[#D1D5DB] text-sm focus:outline-none focus:border-[#1E40AF]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                  {t(lang, 'linkedEmail')}
                </label>
                <input
                  type="email"
                  maxLength={160}
                  value={form.linkedEmail}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, linkedEmail: e.target.value }))
                  }
                  placeholder="customer@gmail.com"
                  className="w-full h-10 px-3.5 rounded-xl bg-[#F8F9FC] border border-[#D1D5DB] text-sm focus:outline-none focus:border-[#1E40AF]"
                />
                <p className="text-[11px] text-[#6B7280] mt-1">
                  {lang === 'bn'
                    ? 'এই গুগল ইমেইল দিয়ে লগইন করলে পার্টি নিজস্ব খাতা ও ইনভয়েস দেখতে পারবে।'
                    : 'If set, signing in with this Google email grants read-only access to this party ledger and invoices.'}
                </p>
              </div>

              <div className="pt-4 border-t border-[#E2E6F0] flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-[#4B5563] hover:bg-[#F3F4F6] cursor-pointer"
                >
                  {t(lang, 'cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#1E40AF] text-white text-sm font-semibold hover:bg-[#1E3A8A] disabled:opacity-60 cursor-pointer"
                >
                  {saving
                    ? lang === 'bn'
                      ? 'সংরক্ষণ হচ্ছে...'
                      : 'Saving...'
                    : t(lang, 'save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
