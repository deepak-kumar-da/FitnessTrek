'use client';

import { validateEmail, validatePassword } from '@fitnesstrek/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { useWebAuth } from '@/components/WebAuthProvider';
import { mapWebSupabaseError } from '@/lib/errors';
import { getWebSupabaseClient } from '@/lib/supabase';

export default function LoginPage() {
  const router = useRouter();
  const { isConfigured, user } = useWebAuth();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      router.replace('/dashboard');
    }
  }, [router, user]);

  const handleSubmit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    const emailErr = validateEmail(email);
    if (emailErr) {
      setErrorMsg(emailErr);
      return;
    }
    const passErr = validatePassword(password);
    if (passErr) {
      setErrorMsg(passErr);
      return;
    }

    setSubmitting(true);
    try {
      const supabase = getWebSupabaseClient();
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          throw mapWebSupabaseError('Sign-in failed. Check your email and password.', error);
        }
        router.replace('/dashboard');
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (error) {
          throw mapWebSupabaseError('Could not create account.', error);
        }
        if (data.session) {
          router.replace('/settings');
        } else {
          setStatusMsg('Check your email inbox to confirm your account, then sign in.');
        }
      }
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Authentication failed. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async (): Promise<void> => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const supabase = getWebSupabaseClient();
      const redirectTo = `${window.location.origin}/dashboard`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo },
      });
      if (error) {
        throw mapWebSupabaseError('Google sign-in could not start.', error);
      }
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Google sign-in failed.');
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12">
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-xl">
        <h1 className="text-2xl font-extrabold text-slate-50">
          {mode === 'signin' ? 'Sign in to FitnessTrek' : 'Create your account'}
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Use the same email or Google account as the mobile app to sync logs automatically.
        </p>

        {!isConfigured && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200"
          >
            Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>{' '}
            in <code>apps/web/.env.local</code> to enable sign-in.
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold text-slate-300">
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-emerald-400 focus:outline-none"
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold text-slate-300">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-emerald-400 focus:outline-none"
              placeholder="Minimum 6 characters"
            />
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="rounded-lg border border-red-500/40 bg-red-500/10 p-2.5 text-xs font-semibold text-red-300"
            >
              {errorMsg}
            </p>
          )}

          {statusMsg && (
            <p className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-xs font-semibold text-emerald-300">
              {statusMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !isConfigured}
            className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {submitting ? 'Please wait...' : mode === 'signin' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="my-5 flex items-center gap-3 text-xs text-slate-500">
          <div className="h-px flex-1 bg-slate-800" />
          <span>or</span>
          <div className="h-px flex-1 bg-slate-800" />
        </div>

        <button
          type="button"
          onClick={() => void handleGoogleSignIn()}
          disabled={submitting || !isConfigured}
          className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 text-sm font-semibold text-slate-100 hover:bg-slate-800 disabled:opacity-50"
        >
          Continue with Google
        </button>

        <div className="mt-6 flex items-center justify-between text-xs text-slate-400">
          <button
            type="button"
            onClick={() => {
              setMode((m) => (m === 'signin' ? 'signup' : 'signin'));
              setErrorMsg(null);
              setStatusMsg(null);
            }}
            className="font-semibold text-emerald-400 hover:underline"
          >
            {mode === 'signin' ? 'Need an account? Sign up' : 'Already have an account? Sign in'}
          </button>
          <Link href="/recipes" className="hover:text-slate-200">
            Browse public recipes
          </Link>
        </div>
      </div>
    </main>
  );
}
