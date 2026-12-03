import { AppError, logger, type Profile } from '@fitnesstrek/shared';
import type { Session, User } from '@supabase/supabase-js';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { setAppLogUserId } from '@/lib/appLogQueue';
import { fetchProfile, signOutCurrentUser } from '@/lib/profileService';
import { clearOfflineQueue } from '@/lib/offlineQueue';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';

export interface AuthContextValue {
  isConfigured: boolean;
  isLoading: boolean;
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  profileError: AppError | null;
  refreshProfile: () => Promise<void>;
  setProfile: (profile: Profile | null) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const isConfigured = isSupabaseConfigured();
  const [isLoading, setIsLoading] = useState<boolean>(isConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState<AppError | null>(null);

  const loadProfileForSession = useCallback(async (activeSession: Session | null) => {
    setAppLogUserId(activeSession?.user?.id ?? null);
    if (!activeSession?.user) {
      setProfile(null);
      setProfileError(null);
      return;
    }

    try {
      setProfileError(null);
      const loaded = await fetchProfile(activeSession.user.id);
      setProfile(loaded);
    } catch (error) {
      const appError =
        error instanceof AppError
          ? error
          : new AppError('Could not load your profile', {
              code: 'SERVER_ERROR',
              userMessage: 'Could not load your profile. Please retry.',
              retryable: true,
              cause: error,
            });
      logger.error('AuthProvider profile load failed', appError);
      setProfileError(appError);
    }
  }, []);

  useEffect(() => {
    if (!isConfigured) {
      return;
    }

    let mounted = true;
    const supabase = getSupabaseClient();

    supabase.auth
      .getSession()
      .then(async ({ data, error }) => {
        if (!mounted) {
          return;
        }
        if (error) {
          logger.error('Failed to read initial Supabase session', error);
        }
        const initialSession = data.session ?? null;
        setSession(initialSession);
        await loadProfileForSession(initialSession);
        if (mounted) {
          setIsLoading(false);
        }
      })
      .catch((error: unknown) => {
        logger.error('Unexpected error loading initial session', error);
        if (mounted) {
          setIsLoading(false);
        }
      });

    const { data: subscription } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!mounted) {
        return;
      }
      setSession(nextSession);
      await loadProfileForSession(nextSession);
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, [isConfigured, loadProfileForSession]);

  const refreshProfile = useCallback(async () => {
    await loadProfileForSession(session);
  }, [loadProfileForSession, session]);

  const signOut = useCallback(async () => {
    await signOutCurrentUser();
    setAppLogUserId(null);
    await clearOfflineQueue();
    setSession(null);
    setProfile(null);
    setProfileError(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      isConfigured,
      isLoading,
      session,
      user: session?.user ?? null,
      profile,
      profileError,
      refreshProfile,
      setProfile,
      signOut,
    }),
    [isConfigured, isLoading, profile, profileError, refreshProfile, session, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
