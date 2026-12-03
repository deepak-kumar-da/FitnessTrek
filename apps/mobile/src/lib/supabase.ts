import { AppError, logger } from '@fitnesstrek/shared';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const CHUNK_SIZE = 1800;

interface AuthStorage {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
}

const memoryStorage = new Map<string, string>();

const webStorage: AuthStorage = {
  async getItem(key: string): Promise<string | null> {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
    return memoryStorage.get(key) ?? null;
  },
  async setItem(key: string, value: string): Promise<void> {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
      return;
    }
    memoryStorage.set(key, value);
  },
  async removeItem(key: string): Promise<void> {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
      return;
    }
    memoryStorage.delete(key);
  },
};

// Chunked SecureStore avoids Android's 2048-byte limit on JWT session payloads.
const secureStoreAdapter: AuthStorage = {
  async getItem(key: string): Promise<string | null> {
    try {
      const countRaw = await SecureStore.getItemAsync(`${key}.__count`);
      if (countRaw !== null) {
        const count = Number(countRaw);
        if (Number.isInteger(count) && count > 0) {
          const parts: string[] = [];
          for (let i = 0; i < count; i += 1) {
            const chunk = await SecureStore.getItemAsync(`${key}.__chunk_${i}`);
            if (chunk === null) {
              return null;
            }
            parts.push(chunk);
          }
          return parts.join('');
        }
      }
      return await SecureStore.getItemAsync(key);
    } catch (error) {
      logger.error('Failed to read auth session from SecureStore', error, { key });
      return null;
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    try {
      await secureStoreAdapter.removeItem(key);
      if (value.length <= CHUNK_SIZE) {
        await SecureStore.setItemAsync(key, value);
        return;
      }

      const chunks: string[] = [];
      for (let offset = 0; offset < value.length; offset += CHUNK_SIZE) {
        chunks.push(value.slice(offset, offset + CHUNK_SIZE));
      }

      await SecureStore.setItemAsync(`${key}.__count`, String(chunks.length));
      await Promise.all(
        chunks.map((chunk, index) => SecureStore.setItemAsync(`${key}.__chunk_${index}`, chunk)),
      );
    } catch (error) {
      logger.error('Failed to persist auth session to SecureStore', error, { key });
    }
  },

  async removeItem(key: string): Promise<void> {
    try {
      const countRaw = await SecureStore.getItemAsync(`${key}.__count`);
      if (countRaw !== null) {
        const count = Number(countRaw);
        if (Number.isInteger(count) && count > 0) {
          await Promise.all(
            Array.from({ length: count }, (_, index) =>
              SecureStore.deleteItemAsync(`${key}.__chunk_${index}`),
            ),
          );
        }
        await SecureStore.deleteItemAsync(`${key}.__count`);
      }
      await SecureStore.deleteItemAsync(key);
    } catch (error) {
      logger.error('Failed to remove auth session from SecureStore', error, { key });
    }
  },
};

let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(url && url.trim().length > 0 && anonKey && anonKey.trim().length > 0);
}

export function getSupabaseClient(): SupabaseClient {
  if (cachedClient) {
    return cachedClient;
  }

  const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    throw new AppError('Supabase environment variables are not configured', {
      code: 'VALIDATION_ERROR',
      userMessage:
        'Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to apps/mobile/.env.',
    });
  }

  cachedClient = createClient(url, anonKey, {
    auth: {
      storage: Platform.OS === 'web' ? webStorage : secureStoreAdapter,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: Platform.OS === 'web',
    },
  });

  return cachedClient;
}
