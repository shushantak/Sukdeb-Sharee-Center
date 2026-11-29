import React, { useEffect, useState } from 'react';
import { CheckCircle2, QrCode, Search, ShieldAlert, XCircle } from 'lucide-react';
import { BUSINESS_INFO, formatINR, formatNumber, t } from '../lib/i18n';
import { lookupInvoiceVerification } from '../lib/ledgerService';
import { InvoiceVerification, Language } from '../types';

interface VerifyInvoiceViewProps {
  lang: Language;
  initialCode?: string;
}

export const VerifyInvoiceView: React.FC<VerifyInvoiceViewProps> = ({
  lang,
  initialCode = '',
}) => {
  const [queryInput, setQueryInput] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<InvoiceVerification | null>(null);
  const [searchedCode, setSearchedCode] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const runVerify = async (code: string) => {
    const trimmed = code.trim();
    if (!trimmed) return;
    setLoading(true);
    setErrorMsg('');
    setSearchedCode(trimmed);
    try {
      const data = await lookupInvoiceVerification(trimmed);
      setResult(data);
    } catch (err) {
      setResult(null);
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to verify invoice right now.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode) {
      setQueryInput(initialCode);
      void runVerify(initialCode);
    }
  }, [initialCode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runVerify(queryInput);
  };

  const statusMeta = (status: InvoiceVerification['status']) => {
    switch (status) {
      case 'paid':
        return {
          label: t(lang, 'paid'),
          className: 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]',
        };
      case 'partial':
        return {
          label: t(lang, 'partial'),
          className: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
        };
      case 'cancelled':
        return {
          label: t(lang, 'cancelled'),
          className: 'bg-[#F3F4F6] text-[#4B5563] border-[#E5E7EB]',
        };
      default:
        return {
          label: t(lang, 'unpaid'),
          className: 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]',
        };
    }
  };

  return (
    <div className="max-w-3xl mx-auto">
      <div className="m3-surface rounded-2xl p-6 sm:p-8">
        <div className="flex items-start gap-4 mb-6">
          <div className="w-12 h-12 rounded-2xl bg-[#EEF2FF] text-[#1E40AF] flex items-center justify-center shrink-0">
            <QrCode className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#111827] tracking-tight">
              {t(lang, 'verifyTitle')}
            </h2>
            <p className="text-sm text-[#4B5563] mt-1">
              {t(lang, 'verifySubtitle')}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder={t(lang, 'verifyPlaceholder')}
              className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#F8F9FC] border border-[#D1D5DB] text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/20 focus:border-[#1E40AF] font-mono-num"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !queryInput.trim()}
            className="h-11 px-6 rounded-xl bg-[#1E40AF] text-white text-sm font-semibold hover:bg-[#1E3A8A] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading
              ? lang === 'bn'
                ? 'যাচাই হচ্ছে...'
                : 'Verifying...'
              : t(lang, 'verifyBtn')}
          </button>
        </form>

        {errorMsg && (
          <div className="mt-6 p-4 rounded-xl bg-[#FEE2E2] border border-[#FECACA] flex items-center gap-3 text-sm text-[#B91C1C]">
            <ShieldAlert className="w-5 h-5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {!loading && searchedCode && !result && !errorMsg && (
          <div className="mt-6 p-5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex items-start gap-3">
            <XCircle className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#991B1B]">
                {lang === 'bn'
                  ? 'কোনো ইনভয়েস পাওয়া যায়নি'
                  : 'No Verified Invoice Found'}
              </p>
              <p className="text-xs text-[#7F1D1D] mt-1">
                {lang === 'bn'
                  ? `"${searchedCode}" কোডের বিপরীতে কোনো অনুমোদিত ইনভয়েস রেকর্ড নেই।`
                  : `No authentic record matches code "${searchedCode}". Please check the QR code or verification ID.`}
              </p>
            </div>
          </div>
        )}

        {result && (
          <div className="mt-6 rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4]/60 p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#DCFCE7]">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 text-[#15803D] shrink-0" />
                <div>
                  <p className="text-sm font-bold text-[#14532D]">
                    {lang === 'bn'
                      ? 'যাচাইকৃত আসল ইনভয়েস'
                      : 'Verified Authentic Invoice'}
                  </p>
                  <p className="text-xs text-[#166534]">
                    {result.businessName || BUSINESS_INFO.name}
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex items-center px-3 py-1 rounded-lg border text-xs font-semibold ${
                  statusMeta(result.status).className
                }`}
              >
                {statusMeta(result.status).label}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 pt-5">
              <div>
                <div className="text-xs text-[#4B5563]">
                  {t(lang, 'invoiceNumber')}
                </div>
                <div className="text-base font-bold text-[#111827] font-mono-num mt-0.5">
                  {result.invoiceNumber}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#4B5563]">
                  {lang === 'bn' ? 'পার্টির নাম' : 'Billed Party'}
                </div>
                <div className="text-base font-semibold text-[#111827] mt-0.5">
                  {result.partyName}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#4B5563]">
                  {t(lang, 'issueDate')}
                </div>
                <div className="text-base font-medium text-[#111827] font-mono-num mt-0.5">
                  {result.issueDate}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#4B5563]">
                  {t(lang, 'grandTotal')}
                </div>
                <div className="text-lg font-bold text-[#111827] font-mono-num mt-0.5">
                  {formatINR(result.grandTotal)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#4B5563]">
                  {t(lang, 'paidAmount')}
                </div>
                <div className="text-lg font-bold text-[#15803D] font-mono-num mt-0.5">
                  {formatINR(result.paidAmount)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#4B5563]">
                  {t(lang, 'balanceDue')}
                </div>
                <div className="text-lg font-bold text-[#B91C1C] font-mono-num mt-0.5">
                  {formatINR(result.dueAmount)}
                </div>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-[#DCFCE7] flex flex-wrap items-center justify-between gap-3 text-xs text-[#374151]">
              <span>
                {lang === 'bn' ? 'আইটেম সংখ্যা' : 'Line Items'}:{' '}
                <strong className="font-mono-num">{result.itemCount}</strong>
                {' · '}
                {t(lang, 'totalPieces')}:{' '}
                <strong className="font-mono-num">
                  {formatNumber(result.totalPieces)} pcs
                </strong>
              </span>
              <span className="font-mono-num text-[#6B7280]">
                ID: {result.verificationCode}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
