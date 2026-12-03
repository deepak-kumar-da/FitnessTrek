'use client';

import type { AppError, Profile } from '@fitnesstrek/shared';
import type { Session, User } from '@supabase/supabase-js';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getWebSupabaseClient, isWebSupabaseConfigured } from '@/lib/supabase';
import { fetchWebProfile } from '@/lib/webService';

export interface WebAuthContextValue {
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

const WebAuthContext = createContext<WebAuthContextValue | null>(null);

export function WebAuthProvider({ children }: { children: React.ReactNode }) {
  const isConfigured = isWebSupabaseConfigured();
  const [isLoading, setIsLoading] = useState(isConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState<AppError | null>(null);

  const loadProfileForUser = useCallback(async (userId: string) => {
    setProfileError(null);
    try {
      const loaded = await fetchWebProfile(userId);
      setProfile(loaded);
    } catch (error) {
      setProfileError(error as AppError);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!session?.user) {
      setProfile(null);
      return;
    }
    await loadProfileForUser(session.user.id);
  }, [loadProfileForUser, session]);

  useEffect(() => {
    if (!isConfigured) {
      return;
    }

    let mounted = true;
    const supabase = getWebSupabaseClient();

    const init = async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!mounted) {
          return;
        }
        setSession(data.session);
        if (data.session?.user) {
          await loadProfileForUser(data.session.user.id);
        }
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    };

    void init();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) {
        return;
      }
      setSession(nextSession);
      if (nextSession?.user) {
        void loadProfileForUser(nextSession.user.id);
      } else {
        setProfile(null);
        setProfileError(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [isConfigured, loadProfileForUser]);

  const signOut = useCallback(async () => {
    if (isConfigured) {
      const supabase = getWebSupabaseClient();
      await supabase.auth.signOut();
    }
    setSession(null);
    setProfile(null);
  }, [isConfigured]);

  return (
    <WebAuthContext.Provider
      value={{
        isConfigured,
        isLoading,
        session,
        user: session?.user ?? null,
        profile,
        profileError,
        refreshProfile,
        setProfile,
        signOut,
      }}
    >
      {children}
    </WebAuthContext.Provider>
  );
}

export function useWebAuth(): WebAuthContextValue {
  const ctx = useContext(WebAuthContext);
  if (!ctx) {
    throw new Error('useWebAuth must be used inside WebAuthProvider');
  }
  return ctx;
}
