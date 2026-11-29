import React, { useState } from 'react';
import { Calendar, Download, FileSpreadsheet, X } from 'lucide-react';
import {
  downloadMonthlyBusinessReportPdf,
  downloadPartyMonthlyStatementPdf,
} from '../lib/invoiceExport';
import { fetchPartyEntries } from '../lib/ledgerService';
import { Language, LedgerEntry, Party } from '../types';

interface MonthlyStatementModalProps {
  lang: Language;
  parties: Party[];
  initialScope: 'all' | 'party';
  initialPartyId?: string;
  initialEntriesForParty?: LedgerEntry[];
  onClose: () => void;
}

function getDefaultMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

export const MonthlyStatementModal: React.FC<MonthlyStatementModalProps> = ({
  lang,
  parties,
  initialScope,
  initialPartyId,
  initialEntriesForParty,
  onClose,
}) => {
  const [scope, setScope] = useState<'all' | 'party'>(initialScope);
  const [partyId, setPartyId] = useState<string>(
    initialPartyId || parties[0]?.id || ''
  );
  const [month, setMonth] = useState<string>(getDefaultMonth());
  const [includeFullHistory, setIncludeFullHistory] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setErrorMsg('');

    try {
      if (scope === 'party') {
        const party = parties.find((p) => p.id === partyId);
        if (!party) {
          setErrorMsg(
            lang === 'bn'
              ? 'একজন কাস্টমার বা সাপ্লায়ার নির্বাচন করুন।'
              : 'Please select a party.'
          );
          return;
        }
        const entries =
          initialPartyId === party.id &&
          initialEntriesForParty &&
          initialEntriesForParty.length > 0
            ? initialEntriesForParty
            : await fetchPartyEntries(party.id);

        downloadPartyMonthlyStatementPdf(
          party,
          entries,
          includeFullHistory ? 'all' : month
        );
        onClose();
      } else {
        const entriesByPartyId: Record<string, LedgerEntry[]> = {};
        await Promise.all(
          parties.map(async (p) => {
            entriesByPartyId[p.id] = await fetchPartyEntries(p.id);
          })
        );
        downloadMonthlyBusinessReportPdf(parties, entriesByPartyId, month);
        onClose();
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to generate monthly PDF.'
      );
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white border border-[#E2E6F0] rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-xl">
        <div className="flex items-center justify-between pb-4 border-b border-[#E2E6F0]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EEF2FF] text-[#1E3A8A] flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#111827]">
                {lang === 'bn'
                  ? 'মাসিক হিসাবের প্রফেশনাল PDF'
                  : 'Monthly Statement PDF'}
              </h3>
              <p className="text-xs text-[#6B7280]">
                {lang === 'bn'
                  ? 'পূর্বের বাকি (Brought Forward) সহ ১ মাসের সম্পূর্ণ হিসাব'
                  : 'Complete 1-month statement including previous brought-forward balance'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleGenerate} className="mt-5 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-[#FEE2E2] text-xs font-medium text-[#B91C1C]">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1.5">
              {lang === 'bn' ? 'রিপোর্টের ধরন' : 'Report Scope'}
            </label>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F1F4FA]">
              <button
                type="button"
                onClick={() => {
                  setScope('party');
                }}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  scope === 'party'
                    ? 'bg-white text-[#1E3A8A] shadow-xs'
                    : 'text-[#4B5563]'
                }`}
              >
                {lang === 'bn' ? 'একটি পার্টি (বিস্তারিত)' : 'Single Party Ledger'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setScope('all');
                  setIncludeFullHistory(false);
                }}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  scope === 'all'
                    ? 'bg-white text-[#1E3A8A] shadow-xs'
                    : 'text-[#4B5563]'
                }`}
              >
                {lang === 'bn' ? 'সকল পার্টি (সারাংশ)' : 'All Parties Summary'}
              </button>
            </div>
          </div>

          {scope === 'party' && (
            <div>
              <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                {lang === 'bn'
                  ? 'কাস্টমার / সাপ্লায়ার নির্বাচন করুন'
                  : 'Select Customer / Supplier'}
              </label>
              <select
                value={partyId}
                onChange={(e) => setPartyId(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#F8F9FC] border border-[#D1D5DB] text-sm focus:outline-none focus:border-[#1E40AF]"
              >
                {parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.mobile})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1.5">
              {lang === 'bn' ? 'মাস নির্বাচন করুন' : 'Select Month'}
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="month"
                required={!includeFullHistory}
                disabled={includeFullHistory}
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="w-full h-10 pl-10 pr-3.5 rounded-xl bg-[#F8F9FC] border border-[#D1D5DB] text-sm font-mono-num disabled:opacity-50 focus:outline-none focus:border-[#1E40AF]"
              />
            </div>
          </div>

          {scope === 'party' && (
            <label className="flex items-center gap-2.5 text-xs text-[#374151] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={includeFullHistory}
                onChange={(e) => setIncludeFullHistory(e.target.checked)}
                className="w-4 h-4 rounded accent-[#1E40AF]"
              />
              <span>
                {lang === 'bn'
                  ? 'মাসের পরিবর্তে শুরু থেকে সম্পূর্ণ খাতার PDF ডাউনলোড করুন'
                  : 'Download complete all-time history instead of a single month'}
              </span>
            </label>
          )}

          <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E6F0] text-xs text-[#4B5563] leading-relaxed">
            {lang === 'bn'
              ? 'এই PDF-এ নির্বাচিত মাসের আগের সমস্ত লেনদেনের জের (Previous Balance) প্রথমে যুক্ত থাকবে এবং মাসের প্রতিটি হিসাবসহ ক্লোজিং ব্যালেন্স দেখাবে।'
              : 'This PDF automatically calculates the Brought Forward balance prior to the selected month, lists every transaction in the month, and displays the closing balance.'}
          </div>

          <div className="pt-3 border-t border-[#E2E6F0] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-[#4B5563] hover:bg-[#F3F4F6] cursor-pointer"
            >
              {lang === 'bn' ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={generating || parties.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1E40AF] text-white text-sm font-semibold hover:bg-[#1E3A8A] disabled:opacity-60 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {generating
                ? lang === 'bn'
                  ? 'PDF তৈরি হচ্ছে...'
                  : 'Generating PDF...'
                : lang === 'bn'
                ? 'PDF ডাউনলোড করুন'
                : 'Download Statement PDF'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
