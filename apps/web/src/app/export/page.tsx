'use client';

import { formatIsoDateLocal } from '@fitnesstrek/shared';
import Link from 'next/link';
import React, { useState } from 'react';
import { AuthGuardNotice } from '@/components/AuthGuardNotice';
import { useWebAuth } from '@/components/WebAuthProvider';
import { fetchWebExportData } from '@/lib/webService';

export default function ExportPage() {
  const { isLoading, user, profile } = useWebAuth();
  const [exporting, setExporting] = useState(false);
  const [summaryText, setSummaryText] = useState<string | null>(null);
  const [csvPreview, setCsvPreview] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleDownloadCsv = async (): Promise<void> => {
    if (!user) return;
    setExporting(true);
    setErrorMsg(null);
    setSummaryText(null);
    try {
      const { csv, rowCount } = await fetchWebExportData(user.id, profile);
      const filename = `fitnesstrek-export-${formatIsoDateLocal()}.csv`;
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);

      setSummaryText(`Downloaded ${filename} (${rowCount} log rows).`);
      setCsvPreview(csv.split('\n').slice(0, 8).join('\n'));
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Could not export CSV data.');
    } finally {
      setExporting(false);
    }
  };

  if (isLoading) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-12 text-slate-300">Loading export...</main>
    );
  }

  if (!user) {
    return <AuthGuardNotice title="Sign in to export your data" />;
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-50">Data Export (CSV)</h1>
          <p className="text-sm text-slate-400">
            Download your profile, food logs, workouts, water, and weight history in RFC-4180 CSV.
          </p>
        </div>
        <Link href="/settings" className="text-xs font-semibold text-emerald-400 hover:underline">
          ← Settings
        </Link>
      </div>

      <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-6">
        <button
          type="button"
          disabled={exporting}
          onClick={() => void handleDownloadCsv()}
          className="rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
        >
          {exporting ? 'Preparing CSV...' : 'Download My Data (.csv)'}
        </button>

        {summaryText && (
          <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-300">
            {summaryText}
          </p>
        )}

        {errorMsg && (
          <p
            role="alert"
            className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs font-semibold text-red-300"
          >
            {errorMsg}
          </p>
        )}

        {csvPreview && (
          <div>
            <p className="mb-2 text-xs font-semibold text-slate-400">Preview (first lines):</p>
            <pre className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs text-slate-300">
              {csvPreview}
            </pre>
          </div>
        )}
      </section>
    </main>
  );
}
