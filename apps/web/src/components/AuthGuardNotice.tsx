'use client';

import Link from 'next/link';
import React from 'react';

export function AuthGuardNotice({
  title = 'Sign in required',
  description = 'Sign in with your FitnessTrek account to view and edit your nutrition, workout, and progress data.',
  ctaHref = '/login',
  ctaLabel = 'Go to Sign In',
}: {
  title?: string;
  description?: string;
  ctaHref?: string;
  ctaLabel?: string;
}) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-16">
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center shadow-lg">
        <h1 className="text-2xl font-bold text-slate-100">{title}</h1>
        <p className="mt-3 text-sm text-slate-300">{description}</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href={ctaHref}
            className="rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
          >
            {ctaLabel}
          </Link>
          <Link
            href="/recipes"
            className="rounded-xl border border-slate-700 bg-slate-950 px-5 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800"
          >
            Browse Recipes
          </Link>
        </div>
      </div>
    </main>
  );
}
