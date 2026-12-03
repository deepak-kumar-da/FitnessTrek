'use client';

import { useEffect } from 'react';
import { logger } from '@fitnesstrek/shared';

export interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ErrorPage({ error, reset }: ErrorPageProps) {
  useEffect(() => {
    logger.error('Unhandled Next.js route error', error, {
      digest: error.digest,
    });
  }, [error]);

  return (
    <main
      role="alert"
      className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-6 text-center text-slate-100"
    >
      <h1 className="text-3xl font-bold tracking-tight">Something went wrong</h1>
      <p className="mt-3 max-w-md text-sm text-slate-400">
        {error.message || 'An unexpected error occurred while rendering this page.'}
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
      >
        Try again
      </button>
    </main>
  );
}
