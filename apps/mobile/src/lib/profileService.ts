import { AppError, logger, type Profile, type ProfileUpsertInput } from '@fitnesstrek/shared';
import type { Session } from '@supabase/supabase-js';
import { makeRedirectUri } from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { getSupabaseClient } from './supabase';

WebBrowser.maybeCompleteAuthSession();

function mapSupabaseError(
  contextMessage: string,
  error: unknown,
  code: 'AUTH_ERROR' | 'NETWORK_ERROR' | 'SERVER_ERROR' = 'SERVER_ERROR',
): AppError {
  if (error instanceof AppError) {
    return error;
  }

  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message: unknown }).message)
        : 'Unexpected error';

  const isNetwork = /network|fetch|timeout|failed to connect/i.test(rawMessage);
  const resolvedCode = isNetwork ? 'NETWORK_ERROR' : code;

  logger.error(contextMessage, error, { code: resolvedCode });

  return new AppError(rawMessage, {
    code: resolvedCode,
    userMessage: isNetwork
      ? 'Network error. Please check your connection and try again.'
      : rawMessage || contextMessage,
    retryable: isNetwork || resolvedCode === 'SERVER_ERROR',
    cause: error,
  });
}

export async function signInWithEmail(email: string, password: string): Promise<Session | null> {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      throw mapSupabaseError('Email sign-in failed', error, 'AUTH_ERROR');
    }
    return data.session;
  } catch (error) {
    throw mapSupabaseError('Email sign-in failed', error, 'AUTH_ERROR');
  }
}

export async function signUpWithEmail(
  email: string,
  password: string,
): Promise<{ session: Session | null; needsEmailConfirmation: boolean }> {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
    });
    if (error) {
      throw mapSupabaseError('Email sign-up failed', error, 'AUTH_ERROR');
    }
    return {
      session: data.session,
      needsEmailConfirmation: Boolean(data.user && !data.session),
    };
  } catch (error) {
    throw mapSupabaseError('Email sign-up failed', error, 'AUTH_ERROR');
  }
}

function extractAuthParams(callbackUrl: string): {
  code: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  errorDescription: string | null;
} {
  const parsed = new URL(callbackUrl);
  const hashParams = new URLSearchParams(parsed.hash.startsWith('#') ? parsed.hash.slice(1) : '');
  const queryParams = parsed.searchParams;

  return {
    code: queryParams.get('code') ?? hashParams.get('code'),
    accessToken: hashParams.get('access_token') ?? queryParams.get('access_token'),
    refreshToken: hashParams.get('refresh_token') ?? queryParams.get('refresh_token'),
    errorDescription:
      queryParams.get('error_description') ??
      hashParams.get('error_description') ??
      queryParams.get('error'),
  };
}

export async function signInWithGoogleOAuth(): Promise<Session | null> {
  try {
    const supabase = getSupabaseClient();
    const redirectTo = makeRedirectUri({
      scheme: 'fitnesstrek',
      path: 'auth/callback',
    });

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: true,
      },
    });

    if (error || !data?.url) {
      throw mapSupabaseError(
        'Failed to start Google sign-in',
        error ?? new Error('Missing OAuth URL'),
        'AUTH_ERROR',
      );
    }

    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type !== 'success' || !result.url) {
      if (result.type === 'cancel' || result.type === 'dismiss') {
        throw new AppError('Google sign-in cancelled by user', {
          code: 'AUTH_ERROR',
          userMessage: 'Google sign-in was cancelled.',
          retryable: true,
        });
      }
      throw new AppError('Google sign-in did not complete', {
        code: 'AUTH_ERROR',
        userMessage: 'Could not complete Google sign-in. Please try again.',
        retryable: true,
      });
    }

    const params = extractAuthParams(result.url);
    if (params.errorDescription) {
      throw new AppError(params.errorDescription, {
        code: 'AUTH_ERROR',
        userMessage: params.errorDescription,
        retryable: true,
      });
    }

    if (params.code) {
      const exchanged = await supabase.auth.exchangeCodeForSession(params.code);
      if (exchanged.error) {
        throw mapSupabaseError('Failed to exchange OAuth code', exchanged.error, 'AUTH_ERROR');
      }
      return exchanged.data.session;
    }

    if (params.accessToken && params.refreshToken) {
      const sessionRes = await supabase.auth.setSession({
        access_token: params.accessToken,
        refresh_token: params.refreshToken,
      });
      if (sessionRes.error) {
        throw mapSupabaseError(
          'Failed to establish Google session',
          sessionRes.error,
          'AUTH_ERROR',
        );
      }
      return sessionRes.data.session;
    }

    throw new AppError('OAuth callback missing credentials', {
      code: 'AUTH_ERROR',
      userMessage: 'Google sign-in did not return session tokens.',
      retryable: true,
    });
  } catch (error) {
    throw mapSupabaseError('Google sign-in failed', error, 'AUTH_ERROR');
  }
}

export async function signOutCurrentUser(): Promise<void> {
  try {
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.signOut();
    if (error) {
      throw mapSupabaseError('Sign-out failed', error, 'AUTH_ERROR');
    }
  } catch (error) {
    throw mapSupabaseError('Sign-out failed', error, 'AUTH_ERROR');
  }
}

export async function fetchProfile(userId: string): Promise<Profile | null> {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .is('deleted_at', null)
      .maybeSingle();

    if (error) {
      throw mapSupabaseError('Failed to fetch user profile', error, 'SERVER_ERROR');
    }

    if (!data) {
      return null;
    }

    return data as Profile;
  } catch (error) {
    throw mapSupabaseError('Failed to fetch user profile', error, 'SERVER_ERROR');
  }
}

export async function upsertProfile(input: ProfileUpsertInput): Promise<Profile> {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('profiles')
      .upsert(input, { onConflict: 'id' })
      .select('*')
      .single();

    if (error || !data) {
      throw mapSupabaseError(
        'Failed to save user profile',
        error ?? new Error('No profile row returned'),
        'SERVER_ERROR',
      );
    }

    return data as Profile;
  } catch (error) {
    throw mapSupabaseError('Failed to save user profile', error, 'SERVER_ERROR');
  }
}

export async function recordInitialWeightLog(
  userId: string,
  weightKg: number,
  loggedAt: string,
): Promise<void> {
  try {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('weight_logs').insert({
      user_id: userId,
      weight_kg: weightKg,
      logged_at: loggedAt,
    });

    if (error) {
      throw mapSupabaseError('Failed to record initial weight log', error, 'SERVER_ERROR');
    }
  } catch (error) {
    throw mapSupabaseError('Failed to record initial weight log', error, 'SERVER_ERROR');
  }
}
