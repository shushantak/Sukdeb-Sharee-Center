import React, { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  Calendar,
  Download,
  Edit3,
  FileText,
  MapPin,
  Phone,
  Plus,
  Printer,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatINR, formatNumber, t } from '../lib/i18n';
import {
  addLedgerEntry,
  deleteLedgerEntry,
  todayIsoDate,
  updateLedgerEntry,
} from '../lib/ledgerService';
import { EntryType, Language, LedgerEntry, Party } from '../types';
import { MonthlyStatementModal } from './MonthlyStatementModal';

interface LedgerSheetViewProps {
  lang: Language;
  parties: Party[];
  selectedPartyId: string;
  onSelectParty: (partyId: string) => void;
  isAdmin: boolean;
  onCreateInvoiceFromEntries: (party: Party, entries: LedgerEntry[]) => void;
}

interface EntryFormState {
  date: string;
  entryType: EntryType;
  description: string;
  quantity: string;
  price: string;
  payment: string;
  remarks: string;
}

export const LedgerSheetView: React.FC<LedgerSheetViewProps> = ({
  lang,
  parties,
  selectedPartyId,
  onSelectParty,
  isAdmin,
  onCreateInvoiceFromEntries,
}) => {
  const [partySearch, setPartySearch] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [loadingEntries, setLoadingEntries] = useState(false);
  const [rowSearch, setRowSearch] = useState('');

  const [entryFormOpen, setEntryFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<LedgerEntry | null>(null);
  const [savingEntry, setSavingEntry] = useState(false);
  const [form, setForm] = useState<EntryFormState>({
    date: todayIsoDate(),
    entryType: 'sale',
    description: '',
    quantity: '',
    price: '',
    payment: '0',
    remarks: '',
  });
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [statementOpen, setStatementOpen] = useState(false);

  const selectedParty = useMemo(
    () => parties.find((p) => p.id === selectedPartyId) || parties[0] || null,
    [parties, selectedPartyId]
  );

  // Instant party autocomplete suggestions (like searching an Excel sheet)
  const matchingParties = useMemo(() => {
    const q = partySearch.trim().toLowerCase();
    if (!q) return parties.slice(0, 12);
    return parties.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.mobile.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q)
    );
  }, [parties, partySearch]);

  useEffect(() => {
    if (!selectedParty) {
      setEntries([]);
      return;
    }

    setLoadingEntries(true);
    const path = `parties/${selectedParty.id}/entries`;
    const q = query(collection(db, path), orderBy('date', 'asc'));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LedgerEntry, 'id'>),
        }));
        setEntries(list);
        setLoadingEntries(false);
      },
      (err) => {
        setLoadingEntries(false);
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );

    return () => unsub();
  }, [selectedParty?.id]);

  // Calculate cumulative running balance across all sorted rows
  const entriesWithRunningBalance = useMemo(() => {
    let running = selectedParty?.openingBalance || 0;
    return entries.map((entry) => {
      const rowTotal = Number(entry.total) || 0;
      const rowPayment = Number(entry.payment) || 0;
      const rowNet = rowTotal - rowPayment;
      running = running + rowNet;
      return {
        ...entry,
        rowNet,
        runningDue: running,
      };
    });
  }, [entries, selectedParty?.openingBalance]);

  const filteredEntries = useMemo(() => {
    const q = rowSearch.trim().toLowerCase();
    if (!q) return entriesWithRunningBalance;
    return entriesWithRunningBalance.filter(
      (r) =>
        r.description.toLowerCase().includes(q) ||
        r.remarks.toLowerCase().includes(q) ||
        r.date.includes(q)
    );
  }, [entriesWithRunningBalance, rowSearch]);

  const totals = useMemo(() => {
    const pieces = filteredEntries.reduce((s, r) => s + (Number(r.quantity) || 0), 0);
    const billed = filteredEntries.reduce((s, r) => s + (Number(r.total) || 0), 0);
    const paid = filteredEntries.reduce((s, r) => s + (Number(r.payment) || 0), 0);
    const opening = rowSearch.trim() ? 0 : selectedParty?.openingBalance || 0;
    const netDue = opening + billed - paid;
    return { pieces, billed, paid, netDue };
  }, [filteredEntries, rowSearch, selectedParty?.openingBalance]);

  const openAddSale = () => {
    setEditingEntry(null);
    setForm({
      date: todayIsoDate(),
      entryType: 'sale',
      description: '',
      quantity: '',
      price: '',
      payment: '0',
      remarks: '',
    });
    setEntryFormOpen(true);
  };

  const openAddPayment = () => {
    setEditingEntry(null);
    setForm({
      date: todayIsoDate(),
      entryType: 'payment',
      description: 'Payment',
      quantity: '0',
      price: '0',
      payment: '',
      remarks: '',
    });
    setEntryFormOpen(true);
  };

  const openEditRow = (entry: LedgerEntry) => {
    setEditingEntry(entry);
    setForm({
      date: entry.date,
      entryType: entry.entryType,
      description: entry.description,
      quantity: String(entry.quantity),
      price: String(entry.price),
      payment: String(entry.payment),
      remarks: entry.remarks,
    });
    setEntryFormOpen(true);
  };

  const computedFormTotal = useMemo(() => {
    if (form.entryType === 'payment') return 0;
    return (Number(form.quantity) || 0) * (Number(form.price) || 0);
  }, [form.entryType, form.quantity, form.price]);

  const computedFormNetDue = useMemo(() => {
    return computedFormTotal - (Number(form.payment) || 0);
  }, [computedFormTotal, form.payment]);

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedParty) return;
    setSavingEntry(true);
    try {
      const payload = {
        date: form.date || todayIsoDate(),
        entryType: form.entryType,
        description:
          form.description.trim() ||
          (form.entryType === 'payment' ? 'Payment' : 'Sharee Lot'),
        quantity: Number(form.quantity) || 0,
        price: Number(form.price) || 0,
        payment: Number(form.payment) || 0,
        remarks: form.remarks,
      };
      if (editingEntry) {
        await updateLedgerEntry(selectedParty, editingEntry.id, payload);
      } else {
        await addLedgerEntry(selectedParty, payload);
      }
      setEntryFormOpen(false);
    } finally {
      setSavingEntry(false);
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    if (!selectedParty) return;
    await deleteLedgerEntry(selectedParty.id, entryId);
    setConfirmDeleteId(null);
  };

  const handleExportCsv = () => {
    if (!selectedParty) return;
    const headers = [
      'Date',
      'Description',
      'Quantity',
      'Rate',
      'Total',
      'Payment',
      'Row Net',
      'Running Due',
      'Demark / Remarks',
    ];
    const rows = entriesWithRunningBalance.map((r) => [
      r.date,
      `"${r.description.replace(/"/g, '""')}"`,
      r.quantity,
      r.price,
      r.total,
      r.payment,
      r.rowNet,
      r.runningDue,
      `"${(r.remarks || '').replace(/"/g, '""')}"`,
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `${selectedParty.name.replace(/\s+/g, '_')}_ledger.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (!selectedParty) {
    return (
      <div className="m3-surface rounded-2xl p-12 text-center">
        <h3 className="text-lg font-bold text-[#111827]">
          {lang === 'bn'
            ? 'এখনো কোনো কাস্টমার বা সাপ্লায়ার নেই'
            : 'No Party Ledger Selected'}
        </h3>
        <p className="text-sm text-[#6B7280] mt-1">
          {lang === 'bn'
            ? 'প্রথমে কাস্টমার বা সাপ্লায়ার তৈরি করুন অথবা ড্যাশবোর্ড থেকে নমুনা ডাটা লোড করুন।'
            : 'Create a customer or supplier in Customers & Suppliers to begin logging sharee entries.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Excel-style Party Search + Sheet Tabs */}
      <div className="no-print m3-surface rounded-2xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3 justify-between">
          <div className="relative flex-1 max-w-xl">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={partySearch}
              onFocus={() => setDropdownOpen(true)}
              onBlur={() => setTimeout(() => setDropdownOpen(false), 180)}
              onChange={(e) => {
                setPartySearch(e.target.value);
                setDropdownOpen(true);
              }}
              placeholder={t(lang, 'searchPartyPlaceholder')}
              className="w-full h-10 pl-10 pr-4 rounded-xl bg-[#F8F9FC] border border-[#D1D5DB] text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/20 focus:border-[#1E40AF]"
            />
            {dropdownOpen && matchingParties.length > 0 && (
              <div className="absolute left-0 right-0 top-12 z-30 bg-white border border-[#D1D5DB] rounded-2xl shadow-lg max-h-72 overflow-y-auto divide-y divide-[#EEF1F7]">
                {matchingParties.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onMouseDown={() => {
                      onSelectParty(p.id);
                      setPartySearch('');
                      setDropdownOpen(false);
                    }}
                    className="w-full px-4 py-2.5 text-left hover:bg-[#EEF2FF] flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <div>
                      <div className="text-sm font-semibold text-[#111827]">
                        {p.name}
                      </div>
                      <div className="text-xs text-[#6B7280]">
                        {p.partyType === 'customer'
                          ? t(lang, 'customer')
                          : t(lang, 'supplier')}{' '}
                        · {p.mobile}
                      </div>
                    </div>
                    <div className="text-right font-mono-num text-xs font-bold text-[#B91C1C]">
                      {formatINR(p.currentDue)}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F1F4FA] text-[#374151] text-xs font-semibold hover:bg-[#E5E9F2] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => setStatementOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F1F4FA] text-[#1E3A8A] text-xs font-semibold hover:bg-[#E5E9F2] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" />
              {lang === 'bn' ? 'মাসিক PDF' : 'Monthly PDF'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F1F4FA] text-[#374151] text-xs font-semibold hover:bg-[#E5E9F2] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              {lang === 'bn' ? 'প্রিন্ট' : 'Print'}
            </button>
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => onCreateInvoiceFromEntries(selectedParty, entries)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EEF2FF] text-[#1E3A8A] text-xs font-semibold hover:bg-[#E0E7FF] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  {t(lang, 'createInvoice')}
                </button>
                <button
                  type="button"
                  onClick={openAddPayment}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#DCFCE7] text-[#15803D] text-xs font-semibold hover:bg-[#BBF7D0] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  {t(lang, 'addPayment')}
                </button>
                <button
                  type="button"
                  onClick={openAddSale}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E40AF] text-white text-xs font-semibold hover:bg-[#1E3A8A] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t(lang, 'addEntry')}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Excel-style horizontal sheet tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-1 pb-0.5">
          {parties.map((p) => {
            const active = p.id === selectedParty.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectParty(p.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#1E40AF] text-white border-[#1E40AF]'
                    : 'bg-[#F8F9FC] text-[#4B5563] border-[#E2E6F0] hover:bg-[#EEF2FF] hover:text-[#1E3A8A]'
                }`}
              >
                {p.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Party Sheet Header Summary */}
      <div className="m3-surface rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div>
            <div className="text-xs font-medium text-[#6B7280] flex items-center gap-2">
              <span>
                {selectedParty.partyType === 'customer'
                  ? t(lang, 'customer')
                  : t(lang, 'supplier')}
              </span>
              {selectedParty.code && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">{selectedParty.code}</span>
                </>
              )}
            </div>
            <h2 className="font-display text-2xl font-bold text-[#111827] mt-0.5">
              {selectedParty.name}
            </h2>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 mt-2 text-xs text-[#4B5563]">
              <span className="inline-flex items-center gap-1.5 font-mono-num">
                <Phone className="w-3.5 h-3.5 text-[#6B7280]" />
                {selectedParty.mobile}
              </span>
              {selectedParty.address && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#6B7280]" />
                  {selectedParty.address}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 lg:gap-6 pt-4 lg:pt-0 border-t lg:border-t-0 border-[#E2E6F0]">
            <div>
              <div className="text-xs text-[#6B7280]">{t(lang, 'totalPieces')}</div>
              <div className="text-lg font-bold font-mono-num text-[#111827] mt-0.5">
                {formatNumber(selectedParty.totalPieces)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#6B7280]">{t(lang, 'totalBilled')}</div>
              <div className="text-lg font-bold font-mono-num text-[#111827] mt-0.5">
                {formatINR(selectedParty.totalBilled)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#6B7280]">{t(lang, 'totalPaid')}</div>
              <div className="text-lg font-bold font-mono-num text-[#15803D] mt-0.5">
                {formatINR(selectedParty.totalPaid)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#6B7280]">{t(lang, 'netDue')}</div>
              <div className="text-lg font-bold font-mono-num text-[#B91C1C] mt-0.5">
                {formatINR(selectedParty.currentDue)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="m3-surface rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 bg-[#F8F9FC] border-b border-[#E2E6F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs font-semibold text-[#374151]">
            {lang === 'bn'
              ? `মোট এন্ট্রি: ${filteredEntries.length} টি`
              : `${filteredEntries.length} Ledger Entries`}
            {selectedParty.openingBalance !== 0 && (
              <span className="ml-3 text-[#6B7280] font-normal">
                · {t(lang, 'openingBalance')}:{' '}
                <strong className="font-mono-num text-[#111827]">
                  {formatINR(selectedParty.openingBalance)}
                </strong>
              </span>
            )}
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={rowSearch}
              onChange={(e) => setRowSearch(e.target.value)}
              placeholder={t(lang, 'searchEntriesPlaceholder')}
              className="w-full h-8 pl-8 pr-3 rounded-lg bg-white border border-[#D1D5DB] text-xs focus:outline-none focus:border-[#1E40AF]"
            />
          </div>
        </div>

        {loadingEntries ? (
          <div className="p-6 space-y-2.5">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-10 rounded-lg bg-[#F1F4FA] animate-pulse"
              />
            ))}
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-semibold text-[#111827]">
              {lang === 'bn'
                ? 'এই খাতায় এখনো কোনো হিসাব লেখা হয়নি'
                : 'No Ledger Entries Yet'}
            </p>
            <p className="text-xs text-[#6B7280] mt-1">
              {lang === 'bn'
                ? 'নতুন শাড়ির হিসাব বা পেমেন্ট যোগ করতে উপরের বাটনে ক্লিক করুন।'
                : 'Click "Add Ledger Entry" or "Record Payment" above to log transactions.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F1F4FA] border-b border-[#DDE2EC] text-xs font-semibold text-[#374151]">
                  <th className="py-3 px-3.5 whitespace-nowrap">{t(lang, 'date')}</th>
                  <th className="py-3 px-3.5">{t(lang, 'description')}</th>
                  <th className="py-3 px-3.5 text-right whitespace-nowrap">
                    {t(lang, 'quantity')}
                  </th>
                  <th className="py-3 px-3.5 text-right whitespace-nowrap">
                    {t(lang, 'price')}
                  </th>
                  <th className="py-3 px-3.5 text-right whitespace-nowrap">
                    {t(lang, 'total')}
                  </th>
                  <th className="py-3 px-3.5 text-right whitespace-nowrap">
                    {t(lang, 'payment')}
                  </th>
                  <th className="py-3 px-3.5 text-right whitespace-nowrap">
                    {t(lang, 'rowNet')}
                  </th>
                  <th className="py-3 px-3.5 text-right whitespace-nowrap">
                    {t(lang, 'due')}
                  </th>
                  <th className="py-3 px-3.5 whitespace-nowrap">{t(lang, 'remarks')}</th>
                  {isAdmin && (
                    <th className="py-3 px-3.5 text-right whitespace-nowrap">
                      {t(lang, 'actions')}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1F7] text-xs sm:text-sm">
                {selectedParty.openingBalance !== 0 && !rowSearch.trim() && (
                  <tr className="bg-[#F8FAFF] text-[#4B5563]">
                    <td className="py-2.5 px-3.5 font-mono-num">—</td>
                    <td className="py-2.5 px-3.5 font-medium">
                      {t(lang, 'openingBalance')}
                    </td>
                    <td className="py-2.5 px-3.5 text-right font-mono-num">—</td>
                    <td className="py-2.5 px-3.5 text-right font-mono-num">—</td>
                    <td className="py-2.5 px-3.5 text-right font-mono-num">—</td>
                    <td className="py-2.5 px-3.5 text-right font-mono-num">—</td>
                    <td className="py-2.5 px-3.5 text-right font-mono-num">—</td>
                    <td className="py-2.5 px-3.5 text-right font-mono-num font-semibold text-[#111827]">
                      {formatINR(selectedParty.openingBalance)}
                    </td>
                    <td className="py-2.5 px-3.5">—</td>
                    {isAdmin && <td className="py-2.5 px-3.5" />}
                  </tr>
                )}

                {filteredEntries.map((row) => {
                  const isPay = row.entryType === 'payment';
                  return (
                    <tr
                      key={row.id}
                      className={`hover:bg-[#F8FAFF] transition-colors ${
                        isPay ? 'bg-[#F0FDF4]/50' : ''
                      }`}
                    >
                      <td className="py-2.5 px-3.5 font-mono-num text-[#374151] whitespace-nowrap">
                        {row.date}
                      </td>
                      <td className="py-2.5 px-3.5 font-medium text-[#111827]">
                        {row.description}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono-num text-[#374151]">
                        {row.quantity > 0 ? formatNumber(row.quantity) : '—'}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono-num text-[#374151]">
                        {row.price > 0 ? formatINR(row.price) : '—'}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono-num font-medium text-[#111827]">
                        {row.total > 0 ? formatINR(row.total) : '0'}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono-num font-semibold text-[#15803D]">
                        {row.payment > 0 ? formatINR(row.payment) : '0'}
                      </td>
                      <td
                        className={`py-2.5 px-3.5 text-right font-mono-num ${
                          row.rowNet < 0 ? 'text-[#15803D]' : 'text-[#374151]'
                        }`}
                      >
                        {formatINR(row.rowNet)}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono-num font-bold text-[#111827]">
                        {formatINR(row.runningDue)}
                      </td>
                      <td className="py-2.5 px-3.5 text-[#4B5563] font-mono-num text-xs">
                        {row.remarks || '—'}
                      </td>
                      {isAdmin && (
                        <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditRow(row)}
                              title={t(lang, 'edit')}
                              className="p-1.5 rounded-lg text-[#4B5563] hover:bg-[#EEF2FF] hover:text-[#1E40AF] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            {confirmDeleteId === row.id ? (
                              <button
                                type="button"
                                onClick={() => void handleDeleteEntry(row.id)}
                                className="px-2 py-1 rounded bg-[#B91C1C] text-white text-[11px] font-semibold cursor-pointer"
                              >
                                {lang === 'bn' ? 'মুছুন' : 'Confirm'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(row.id)}
                                title={t(lang, 'delete')}
                                className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#FEE2E2] hover:text-[#B91C1C] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-[#EEF2FF] border-t-2 border-[#C7D2FE] text-xs sm:text-sm font-bold text-[#111827]">
                  <td className="py-3 px-3.5" colSpan={2}>
                    {lang === 'bn' ? 'সর্বমোট হিসাব (Total)' : 'Sheet Totals'}
                  </td>
                  <td className="py-3 px-3.5 text-right font-mono-num">
                    {formatNumber(totals.pieces)}
                  </td>
                  <td className="py-3 px-3.5 text-right font-mono-num">—</td>
                  <td className="py-3 px-3.5 text-right font-mono-num">
                    {formatINR(totals.billed)}
                  </td>
                  <td className="py-3 px-3.5 text-right font-mono-num text-[#15803D]">
                    {formatINR(totals.paid)}
                  </td>
                  <td className="py-3 px-3.5 text-right font-mono-num">—</td>
                  <td className="py-3 px-3.5 text-right font-mono-num text-[#B91C1C]">
                    {formatINR(totals.netDue)}
                  </td>
                  <td className="py-3 px-3.5" colSpan={isAdmin ? 2 : 1} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Entry Modal */}
      {entryFormOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E6F0] rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-[#E2E6F0]">
              <h3 className="text-lg font-bold text-[#111827]">
                {editingEntry
                  ? lang === 'bn'
                    ? 'এন্ট্রি সম্পাদনা'
                    : 'Edit Ledger Entry'
                  : form.entryType === 'payment'
                  ? t(lang, 'addPayment')
                  : t(lang, 'addEntry')}
              </h3>
              <button
                type="button"
                onClick={() => setEntryFormOpen(false)}
                className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEntry} className="mt-5 space-y-4">
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F1F4FA]">
                {(['sale', 'payment'] as const).map((et) => (
                  <button
                    key={et}
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        entryType: et,
                        description:
                          et === 'payment'
                            ? prev.description || 'Payment'
                            : prev.description === 'Payment'
                            ? ''
                            : prev.description,
                      }))
                    }
                    className={`py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      form.entryType === et
                        ? 'bg-white text-[#1E3A8A] shadow-xs'
                        : 'text-[#4B5563]'
                    }`}
                  >
                    {et === 'sale'
                      ? lang === 'bn'
                        ? 'শাড়ির চালান / বিল'
                        : 'Sharee Lot / Bill'
                      : lang === 'bn'
                      ? 'পেমেন্ট জমা'
                      : 'Payment Receipt'}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                    {t(lang, 'date')} *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
                    className="w-full h-10 px-3 rounded-xl bg-[#F8F9FC] border border-[#D1D5DB] text-sm font-mono-num focus:outline-none focus:border-[#1E40AF]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                    {t(lang, 'remarks')}
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={form.remarks}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, remarks: e.target.value }))
                    }
                    placeholder="e.g. 3Cartun, 1153"
                    className="w-full h-10 px-3 rounded-xl bg-[#F8F9FC] border border-[#D1D5DB] text-sm font-mono-num focus:outline-none focus:border-[#1E40AF]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                  {t(lang, 'description')} *
                </label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={form.description}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, description: e.target.value }))
                  }
                  placeholder={
                    form.entryType === 'payment'
                      ? 'Payment / Bank Transfer'
                      : 'e.g. Jori, Mamun, Shamim, Jamdani'
                  }
                  className="w-full h-10 px-3.5 rounded-xl bg-[#F8F9FC] border border-[#D1D5DB] text-sm focus:outline-none focus:border-[#1E40AF]"
                />
              </div>

              {form.entryType === 'sale' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                      {t(lang, 'quantity')}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      required
                      value={form.quantity}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, quantity: e.target.value }))
                      }
                      placeholder="60"
                      className="w-full h-10 px-3.5 rounded-xl bg-[#F8F9FC] border border-[#D1D5DB] text-sm font-mono-num focus:outline-none focus:border-[#1E40AF]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                      {t(lang, 'price')} (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={form.price}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, price: e.target.value }))
                      }
                      placeholder="600"
                      className="w-full h-10 px-3.5 rounded-xl bg-[#F8F9FC] border border-[#D1D5DB] text-sm font-mono-num focus:outline-none focus:border-[#1E40AF]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                  {t(lang, 'payment')} (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.payment}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, payment: e.target.value }))
                  }
                  placeholder="0"
                  className="w-full h-10 px-3.5 rounded-xl bg-[#F8F9FC] border border-[#D1D5DB] text-sm font-mono-num focus:outline-none focus:border-[#1E40AF]"
                />
              </div>

              {/* Live Calculation Strip */}
              <div className="p-3.5 rounded-2xl bg-[#F1F4FA] border border-[#E2E6F0] flex items-center justify-between text-xs">
                <div>
                  <span className="text-[#4B5563]">{t(lang, 'total')}: </span>
                  <strong className="font-mono-num text-[#111827]">
                    {formatINR(computedFormTotal)}
                  </strong>
                </div>
                <div>
                  <span className="text-[#4B5563]">{t(lang, 'rowNet')}: </span>
                  <strong
                    className={`font-mono-num ${
                      computedFormNetDue < 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {formatINR(computedFormNetDue)}
                  </strong>
                </div>
              </div>

              <div className="pt-4 border-t border-[#E2E6F0] flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEntryFormOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-[#4B5563] hover:bg-[#F3F4F6] cursor-pointer"
                >
                  {t(lang, 'cancel')}
                </button>
                <button
                  type="submit"
                  disabled={savingEntry}
                  className="px-5 py-2 rounded-xl bg-[#1E40AF] text-white text-sm font-semibold hover:bg-[#1E3A8A] disabled:opacity-60 cursor-pointer"
                >
                  {savingEntry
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

      {statementOpen && (
        <MonthlyStatementModal
          lang={lang}
          parties={parties}
          initialScope="party"
          initialPartyId={selectedParty.id}
          initialEntriesForParty={entries}
          onClose={() => setStatementOpen(false)}
        />
      )}
    </div>
  );
};
