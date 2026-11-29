import React, { useState } from 'react';
import {
  FileSpreadsheet,
  Languages,
  Printer,
  QrCode,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { BUSINESS_INFO, t } from '../lib/i18n';
import { Language } from '../types';
import { VerifyInvoiceView } from './VerifyInvoiceView';

interface LandingAuthViewProps {
  lang: Language;
  onToggleLang: () => void;
  onGoogleSignIn: () => Promise<void>;
  authLoading: boolean;
  authError: string;
  initialVerifyCode: string;
}

export const LandingAuthView: React.FC<LandingAuthViewProps> = ({
  lang,
  onToggleLang,
  onGoogleSignIn,
  authLoading,
  authError,
  initialVerifyCode,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#F8F9FC] text-[#111827] flex flex-col">
      {/* Top Bar Contract: 3 zones */}
      <header className="bg-white border-b border-[#E2E6F0] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0"
          >
            {lang === 'bn' ? BUSINESS_INFO.nameBn : BUSINESS_INFO.name}
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4B5563]">
            <a
              href="#features"
              className="hover:text-[#111827] transition-colors whitespace-nowrap shrink-0"
            >
              {lang === 'bn' ? 'সুবিধাসমূহ' : 'Capabilities'}
            </a>
            <a
              href="#verify-qr"
              className="hover:text-[#111827] transition-colors whitespace-nowrap shrink-0"
            >
              {t(lang, 'navVerify')}
            </a>
            <button
              type="button"
              onClick={onToggleLang}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#374151] hover:text-[#1E40AF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Languages className="w-4 h-4" />
              {lang === 'bn' ? 'English' : 'বাংলা'}
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => void onGoogleSignIn()}
              disabled={authLoading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1E40AF] text-white text-sm font-semibold hover:bg-[#1E3A8A] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {authLoading
                ? lang === 'bn'
                  ? 'লগইন হচ্ছে...'
                  : 'Signing in...'
                : t(lang, 'signInGoogle')}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-6 pt-10 pb-12 lg:pt-14 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-7 bg-white border border-[#E2E6F0] rounded-3xl p-8 sm:p-10 flex flex-col justify-between">
              <div>
                <div className="text-xs font-medium text-[#4B5563] mb-4 flex flex-wrap items-center gap-2">
                  <span>
                    {lang === 'bn'
                      ? BUSINESS_INFO.subtitleBn
                      : BUSINESS_INFO.subtitle}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {lang === 'bn'
                      ? BUSINESS_INFO.addressBn
                      : BUSINESS_INFO.address}
                  </span>
                </div>

                <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#111827] leading-[1.12] [text-wrap:balance]">
                  {lang === 'bn'
                    ? 'সুকদেব শাড়ি সেন্টার — আধুনিক শাড়ি হিসাব ও ইনভয়েস সিস্টেম'
                    : 'Sukdeb Sharee Center — Digital Ledger & Invoice System'}
                </h1>

                <p className="text-base text-[#4B5563] leading-relaxed mt-5 max-w-2xl">
                  {lang === 'bn'
                    ? 'এক্সেল শিটের মতো প্রতিটি কাস্টমার ও সাপ্লায়ারের তারিখ, বিবরণী, শাড়ির পিস, রেট, মোট টাকা, পেমেন্ট, বাকি এবং ডিমার্ক কোড সংরক্ষণ করুন। প্রিন্টযোগ্য ইনভয়েস এবং QR কোড যাচাইসহ সম্পূর্ণ ক্লাউড ডাটাবেজ।'
                    : 'Replace manual Excel sheets with instant party search, running sharee quantity and rate ledgers, demark code tracking, A4 printable invoices, and QR verification backed by Firebase.'}
                </p>

                {authError && (
                  <div className="mt-5 p-3.5 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-sm text-[#B91C1C]">
                    {authError}
                  </div>
                )}
              </div>

              <div className="mt-8 pt-6 border-t border-[#E2E6F0] flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => void onGoogleSignIn()}
                  disabled={authLoading}
                  className="inline-flex items-center gap-3 px-6 py-3.5 rounded-2xl bg-[#1E40AF] text-white text-sm font-semibold hover:bg-[#1E3A8A] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#FFFFFF"
                      d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
                    />
                  </svg>
                  {authLoading
                    ? lang === 'bn'
                      ? 'গুগলে সংযুক্ত হচ্ছে...'
                      : 'Connecting to Google...'
                    : t(lang, 'signInGoogle')}
                </button>

                <a
                  href="#verify-qr"
                  className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-[#F1F4FA] text-[#1E3A8A] text-sm font-semibold hover:bg-[#E5EAF5] transition-colors"
                >
                  <QrCode className="w-4 h-4" />
                  {t(lang, 'navVerify')}
                </a>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-3xl overflow-hidden border border-[#E2E6F0] bg-[#E8ECF5] min-h-[280px] relative">
              {!imgFailed ? (
                <img
                  src="/src/assets/images/sharee_center_showcase_1795977960005.jpg"
                  alt="Neatly folded Bengal handloom silk and cotton sharees at Sukdeb Sharee Center"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover lg:h-full"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#EEF2FF] to-[#E2E8F0]">
                  <FileSpreadsheet className="w-12 h-12 text-[#1E40AF] mb-3" />
                  <p className="font-display font-bold text-lg text-[#111827]">
                    {BUSINESS_INFO.name}
                  </p>
                  <p className="text-sm text-[#4B5563] mt-1">
                    {BUSINESS_INFO.address}
                  </p>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 p-6 bg-gradient-to-t from-black/80 via-black/45 to-transparent text-white">
                <p className="text-xs font-medium text-white/85">
                  {lang === 'bn' ? 'ফুলিয়া ও শান্তিপুর' : 'Fulia · Shantipur · Nadia'}
                </p>
                <p className="text-base font-semibold mt-0.5">
                  {BUSINESS_INFO.name}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities Grid */}
        <section id="features" className="max-w-7xl mx-auto px-6 pb-12">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="m3-surface rounded-2xl p-6">
              <FileSpreadsheet className="w-6 h-6 text-[#1E40AF] mb-3" />
              <h3 className="text-base font-bold text-[#111827]">
                {lang === 'bn' ? 'এক্সেল-স্টাইল শাড়ি লেজার' : 'Excel-Grade Sharee Ledger'}
              </h3>
              <p className="text-sm text-[#4B5563] mt-2 leading-relaxed">
                {lang === 'bn'
                  ? 'তারিখ, বিবরণী, পিস, দর, মোট, পেমেন্ট, বাকি এবং ডিমার্ক কোডের স্বয়ংক্রিয় হিসাব।'
                  : 'Track Date, Description, Quantity, Rate, Total, Payment, Running Due, and Demark Code automatically.'}
              </p>
            </div>

            <div className="m3-surface rounded-2xl p-6">
              <Users className="w-6 h-6 text-[#1E40AF] mb-3" />
              <h3 className="text-base font-bold text-[#111827]">
                {lang === 'bn' ? 'কাস্টমার ও সাপ্লায়ার সার্চ' : 'Instant Party Lookup'}
              </h3>
              <p className="text-sm text-[#4B5563] mt-2 leading-relaxed">
                {lang === 'bn'
                  ? 'নাম বা মোবাইল নম্বর লিখলেই সাথে সাথে কাস্টমার বা সাপ্লায়ারের খাতা খুলে যাবে।'
                  : 'Type any name, mobile, or code to open their ledger sheet immediately and create portal accounts.'}
              </p>
            </div>

            <div className="m3-surface rounded-2xl p-6">
              <Printer className="w-6 h-6 text-[#1E40AF] mb-3" />
              <h3 className="text-base font-bold text-[#111827]">
                {lang === 'bn' ? 'প্রিন্টযোগ্য ইনভয়েস' : 'A4 Printable Invoices'}
              </h3>
              <p className="text-sm text-[#4B5563] mt-2 leading-relaxed">
                {lang === 'bn'
                  ? 'লেজার থেকে সরাসরি বা নতুন করে বিস্তারিত ইনভয়েস তৈরি ও পরিচ্ছন্ন প্রিন্ট করুন।'
                  : 'Generate itemized invoices with discount, GST, transport, previous due, and one-click A4 printing.'}
              </p>
            </div>

            <div className="m3-surface rounded-2xl p-6">
              <ShieldCheck className="w-6 h-6 text-[#1E40AF] mb-3" />
              <h3 className="text-base font-bold text-[#111827]">
                {lang === 'bn' ? 'QR কোড ভেরিফিকেশন' : 'QR Authenticity Check'}
              </h3>
              <p className="text-sm text-[#4B5563] mt-2 leading-relaxed">
                {lang === 'bn'
                  ? 'প্রতিটি ইনভয়েসে স্বতন্ত্র QR কোড থাকবে যা স্ক্যান করে আসল বিল যাচাই করা যাবে।'
                  : 'Every invoice carries a unique QR code linked to Firebase for instant tamper-proof verification.'}
              </p>
            </div>
          </div>
        </section>

        {/* Public QR Verification Section */}
        <section id="verify-qr" className="max-w-7xl mx-auto px-6 pb-16">
          <VerifyInvoiceView lang={lang} initialCode={initialVerifyCode} />
        </section>
      </main>

      <footer className="bg-white border-t border-[#E2E6F0] py-6">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#6B7280]">
          <span>
            {BUSINESS_INFO.name} · {BUSINESS_INFO.address}
          </span>
          <span>
            {lang === 'bn'
              ? 'ফায়ারবেস ক্লাউড দ্বারা সুরক্ষিত'
              : 'Cloud Ledger & Invoice Management'}
          </span>
        </div>
      </footer>
    </div>
  );
};
