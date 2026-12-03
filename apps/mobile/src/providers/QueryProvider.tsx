import { AppError, isRetryableError } from '@fitnesstrek/shared';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { QueryClient, useQueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import React, { useEffect, useState, type ReactNode } from 'react';
import { flushAppLogsQueue } from '@/lib/appLogQueue';
import { initNetworkMonitoring, subscribeNetworkStatus } from '@/lib/networkStatus';
import { flushOfflineQueue, notifyNetworkReconnected } from '@/lib/offlineQueue';

const QUERY_CACHE_KEY = 'fitnesstrek.query_cache.v1';
const CACHE_MAX_AGE_MS = 1000 * 60 * 60 * 24;

export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: CACHE_MAX_AGE_MS,
        networkMode: 'offlineFirst',
        retry: (failureCount, error) => {
          if (failureCount >= 3) {
            return false;
          }
          if (error instanceof AppError) {
            return error.retryable;
          }
          return isRetryableError(error);
        },
        retryDelay: (attemptIndex) => Math.min(5000, 400 * 2 ** attemptIndex),
      },
      mutations: {
        networkMode: 'always',
        retry: 0,
      },
    },
  });
}

const queryPersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: QUERY_CACHE_KEY,
  throttleTime: 1000,
});

function SyncLifecycleBridge() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const stopNetwork = initNetworkMonitoring();

    const triggerFlush = (): void => {
      void flushOfflineQueue({
        onSynced: () => {
          void queryClient.invalidateQueries({ queryKey: ['tracker'] });
          void queryClient.invalidateQueries({ queryKey: ['workouts'] });
          void queryClient.invalidateQueries({ queryKey: ['progress'] });
        },
      });
    };

    const unsubscribeSync = subscribeNetworkStatus((isOnline) => {
      notifyNetworkReconnected();
      if (isOnline) {
        triggerFlush();
        void flushAppLogsQueue();
      }
    });

    triggerFlush();

    return () => {
      unsubscribeSync();
      stopNetwork();
    };
  }, [queryClient]);

  return null;
}

export function QueryProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createAppQueryClient);

  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister: queryPersister,
        maxAge: CACHE_MAX_AGE_MS,
      }}
      onSuccess={() => {
        void flushOfflineQueue({
          onSynced: () => {
            void queryClient.invalidateQueries();
          },
        });
      }}
    >
      <SyncLifecycleBridge />
      {children}
    </PersistQueryClientProvider>
  );
}
