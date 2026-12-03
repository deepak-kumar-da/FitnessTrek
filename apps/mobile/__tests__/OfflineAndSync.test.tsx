import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { ServerError, configureLogger } from '@fitnesstrek/shared';
import { SyncStatusPill } from '../src/components/SyncStatusPill';
import {
  enqueueAppLog,
  flushAppLogsQueue,
  getPendingAppLogCount,
  resetAppLogQueueForTests,
  setAppLogUserId,
  setCurrentScreenName,
} from '../src/lib/appLogQueue';
import { setNetworkOnlineOverride } from '../src/lib/networkStatus';
import {
  clearOfflineQueue,
  enqueueOfflineMutation,
  flushOfflineQueue,
  getOfflineQueueItems,
  getSyncStatusSnapshot,
  resetOfflineQueueForTests,
} from '../src/lib/offlineQueue';
import * as supabaseModule from '../src/lib/supabase';
import { mapSupabaseError } from '../src/lib/supabaseErrors';
import { createFoodLog, generateUuid } from '../src/lib/trackerService';

describe('Phase 7 Offline Sync Queue, LWW Conflicts & App Logs', () => {
  jest.setTimeout(15000);

  beforeEach(async () => {
    await AsyncStorage.clear();
    resetOfflineQueueForTests();
    resetAppLogQueueForTests();
    setNetworkOnlineOverride(true);
    jest.spyOn(supabaseModule, 'isSupabaseConfigured').mockReturnValue(true);
  });

  afterEach(async () => {
    setNetworkOnlineOverride(true);
    await clearOfflineQueue();
    resetAppLogQueueForTests();
    jest.restoreAllMocks();
  });

  it('logs 5 foods in airplane mode and replays them once via idempotent upsert on reconnect', async () => {
    const serverStore = new Map<string, Record<string, unknown>>();

    const mockClient = {
      from: jest.fn((table: string) => ({
        upsert: jest.fn((payload: Record<string, unknown>) => {
          if (table === 'food_logs') {
            serverStore.set(String(payload.id), payload);
          }
          return {
            select: () => ({
              single: async () => ({ data: payload, error: null }),
            }),
          };
        }),
      })),
    };

    jest.spyOn(supabaseModule, 'getSupabaseClient').mockReturnValue(mockClient as never);

    await render(<SyncStatusPill />);

    setNetworkOnlineOverride(false);
    await waitFor(() => {
      expect(screen.getByLabelText('Sync status: Offline')).toBeTruthy();
    });

    const createdIds: string[] = [];
    for (let i = 1; i <= 5; i += 1) {
      const id = generateUuid();
      createdIds.push(id);
      await createFoodLog({
        id,
        user_id: 'user-1',
        food_id: `food-${i}`,
        logged_at: '2026-12-03',
        meal_type: 'lunch',
        quantity: 1,
        name: `Offline Meal ${i}`,
        kcal: 200 + i * 10,
        protein: 15,
        carbs: 20,
        fat: 8,
        serving: '1 bowl',
      });
    }

    expect(new Set(createdIds).size).toBe(5);
    expect(serverStore.size).toBe(0);
    await waitFor(() => {
      expect(screen.getByLabelText('Sync status: Offline (5)')).toBeTruthy();
    });

    setNetworkOnlineOverride(true);
    const result = await flushOfflineQueue();

    expect(result).toEqual({ syncedCount: 5, remainingCount: 0 });
    expect(serverStore.size).toBe(5);
    await waitFor(() => {
      expect(screen.getByLabelText('Sync status: Synced')).toBeTruthy();
    });

    // Tapping Synced again replays 0 duplicate operations.
    await fireEvent.press(screen.getByRole('button', { name: 'Sync status: Synced' }));
    expect(serverStore.size).toBe(5);
  });

  it('enforces last-write-wins by updated_at when coalescing offline mutations', async () => {
    setNetworkOnlineOverride(false);

    await enqueueOfflineMutation({
      table: 'food_logs',
      kind: 'upsert',
      recordId: 'log-shared-1',
      userId: 'user-1',
      updatedAt: '2026-12-03T10:05:00.000Z',
      payload: { id: 'log-shared-1', name: 'Newer Dinner', kcal: 600 },
    });

    // Stale offline write with earlier timestamp must NOT overwrite newer queued edit.
    await enqueueOfflineMutation({
      table: 'food_logs',
      kind: 'upsert',
      recordId: 'log-shared-1',
      userId: 'user-1',
      updatedAt: '2026-12-03T10:00:00.000Z',
      payload: { id: 'log-shared-1', name: 'Stale Dinner', kcal: 400 },
    });

    let items = await getOfflineQueueItems();
    expect(items).toHaveLength(1);
    expect(items[0]?.payload.name).toBe('Newer Dinner');

    // A still newer write supersedes cleanly.
    await enqueueOfflineMutation({
      table: 'food_logs',
      kind: 'upsert',
      recordId: 'log-shared-1',
      userId: 'user-1',
      updatedAt: '2026-12-03T10:10:00.000Z',
      payload: { id: 'log-shared-1', name: 'Latest Dinner', kcal: 650 },
    });

    items = await getOfflineQueueItems();
    expect(items).toHaveLength(1);
    expect(items[0]?.payload.name).toBe('Latest Dinner');
  });

  it('preserves queue on expired AuthError and reports forced ServerError to Sentry + app_logs', async () => {
    const sentryExceptions: Error[] = [];
    const insertedAppLogs: Record<string, unknown>[] = [];

    configureLogger({
      isDev: false,
      onLog: (entry) => {
        void enqueueAppLog(entry);
      },
      reporter: {
        addBreadcrumb: jest.fn(),
        captureMessage: jest.fn(),
        captureException: (err) => {
          sentryExceptions.push(err);
        },
      },
    });

    setCurrentScreenName('(tabs)/tracker');
    setAppLogUserId('user-1');

    const authExpiredClient = {
      from: jest.fn((table: string) => {
        if (table === 'app_logs') {
          return {
            upsert: async (rows: Record<string, unknown>[]) => {
              insertedAppLogs.push(...rows);
              return { error: null };
            },
          };
        }
        return {
          upsert: () => Promise.resolve({ error: { message: 'JWT expired (401 Unauthorized)' } }),
        };
      }),
    };

    jest.spyOn(supabaseModule, 'getSupabaseClient').mockReturnValue(authExpiredClient as never);

    setNetworkOnlineOverride(false);
    await enqueueOfflineMutation({
      table: 'water_logs',
      kind: 'upsert',
      recordId: 'w-1',
      userId: 'user-1',
      updatedAt: '2026-12-03T11:00:00.000Z',
      payload: { id: 'w-1', user_id: 'user-1', logged_at: '2026-12-03', amount_ml: 250 },
    });

    setNetworkOnlineOverride(true);
    const failedSync = await flushOfflineQueue();

    expect(failedSync.remainingCount).toBe(1);
    expect(getSyncStatusSnapshot().state).toBe('error');
    expect(getSyncStatusSnapshot().lastError).toMatch(/session expired/i);

    // Forced ServerError -> friendly message + Sentry + batched app_logs insert
    const forced = mapSupabaseError(
      'Server failed to save food item.',
      new Error('500 Internal Server Error'),
    );
    expect(forced).toBeInstanceOf(ServerError);
    expect(forced.userMessage).toBe('Server failed to save food item.');
    expect(sentryExceptions.length).toBeGreaterThanOrEqual(1);

    await waitFor(async () => {
      await flushAppLogsQueue();
      expect(insertedAppLogs.length).toBeGreaterThanOrEqual(1);
    });

    expect(insertedAppLogs[0]).toEqual(
      expect.objectContaining({
        user_id: 'user-1',
        level: 'error',
        screen: '(tabs)/tracker',
        app_version: '0.1.0+1',
        device: expect.stringContaining('TestDevice'),
      }),
    );
    expect(await getPendingAppLogCount()).toBe(0);
  });
});
