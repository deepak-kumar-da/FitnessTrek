'use client';

import * as Sentry from '@sentry/nextjs';
import { useEffect } from 'react';

export interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-6 text-center text-slate-100">
        <h1 className="text-3xl font-bold tracking-tight">Application error</h1>
        <p className="mt-3 max-w-md text-sm text-slate-400">
          {error.message || 'A critical error occurred. Please reload and try again.'}
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-6 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
        >
          Reload
        </button>
      </body>
    </html>
  );
}
