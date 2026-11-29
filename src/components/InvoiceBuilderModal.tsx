import React, { useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { formatINR, formatNumber, t } from '../lib/i18n';
import { createInvoiceAtomic, todayIsoDate } from '../lib/ledgerService';
import { InvoiceItem, Language, LedgerEntry, Party } from '../types';

interface InvoiceBuilderModalProps {
  lang: Language;
  parties: Party[];
  initialParty?: Party | null;
  initialEntries?: LedgerEntry[];
  nextSequenceNumber: number;
  onClose: () => void;
  onCreated: (invoiceId: string) => void;
}

export const InvoiceBuilderModal: React.FC<InvoiceBuilderModalProps> = ({
  lang,
  parties,
  initialParty = null,
  initialEntries = [],
  nextSequenceNumber,
  onClose,
  onCreated,
}) => {
  const defaultParty = initialParty || parties[0] || null;
  const [partyId, setPartyId] = useState<string>(defaultParty?.id || '');

  const defaultItems: InvoiceItem[] = useMemo(() => {
    const saleEntries = initialEntries.filter((e) => e.entryType === 'sale');
    if (saleEntries.length > 0) {
      return saleEntries.slice(0, 50).map((e) => ({
        date: e.date,
        description: e.description,
        quantity: e.quantity,
        price: e.price,
        amount: e.total,
        remarks: e.remarks,
      }));
    }
    return [
      {
        date: todayIsoDate(),
        description: '',
        quantity: 10,
        price: 600,
        amount: 6000,
        remarks: '',
      },
    ];
  }, [initialEntries]);

  const [items, setItems] = useState<InvoiceItem[]>(defaultItems);
  const [invoiceNumber, setInvoiceNumber] = useState(
    `SSC-${new Date().getFullYear()}-${String(nextSequenceNumber).padStart(4, '0')}`
  );
  const [issueDate, setIssueDate] = useState(todayIsoDate());
  const [dueDate, setDueDate] = useState('');
  const [discount, setDiscount] = useState('0');
  const [shippingCharge, setShippingCharge] = useState('0');
  const [taxPercent, setTaxPercent] = useState('0');
  const [includePreviousDue, setIncludePreviousDue] = useState(false);
  const [paidAmount, setPaidAmount] = useState(() => {
    if (initialEntries.length > 0) {
      const paidSum = initialEntries.reduce((s, e) => s + (e.payment || 0), 0);
      return String(paidSum);
    }
    return '0';
  });
  const [notes, setNotes] = useState(
    'Goods once sold are subject to Shantipur wholesale terms. Scan QR code to verify authenticity.'
  );
  const [alsoAddToLedger, setAlsoAddToLedger] = useState(
    initialEntries.length === 0
  );
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const selectedParty = useMemo(
    () => parties.find((p) => p.id === partyId) || null,
    [parties, partyId]
  );

  const calculations = useMemo(() => {
    const subtotal = items.reduce(
      (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.price) || 0),
      0
    );
    const totalPieces = items.reduce(
      (sum, item) => sum + (Number(item.quantity) || 0),
      0
    );
    const disc = Math.max(0, Number(discount) || 0);
    const ship = Math.max(0, Number(shippingCharge) || 0);
    const taxPct = Math.max(0, Number(taxPercent) || 0);
    const taxable = Math.max(0, subtotal - disc + ship);
    const taxAmount = Math.round(((taxable * taxPct) / 100) * 100) / 100;
    const prevDue = includePreviousDue ? selectedParty?.currentDue || 0 : 0;
    const grandTotal = Math.round((taxable + taxAmount + prevDue) * 100) / 100;
    const paid = Math.max(0, Number(paidAmount) || 0);
    const balanceDue = Math.round((grandTotal - paid) * 100) / 100;
    return {
      subtotal,
      totalPieces,
      disc,
      ship,
      taxPct,
      taxAmount,
      prevDue,
      grandTotal,
      paid,
      balanceDue,
    };
  }, [
    items,
    discount,
    shippingCharge,
    taxPercent,
    includePreviousDue,
    selectedParty?.currentDue,
    paidAmount,
  ]);

  const updateRow = (idx: number, patch: Partial<InvoiceItem>) => {
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, ...patch };
        next.amount =
          Math.round((Number(next.quantity) || 0) * (Number(next.price) || 0) * 100) /
          100;
        return next;
      })
    );
  };

  const addRow = () => {
    if (items.length >= 50) return;
    setItems((prev) => [
      ...prev,
      {
        date: issueDate,
        description: '',
        quantity: 1,
        price: 0,
        amount: 0,
        remarks: '',
      },
    ]);
  };

  const removeRow = (idx: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedParty) {
      setErrorMsg(
        lang === 'bn'
          ? 'দয়া করে একজন কাস্টমার বা সাপ্লায়ার নির্বাচন করুন।'
          : 'Please select a customer or supplier.'
      );
      return;
    }
    const validItems = items.filter((it) => it.description.trim() !== '');
    if (validItems.length === 0) {
      setErrorMsg(
        lang === 'bn'
          ? 'অন্তত একটি শাড়ির বিবরণী লিখুন।'
          : 'Please enter a description for at least one line item.'
      );
      return;
    }

    setSaving(true);
    setErrorMsg('');
    try {
      const { invoiceId } = await createInvoiceAtomic({
        party: selectedParty,
        invoiceNumber,
        issueDate,
        dueDate,
        items: validItems,
        discount: calculations.disc,
        shippingCharge: calculations.ship,
        taxPercent: calculations.taxPct,
        previousDue: calculations.prevDue,
        paidAmount: calculations.paid,
        notes,
        alsoAddToLedger,
      });
      onCreated(invoiceId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to generate invoice.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6">
      <div className="bg-white border border-[#E2E6F0] rounded-3xl max-w-5xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E6F0] flex items-center justify-between bg-[#F8F9FC]">
          <div>
            <h3 className="text-lg font-bold text-[#111827]">
              {t(lang, 'createInvoice')}
            </h3>
            <p className="text-xs text-[#6B7280]">
              {lang === 'bn'
                ? 'ইনভয়েস তৈরি হলে স্বয়ংক্রিয়ভাবে QR যাচাই কোড তৈরি হবে।'
                : 'Generates a printable A4 invoice with a verifiable QR code.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-[#6B7280] hover:bg-[#E5E7EB] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-6 space-y-6"
        >
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-[#FEE2E2] text-xs font-medium text-[#B91C1C]">
              {errorMsg}
            </div>
          )}

          {/* Header Metadata */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                {lang === 'bn' ? 'কাস্টমার / সাপ্লায়ার *' : 'Customer / Supplier *'}
              </label>
              <select
                value={partyId}
                onChange={(e) => setPartyId(e.target.value)}
                required
                className="w-full h-10 px-3 rounded-xl bg-[#F8F9FC] border border-[#D1D5DB] text-sm focus:outline-none focus:border-[#1E40AF]"
              >
                <option value="">
                  {lang === 'bn' ? 'নির্বাচন করুন...' : 'Select party...'}
                </option>
                {parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.mobile})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                {t(lang, 'invoiceNumber')} *
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#F8F9FC] border border-[#D1D5DB] text-sm font-mono-num focus:outline-none focus:border-[#1E40AF]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                {t(lang, 'issueDate')} *
              </label>
              <input
                type="date"
                required
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#F8F9FC] border border-[#D1D5DB] text-sm font-mono-num focus:outline-none focus:border-[#1E40AF]"
              />
            </div>
          </div>

          {selectedParty && (
            <div className="p-3.5 rounded-2xl bg-[#F1F4FA] border border-[#E2E6F0] flex flex-wrap items-center justify-between gap-3 text-xs text-[#374151]">
              <div>
                <strong>{selectedParty.name}</strong> · {selectedParty.mobile} ·{' '}
                {selectedParty.address || '—'}
              </div>
              <div className="font-mono-num">
                {lang === 'bn' ? 'খাতার বর্তমান বাকি' : 'Current Ledger Due'}:{' '}
                <strong className="text-[#B91C1C]">
                  {formatINR(selectedParty.currentDue)}
                </strong>
              </div>
            </div>
          )}

          {/* Line Items */}
          <div className="border border-[#E2E6F0] rounded-2xl overflow-hidden">
            <div className="px-4 py-3 bg-[#F8F9FC] border-b border-[#E2E6F0] flex items-center justify-between">
              <span className="text-xs font-bold text-[#374151]">
                {lang === 'bn' ? 'শাড়ির আইটেম তালিকা' : 'Itemized Sharee Rows'} (
                {items.length}/50)
              </span>
              <button
                type="button"
                onClick={addRow}
                disabled={items.length >= 50}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#EEF2FF] text-[#1E3A8A] text-xs font-semibold hover:bg-[#E0E7FF] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {lang === 'bn' ? 'আইটেম যোগ করুন' : 'Add Row'}
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E6F0] text-[11px] font-semibold text-[#6B7280] bg-white">
                    <th className="py-2.5 px-3 w-36">{t(lang, 'date')}</th>
                    <th className="py-2.5 px-3 min-w-[180px]">
                      {t(lang, 'description')}
                    </th>
                    <th className="py-2.5 px-3 w-24 text-right">
                      {t(lang, 'quantity')}
                    </th>
                    <th className="py-2.5 px-3 w-28 text-right">
                      {t(lang, 'price')}
                    </th>
                    <th className="py-2.5 px-3 w-28 text-right">
                      {t(lang, 'total')}
                    </th>
                    <th className="py-2.5 px-3 w-32">{t(lang, 'remarks')}</th>
                    <th className="py-2.5 px-2 w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1F7] text-xs">
                  {items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="p-2">
                        <input
                          type="date"
                          value={item.date}
                          onChange={(e) => updateRow(idx, { date: e.target.value })}
                          className="w-full h-9 px-2 rounded-lg bg-[#F8F9FC] border border-[#D1D5DB] font-mono-num"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          required
                          maxLength={180}
                          value={item.description}
                          onChange={(e) =>
                            updateRow(idx, { description: e.target.value })
                          }
                          placeholder="e.g. Jori / Jamdani Sharee"
                          className="w-full h-9 px-2.5 rounded-lg bg-[#F8F9FC] border border-[#D1D5DB]"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={item.quantity}
                          onChange={(e) =>
                            updateRow(idx, { quantity: Number(e.target.value) })
                          }
                          className="w-full h-9 px-2 rounded-lg bg-[#F8F9FC] border border-[#D1D5DB] text-right font-mono-num"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.price}
                          onChange={(e) =>
                            updateRow(idx, { price: Number(e.target.value) })
                          }
                          className="w-full h-9 px-2 rounded-lg bg-[#F8F9FC] border border-[#D1D5DB] text-right font-mono-num"
                        />
                      </td>
                      <td className="p-2 text-right font-mono-num font-semibold text-[#111827]">
                        {formatINR(
                          (Number(item.quantity) || 0) * (Number(item.price) || 0)
                        )}
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          maxLength={120}
                          value={item.remarks}
                          onChange={(e) =>
                            updateRow(idx, { remarks: e.target.value })
                          }
                          placeholder="3Cartun"
                          className="w-full h-9 px-2 rounded-lg bg-[#F8F9FC] border border-[#D1D5DB] font-mono-num"
                        />
                      </td>
                      <td className="p-2 text-center">
                        <button
                          type="button"
                          onClick={() => removeRow(idx)}
                          disabled={items.length <= 1}
                          className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-[#B91C1C] disabled:opacity-30 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Billing Breakdown + Notes */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                    {t(lang, 'dueDate')}
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[#F8F9FC] border border-[#D1D5DB] text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                    {t(lang, 'paidAmount')} (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[#F8F9FC] border border-[#D1D5DB] text-sm font-mono-num font-semibold text-[#15803D]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                  {t(lang, 'notes')}
                </label>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full p-3 rounded-xl bg-[#F8F9FC] border border-[#D1D5DB] text-xs"
                />
              </div>

              <div className="space-y-2.5 pt-1">
                {selectedParty && selectedParty.currentDue !== 0 && (
                  <label className="flex items-center gap-2.5 text-xs text-[#374151] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includePreviousDue}
                      onChange={(e) => setIncludePreviousDue(e.target.checked)}
                      className="w-4 h-4 rounded accent-[#1E40AF]"
                    />
                    <span>
                      {lang === 'bn'
                        ? `আগের বাকি (${formatINR(selectedParty.currentDue)}) ইনভয়েসে যুক্ত করুন`
                        : `Carry forward previous ledger due (${formatINR(selectedParty.currentDue)})`}
                    </span>
                  </label>
                )}

                <label className="flex items-center gap-2.5 text-xs text-[#374151] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={alsoAddToLedger}
                    onChange={(e) => setAlsoAddToLedger(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#1E40AF]"
                  />
                  <span>
                    {lang === 'bn'
                      ? 'এই ইনভয়েসটি স্বয়ংক্রিয়ভাবে পার্টির খাতায় (লেজারে) যোগ করুন'
                      : 'Also record this invoice as a new entry in the party ledger'}
                  </span>
                </label>
              </div>
            </div>

            <div className="lg:col-span-5 bg-[#F8F9FC] border border-[#E2E6F0] rounded-2xl p-5 space-y-3">
              <div className="flex justify-between text-xs text-[#4B5563]">
                <span>
                  {t(lang, 'totalPieces')} ({formatNumber(calculations.totalPieces)} pcs)
                </span>
                <span className="font-mono-num font-semibold text-[#111827]">
                  {formatINR(calculations.subtotal)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="text-[#4B5563]">{t(lang, 'discount')} (₹)</span>
                <input
                  type="number"
                  min="0"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-28 h-8 px-2.5 rounded-lg bg-white border border-[#D1D5DB] text-right font-mono-num"
                />
              </div>

              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="text-[#4B5563]">{t(lang, 'shipping')} (₹)</span>
                <input
                  type="number"
                  min="0"
                  value={shippingCharge}
                  onChange={(e) => setShippingCharge(e.target.value)}
                  className="w-28 h-8 px-2.5 rounded-lg bg-white border border-[#D1D5DB] text-right font-mono-num"
                />
              </div>

              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="text-[#4B5563]">
                  {t(lang, 'taxPercent')} ({formatINR(calculations.taxAmount)})
                </span>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={taxPercent}
                  onChange={(e) => setTaxPercent(e.target.value)}
                  className="w-28 h-8 px-2.5 rounded-lg bg-white border border-[#D1D5DB] text-right font-mono-num"
                />
              </div>

              {includePreviousDue && (
                <div className="flex justify-between text-xs text-[#4B5563]">
                  <span>{t(lang, 'previousDue')}</span>
                  <span className="font-mono-num font-semibold text-[#111827]">
                    {formatINR(calculations.prevDue)}
                  </span>
                </div>
              )}

              <div className="pt-3 border-t border-[#DDE2EC] flex justify-between text-sm font-bold text-[#111827]">
                <span>{t(lang, 'grandTotal')}</span>
                <span className="font-mono-num text-base">
                  {formatINR(calculations.grandTotal)}
                </span>
              </div>

              <div className="flex justify-between text-xs font-semibold text-[#15803D]">
                <span>{t(lang, 'paidAmount')}</span>
                <span className="font-mono-num">
                  -{formatINR(calculations.paid)}
                </span>
              </div>

              <div className="pt-2 border-t border-[#DDE2EC] flex justify-between text-sm font-bold text-[#B91C1C]">
                <span>{t(lang, 'balanceDue')}</span>
                <span className="font-mono-num text-base">
                  {formatINR(calculations.balanceDue)}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[#E2E6F0] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#4B5563] hover:bg-[#F3F4F6] cursor-pointer"
            >
              {t(lang, 'cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-xl bg-[#1E40AF] text-white text-sm font-semibold hover:bg-[#1E3A8A] disabled:opacity-60 cursor-pointer"
            >
              {saving
                ? lang === 'bn'
                  ? 'ইনভয়েস সংরক্ষণ হচ্ছে...'
                  : 'Issuing Invoice...'
                : lang === 'bn'
                ? 'ইনভয়েস সংরক্ষণ ও QR তৈরি করুন'
                : 'Issue Invoice & Generate QR'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
