import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  Printer,
  QrCode,
  Share2,
  Wallet,
  X,
} from 'lucide-react';
import { BUSINESS_INFO, formatINR, formatNumber, t } from '../lib/i18n';
import {
  buildInvoiceShareSummary,
  downloadInvoiceCsv,
  downloadInvoicePdf,
  downloadInvoiceQrPng,
  getVerifyUrl,
} from '../lib/invoiceExport';
import { updateInvoicePayment } from '../lib/ledgerService';
import { Invoice, Language } from '../types';

interface InvoicePrintPreviewProps {
  lang: Language;
  invoice: Invoice;
  isAdmin: boolean;
  onClose: () => void;
}

export const InvoicePrintPreview: React.FC<InvoicePrintPreviewProps> = ({
  lang,
  invoice,
  isAdmin,
  onClose,
}) => {
  const [copied, setCopied] = useState<'link' | 'summary' | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [editingPay, setEditingPay] = useState(false);
  const [newPaid, setNewPaid] = useState(String(invoice.paidAmount));
  const [savingPay, setSavingPay] = useState(false);

  const verifyUrl = getVerifyUrl(invoice.verificationCode);
  const totalPieces = invoice.items.reduce(
    (sum, it) => sum + (Number(it.quantity) || 0),
    0
  );

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(verifyUrl);
      setCopied('link');
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(buildInvoiceShareSummary(invoice));
      setCopied('summary');
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      await downloadInvoicePdf(invoice);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleUpdatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPay(true);
    try {
      await updateInvoicePayment(invoice, Number(newPaid) || 0);
      setEditingPay(false);
    } finally {
      setSavingPay(false);
    }
  };

  const statusLabel = t(lang, invoice.status);

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] overflow-y-auto p-3 sm:p-6 print:static print:bg-white print:p-0">
      <div className="max-w-4xl mx-auto space-y-4">
        {/* Action Toolbar (Hidden in Print) */}
        <div className="no-print bg-white border border-[#E2E6F0] rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-lg">
          <div className="flex items-center gap-3">
            <span className="font-mono-num text-sm font-bold text-[#111827]">
              {invoice.invoiceNumber}
            </span>
            <span className="text-xs text-[#6B7280]">
              · {invoice.partyName}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setNewPaid(String(invoice.paidAmount));
                  setEditingPay((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#DCFCE7] text-[#15803D] text-xs font-semibold hover:bg-[#BBF7D0] cursor-pointer"
              >
                <Wallet className="w-3.5 h-3.5" />
                {lang === 'bn' ? 'পেমেন্ট' : 'Payment'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleCopySummary()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F1F4FA] text-[#374151] text-xs font-semibold hover:bg-[#E5E9F2] cursor-pointer"
            >
              {copied === 'summary' ? (
                <Check className="w-3.5 h-3.5 text-[#15803D]" />
              ) : (
                <Share2 className="w-3.5 h-3.5" />
              )}
              {copied === 'summary'
                ? lang === 'bn'
                  ? 'কপি হয়েছে'
                  : 'Copied'
                : lang === 'bn'
                ? 'সারাংশ কপি'
                : 'Copy Summary'}
            </button>
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F1F4FA] text-[#374151] text-xs font-semibold hover:bg-[#E5E9F2] cursor-pointer"
            >
              {copied === 'link' ? (
                <Check className="w-3.5 h-3.5 text-[#15803D]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copied === 'link'
                ? lang === 'bn'
                  ? 'লিংক কপি'
                  : 'Copied Link'
                : lang === 'bn'
                ? 'QR লিংক'
                : 'Verify Link'}
            </button>
            <button
              type="button"
              onClick={() => void downloadInvoiceQrPng(invoice)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F1F4FA] text-[#374151] text-xs font-semibold hover:bg-[#E5E9F2] cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              {lang === 'bn' ? 'QR ডাউনলোড' : 'QR PNG'}
            </button>
            <button
              type="button"
              onClick={() => downloadInvoiceCsv(invoice)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F1F4FA] text-[#374151] text-xs font-semibold hover:bg-[#E5E9F2] cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              disabled={downloadingPdf}
              onClick={() => void handleDownloadPdf()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EEF2FF] text-[#1E3A8A] text-xs font-semibold hover:bg-[#E0E7FF] disabled:opacity-60 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {downloadingPdf
                ? lang === 'bn'
                  ? 'তৈরি হচ্ছে...'
                  : 'Generating...'
                : lang === 'bn'
                ? 'PDF ডাউনলোড'
                : 'Download PDF'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E40AF] text-white text-xs font-semibold hover:bg-[#1E3A8A] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              {t(lang, 'printInvoice')}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-[#6B7280] hover:bg-[#F3F4F6] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {editingPay && (
          <form
            onSubmit={handleUpdatePayment}
            className="no-print bg-white border border-[#E2E6F0] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-md"
          >
            <div className="text-xs font-semibold text-[#374151]">
              {lang === 'bn'
                ? `সর্বমোট বিল ${formatINR(invoice.grandTotal)} এর মধ্যে মোট জমা টাকা লিখুন:`
                : `Enter total paid amount out of ${formatINR(invoice.grandTotal)}:`}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="0"
                step="0.01"
                value={newPaid}
                onChange={(e) => setNewPaid(e.target.value)}
                className="w-36 h-9 px-3 rounded-lg bg-[#F8F9FC] border border-[#D1D5DB] text-sm font-mono-num"
              />
              <button
                type="submit"
                disabled={savingPay}
                className="px-4 h-9 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] cursor-pointer"
              >
                {savingPay ? '...' : t(lang, 'save')}
              </button>
            </div>
          </form>
        )}

        {/* Printable A4 Sheet — Modern Minimal Material 3 */}
        <div className="print-only-sheet bg-white border border-[#E5E7EB] rounded-3xl p-8 sm:p-12 shadow-xl text-[#111827]">
          {/* Minimal Letterhead */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 pb-6 border-b border-[#E5E7EB]">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111827]">
                {BUSINESS_INFO.name}
              </h1>
              <p className="text-xs text-[#6B7280] mt-1">
                {BUSINESS_INFO.subtitle} · {BUSINESS_INFO.phone}
              </p>
              <p className="text-xs text-[#6B7280] mt-0.5">
                {BUSINESS_INFO.address}
              </p>
            </div>

            <div className="sm:text-right">
              <span className="inline-block px-3 py-1 rounded-full bg-[#E8EEFF] text-[#1D4ED8] text-[10px] font-bold tracking-wider">
                INVOICE
              </span>
              <div className="text-xl font-bold font-mono-num mt-2 text-[#111827]">
                {invoice.invoiceNumber}
              </div>
              <div className="text-xs text-[#6B7280] mt-1 font-mono-num">
                Issued {invoice.issueDate}
                {invoice.dueDate ? ` · Due ${invoice.dueDate}` : ''}
              </div>
            </div>
          </div>

          {/* Tonal M3 Metadata Container */}
          <div className="my-6 rounded-2xl bg-[#F6F8FC] p-5 grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <div className="text-[10px] font-bold tracking-wider text-[#6B7280] uppercase mb-1">
                {invoice.partyType === 'supplier' ? 'Supplier' : 'Billed To'}
              </div>
              <div className="text-base font-bold text-[#111827]">
                {invoice.partyName}
              </div>
              <div className="text-xs text-[#4B5563] mt-1 font-mono-num">
                {invoice.partyMobile}
                {invoice.partyAddress ? ` · ${invoice.partyAddress}` : ''}
              </div>
            </div>

            <div className="sm:text-right flex flex-col sm:items-end justify-center gap-1">
              <span
                className={`inline-flex items-center px-3 py-0.5 rounded-full text-[11px] font-bold ${
                  invoice.status === 'paid'
                    ? 'bg-[#DCFCE7] text-[#15803D]'
                    : invoice.status === 'partial'
                    ? 'bg-[#FEF3C7] text-[#B45309]'
                    : 'bg-[#FEE2E2] text-[#B91C1C]'
                }`}
              >
                {statusLabel}
              </span>
              <div className="text-xs text-[#4B5563] font-mono-num mt-1">
                {formatNumber(totalPieces)} pcs ({invoice.items.length} lots)
              </div>
            </div>
          </div>

          {/* Minimal Table */}
          <div className="py-2">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F6F8FC] text-[11px] font-bold tracking-wide text-[#6B7280] uppercase">
                  <th className="py-2.5 pl-3 pr-2 w-8 rounded-l-xl">#</th>
                  <th className="py-2.5 px-2 w-24">{t(lang, 'date')}</th>
                  <th className="py-2.5 px-2">{t(lang, 'description')}</th>
                  <th className="py-2.5 px-2">{t(lang, 'remarks')}</th>
                  <th className="py-2.5 px-2 text-right">{t(lang, 'quantity')}</th>
                  <th className="py-2.5 px-2 text-right">{t(lang, 'price')}</th>
                  <th className="py-2.5 pl-2 pr-3 text-right rounded-r-xl">{t(lang, 'total')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-xs">
                {invoice.items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="py-3 pl-3 pr-2 font-mono-num text-[#9CA3AF]">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-2 font-mono-num text-[#6B7280]">
                      {item.date}
                    </td>
                    <td className="py-3 px-2 font-medium text-[#111827]">
                      {item.description}
                    </td>
                    <td className="py-3 px-2 font-mono-num text-[#6B7280]">
                      {item.remarks || '—'}
                    </td>
                    <td className="py-3 px-2 text-right font-mono-num text-[#374151]">
                      {formatNumber(item.quantity)}
                    </td>
                    <td className="py-3 px-2 text-right font-mono-num text-[#374151]">
                      {formatINR(item.price)}
                    </td>
                    <td className="py-3 pl-2 pr-3 text-right font-mono-num font-bold text-[#111827]">
                      {formatINR(item.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Bottom Summary + Tonal QR Verification Card */}
          <div className="pt-8 grid grid-cols-1 sm:grid-cols-12 gap-6 items-start">
            {/* QR Verification Block */}
            <div className="sm:col-span-7 rounded-2xl bg-[#F6F8FC] p-4 flex items-center gap-4">
              <div className="p-2 bg-white rounded-xl shrink-0">
                <QRCodeSVG value={verifyUrl} size={88} level="M" />
              </div>
              <div className="space-y-1">
                <div className="text-xs font-bold text-[#111827]">
                  Verify Authenticity
                </div>
                <div className="text-xs font-bold font-mono-num text-[#1D4ED8]">
                  Code: {invoice.verificationCode}
                </div>
                <p className="text-[11px] text-[#6B7280] leading-snug max-w-xs">
                  Scan QR or enter this 10-digit code on Sukdeb Sharee Center
                  portal to verify.
                </p>
              </div>
            </div>

            {/* Financial Totals */}
            <div className="sm:col-span-5 space-y-2 text-xs">
              <div className="flex justify-between text-[#6B7280]">
                <span>Subtotal</span>
                <span className="font-mono-num font-medium text-[#111827]">
                  {formatINR(invoice.subtotal)}
                </span>
              </div>
              {invoice.discount > 0 && (
                <div className="flex justify-between text-[#6B7280]">
                  <span>{t(lang, 'discount')}</span>
                  <span className="font-mono-num">-{formatINR(invoice.discount)}</span>
                </div>
              )}
              {invoice.shippingCharge > 0 && (
                <div className="flex justify-between text-[#6B7280]">
                  <span>{t(lang, 'shipping')}</span>
                  <span className="font-mono-num">
                    +{formatINR(invoice.shippingCharge)}
                  </span>
                </div>
              )}
              {invoice.taxAmount > 0 && (
                <div className="flex justify-between text-[#6B7280]">
                  <span>GST ({invoice.taxPercent}%)</span>
                  <span className="font-mono-num">+{formatINR(invoice.taxAmount)}</span>
                </div>
              )}
              {invoice.previousDue !== 0 && (
                <div className="flex justify-between text-[#6B7280]">
                  <span>{t(lang, 'previousDue')}</span>
                  <span className="font-mono-num">
                    {formatINR(invoice.previousDue)}
                  </span>
                </div>
              )}
              <div className="pt-2 border-t border-[#E5E7EB] flex justify-between text-sm font-bold text-[#111827]">
                <span>{t(lang, 'grandTotal')}</span>
                <span className="font-mono-num">{formatINR(invoice.grandTotal)}</span>
              </div>
              <div className="flex justify-between text-xs font-medium text-[#15803D]">
                <span>{t(lang, 'paidAmount')}</span>
                <span className="font-mono-num">{formatINR(invoice.paidAmount)}</span>
              </div>
              <div
                className={`px-3 py-2 rounded-xl flex justify-between text-sm font-bold ${
                  invoice.dueAmount > 0
                    ? 'bg-[#FEF2F2] text-[#B91C1C]'
                    : 'bg-[#F0FDF4] text-[#15803D]'
                }`}
              >
                <span>{t(lang, 'balanceDue')}</span>
                <span className="font-mono-num">{formatINR(invoice.dueAmount)}</span>
              </div>
            </div>
          </div>

          {/* Quiet Footer Notes & Signature */}
          <div className="mt-8 pt-5 border-t border-[#F1F5F9] flex flex-col sm:flex-row sm:items-end justify-between gap-6">
            <div className="text-[11px] text-[#6B7280] max-w-md">
              <div className="font-semibold text-[#4B5563] mb-0.5 uppercase tracking-wide text-[10px]">
                {t(lang, 'notes')}
              </div>
              <p>{invoice.notes}</p>
            </div>
            <div className="sm:text-right">
              <div className="w-40 border-b border-[#D1D5DB] mb-1.5 sm:ml-auto" />
              <div className="text-xs font-semibold text-[#374151]">
                Authorized Signatory
              </div>
              <div className="text-[11px] text-[#9CA3AF]">
                {BUSINESS_INFO.name}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
