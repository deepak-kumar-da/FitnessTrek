import { APP_NAME } from '@fitnesstrek/shared';
import { CrashTestButton } from '@/components/CrashTestButton';

export default function Home() {
  const sentryConfigured = Boolean(process.env['NEXT_PUBLIC_SENTRY_DSN']);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-6 py-16 text-slate-100">
      <div className="w-full max-w-xl rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
          Phase 0 Foundations
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">{APP_NAME}</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          Calorie, nutrition, recipe, and workout tracker monorepo. Mobile and web share strict
          TypeScript types and logging utilities from <code>@fitnesstrek/shared</code>.
        </p>

        <div className="mt-6 rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-sm">
          <p className="text-slate-300">
            Sentry DSN:{' '}
            <span className="font-semibold text-emerald-400">
              {sentryConfigured ? 'Configured' : 'Not set (console dev mode)'}
            </span>
          </p>
          <div className="mt-4">
            <CrashTestButton />
          </div>
        </div>
      </div>
    </main>
  );
}
