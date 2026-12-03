import { AppError } from '@fitnesstrek/shared';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let browserClient: SupabaseClient | null = null;

function readPublicSupabaseConfig(): { url: string; anonKey: string } {
  const url = process.env['NEXT_PUBLIC_SUPABASE_URL'] ?? '';
  const anonKey = process.env['NEXT_PUBLIC_SUPABASE_ANON_KEY'] ?? '';
  return { url: url.trim(), anonKey: anonKey.trim() };
}

export function isWebSupabaseConfigured(): boolean {
  const { url, anonKey } = readPublicSupabaseConfig();
  return url.length > 0 && anonKey.length > 0;
}

/**
 * Browser Supabase client using ONLY the public anon key and user JWT (strict RLS).
 * Never uses SUPABASE_SERVICE_ROLE_KEY.
 */
export function getWebSupabaseClient(): SupabaseClient {
  if (browserClient) {
    return browserClient;
  }

  const { url, anonKey } = readPublicSupabaseConfig();
  if (!url || !anonKey) {
    throw new AppError('Supabase environment variables are not configured for web.', {
      code: 'VALIDATION_ERROR',
      userMessage:
        'Web app is missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local.',
    });
  }

  browserClient = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });

  return browserClient;
}

/**
 * Stateless anon Supabase client for server-side SEO catalog reads (/recipes, /recipes/[id]).
 * Never reads or writes user data and never uses any service role key.
 */
export function createPublicServerSupabaseClient(): SupabaseClient | null {
  const { url, anonKey } = readPublicSupabaseConfig();
  if (!url || !anonKey) {
    return null;
  }

  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
