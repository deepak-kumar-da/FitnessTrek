import { APP_NAME } from '@fitnesstrek/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { CrashTestButton } from '@/components/CrashTestButton';

export const metadata: Metadata = {
  title: 'FitnessTrek — Calorie, Nutrition & Workout Tracker',
  description:
    'Log meals, barcodes, food photos, workouts, water, and weight across Android, iOS, and Web on one real-time Supabase backend.',
};

const HIGHLIGHTS = [
  {
    title: 'Real-Time Cross-Device Sync',
    body: 'Log breakfast on your phone or update lunch from your laptop — both read and write the exact same Supabase tables under strict per-user RLS.',
  },
  {
    title: 'Daily Calorie & Macro Budget',
    body: 'Dynamic Mifflin-St Jeor TDEE budgets, live remaining calories ring, and macro progress powered by @fitnesstrek/shared math.',
  },
  {
    title: 'Workouts, Water & Weight',
    body: 'Track MET workouts, daily hydration, weight trends, and streaks synced cleanly across charts and logs.',
  },
  {
    title: 'Searchable Healthy Recipes',
    body: 'Browse high-protein and diet-filtered recipes with scalable ingredient servings and one-click food logging.',
  },
] as const;

export default function Home() {
  const sentryConfigured = Boolean(process.env['NEXT_PUBLIC_SENTRY_DSN']);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-12 px-4 py-12 sm:px-6 sm:py-16">
      <section className="rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/30 p-8 shadow-xl sm:p-12">
        <p className="text-xs font-bold uppercase tracking-widest text-emerald-400">
          Mobile + Web Fitness Companion
        </p>
        <h1 className="mt-3 text-4xl font-extrabold tracking-tight text-slate-50 sm:text-5xl">
          {APP_NAME}
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-300">
          Calorie, nutrition, recipe, and workout tracking across Expo mobile and Next.js web. Phone
          scans, dashboard charts, daily logs, and CSV exports share strict TypeScript calorie math
          from <code>@fitnesstrek/shared</code> and row-level security.
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/dashboard"
            className="rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400"
          >
            Open Dashboard
          </Link>
          <Link
            href="/recipes"
            className="rounded-xl border border-slate-700 bg-slate-950 px-5 py-3 text-sm font-semibold text-slate-100 hover:bg-slate-800"
          >
            Browse Recipes
          </Link>
          <Link
            href="/login"
            className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-5 py-3 text-sm font-semibold text-emerald-300 hover:bg-emerald-500/20"
          >
            Sign In / Create Account
          </Link>
        </div>
      </section>

      <section aria-labelledby="features-heading" className="space-y-6">
        <h2 id="features-heading" className="text-2xl font-bold text-slate-100">
          Everything synced between phone and browser
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {HIGHLIGHTS.map((item) => (
            <article
              key={item.title}
              className="rounded-2xl border border-slate-800 bg-slate-900/90 p-6"
            >
              <h3 className="text-base font-bold text-emerald-300">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">{item.body}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="mt-auto flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 text-sm sm:flex-row sm:items-center">
        <div className="space-y-1">
          <p className="text-slate-300">
            Zero service-key exposure: all web queries use the public anon key and your signed-in
            session under Postgres RLS.
          </p>
          <p className="text-xs text-slate-400">
            Sentry monitoring:{' '}
            <span className="font-semibold text-emerald-400">
              {sentryConfigured ? 'Configured' : 'Console dev mode'}
            </span>
          </p>
        </div>
        <CrashTestButton />
      </footer>
    </main>
  );
}
