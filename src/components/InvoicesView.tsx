import React, { useMemo, useState } from 'react';
import { Download, FilePlus2, Printer, QrCode, Search } from 'lucide-react';
import { formatINR, t } from '../lib/i18n';
import { downloadInvoicePdf } from '../lib/invoiceExport';
import { Invoice, InvoiceStatus, Language } from '../types';

interface InvoicesViewProps {
  lang: Language;
  invoices: Invoice[];
  isAdmin: boolean;
  onCreateInvoice: () => void;
  onSelectInvoice: (invoice: Invoice) => void;
}

export const InvoicesView: React.FC<InvoicesViewProps> = ({
  lang,
  invoices,
  isAdmin,
  onCreateInvoice,
  onSelectInvoice,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | InvoiceStatus>('all');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const handleQuickPdf = async (
    e: React.MouseEvent,
    invoice: Invoice
  ): Promise<void> => {
    e.stopPropagation();
    setDownloadingId(invoice.id);
    try {
      await downloadInvoicePdf(invoice);
    } finally {
      setDownloadingId(null);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
      if (!q) return true;
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.partyName.toLowerCase().includes(q) ||
        inv.verificationCode.toLowerCase().includes(q) ||
        inv.partyMobile.toLowerCase().includes(q)
      );
    });
  }, [invoices, search, statusFilter]);

  const statusBadge = (status: InvoiceStatus) => {
    switch (status) {
      case 'paid':
        return 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]';
      case 'partial':
        return 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]';
      case 'cancelled':
        return 'bg-[#F3F4F6] text-[#4B5563] border-[#E5E7EB]';
      default:
        return 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]';
    }
  };

  return (
    <div className="space-y-6">
      <div className="m3-surface rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                lang === 'bn'
                  ? 'ইনভয়েস নম্বর, পার্টি নাম বা QR কোড খুঁজুন...'
                  : 'Search invoice number, party name, or QR code...'
              }
              className="w-full h-10 pl-10 pr-4 rounded-xl bg-[#F8F9FC] border border-[#D1D5DB] text-sm focus:outline-none focus:border-[#1E40AF]"
            />
          </div>

          <div className="inline-flex items-center p-1 rounded-xl bg-[#F1F4FA] border border-[#E2E6F0] self-start">
            {(['all', 'paid', 'partial', 'unpaid'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white text-[#1E3A8A] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {st === 'all'
                  ? lang === 'bn'
                    ? 'সব'
                    : 'All'
                  : t(lang, st)}
              </button>
            ))}
          </div>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={onCreateInvoice}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1E40AF] text-white text-sm font-semibold hover:bg-[#1E3A8A] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start lg:self-auto"
          >
            <FilePlus2 className="w-4 h-4" />
            {t(lang, 'createInvoice')}
          </button>
        )}
      </div>

      <div className="m3-surface rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <QrCode className="w-10 h-10 text-[#9CA3AF] mx-auto mb-3" />
            <h3 className="text-base font-semibold text-[#111827]">
              {lang === 'bn' ? 'কোনো ইনভয়েস পাওয়া যায়নি' : 'No Invoices Yet'}
            </h3>
            <p className="text-sm text-[#6B7280] mt-1 max-w-md mx-auto">
              {lang === 'bn'
                ? 'QR কোডসহ প্রিন্টযোগ্য ইনভয়েস তৈরি করতে উপরের বাটনে ক্লিক করুন।'
                : 'Issue your first itemized sharee invoice with printable A4 formatting and QR verification.'}
            </p>
            {isAdmin && (
              <button
                type="button"
                onClick={onCreateInvoice}
                className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1E40AF] text-white text-sm font-semibold hover:bg-[#1E3A8A] cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4" />
                {t(lang, 'createInvoice')}
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8F9FC] border-b border-[#E2E6F0] text-xs font-semibold text-[#4B5563]">
                  <th className="py-3.5 px-4">{t(lang, 'invoiceNumber')}</th>
                  <th className="py-3.5 px-4">{t(lang, 'issueDate')}</th>
                  <th className="py-3.5 px-4">{lang === 'bn' ? 'পার্টি' : 'Party'}</th>
                  <th className="py-3.5 px-4 text-right">{t(lang, 'grandTotal')}</th>
                  <th className="py-3.5 px-4 text-right">{t(lang, 'paidAmount')}</th>
                  <th className="py-3.5 px-4 text-right">{t(lang, 'balanceDue')}</th>
                  <th className="py-3.5 px-4">{lang === 'bn' ? 'অবস্থা' : 'Status'}</th>
                  <th className="py-3.5 px-4 text-right">{t(lang, 'actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1F7] text-sm">
                {filtered.map((inv) => (
                  <tr
                    key={inv.id}
                    onClick={() => onSelectInvoice(inv)}
                    className="hover:bg-[#F8FAFF] transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 px-4 font-mono-num font-bold text-[#1E3A8A]">
                      <div>{inv.invoiceNumber}</div>
                      <div className="text-[11px] font-normal text-[#6B7280]">
                        {inv.verificationCode}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono-num text-xs text-[#374151]">
                      {inv.issueDate}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-[#111827]">
                        {inv.partyName}
                      </div>
                      <div className="text-xs text-[#6B7280] font-mono-num">
                        {inv.partyMobile}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num font-semibold text-[#111827]">
                      {formatINR(inv.grandTotal)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num text-[#15803D]">
                      {formatINR(inv.paidAmount)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num font-bold text-[#B91C1C]">
                      {formatINR(inv.dueAmount)}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-xs font-semibold ${statusBadge(
                          inv.status
                        )}`}
                      >
                        {t(lang, inv.status)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={downloadingId === inv.id}
                          onClick={(e) => void handleQuickPdf(e, inv)}
                          title={lang === 'bn' ? 'PDF ডাউনলোড' : 'Download PDF'}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F1F4FA] text-[#374151] text-xs font-semibold hover:bg-[#E5E9F2] disabled:opacity-50 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          {downloadingId === inv.id ? '...' : 'PDF'}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectInvoice(inv);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EEF2FF] text-[#1E3A8A] text-xs font-semibold hover:bg-[#E0E7FF] cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          {lang === 'bn' ? 'প্রিন্ট / QR' : 'Print & QR'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
