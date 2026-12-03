import {
  AuthError,
  AppError,
  NetworkError,
  logger,
  resolveLastWriteWins,
  retryWithBackoff,
} from '@fitnesstrek/shared';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { flushAppLogsQueue } from './appLogQueue';
import { getIsOnline } from './networkStatus';
import { getSupabaseClient, isSupabaseConfigured } from './supabase';
import { isNetworkLikeError, mapSupabaseError } from './supabaseErrors';

const QUEUE_STORAGE_KEY = 'fitnesstrek.offline_queue.v1';

export type OfflineEntityTable =
  'food_logs' | 'water_logs' | 'workout_logs' | 'weight_logs' | 'custom_workouts';

export type OfflineOperationKind = 'upsert' | 'soft_delete';

export interface OfflineMutationItem {
  queueId: string;
  table: OfflineEntityTable;
  kind: OfflineOperationKind;
  recordId: string;
  userId: string;
  updatedAt: string;
  deletedAt?: string;
  payload: Record<string, unknown>;
  profileDailyKcalGoal?: number;
}

export type SyncIndicatorState = 'synced' | 'syncing' | 'offline' | 'error';

export interface SyncStatusSnapshot {
  state: SyncIndicatorState;
  pendingCount: number;
  lastSyncedAt: string | null;
  lastError: string | null;
}

type SyncListener = (snapshot: SyncStatusSnapshot) => void;

const listeners = new Set<SyncListener>();
let memoryQueue: OfflineMutationItem[] = [];
let loadedFromDisk = false;
let flushing = false;
let lastSyncedAt: string | null = null;
let lastError: string | null = null;

function computeSnapshot(): SyncStatusSnapshot {
  const online = getIsOnline();
  let state: SyncIndicatorState = 'synced';
  if (flushing) {
    state = 'syncing';
  } else if (!online) {
    state = 'offline';
  } else if (lastError) {
    state = 'error';
  }

  return {
    state,
    pendingCount: memoryQueue.length,
    lastSyncedAt,
    lastError,
  };
}

function emitStatus(): void {
  const snapshot = computeSnapshot();
  for (const listener of listeners) {
    listener(snapshot);
  }
}

async function ensureQueueLoaded(): Promise<void> {
  if (loadedFromDisk) {
    return;
  }
  loadedFromDisk = true;
  try {
    const raw = await AsyncStorage.getItem(QUEUE_STORAGE_KEY);
    if (!raw) {
      return;
    }
    const parsed = JSON.parse(raw) as OfflineMutationItem[];
    if (Array.isArray(parsed)) {
      memoryQueue = parsed;
    }
  } catch (error) {
    logger.warn('Could not parse persisted offline queue; starting empty', {
      reason: error instanceof Error ? error.message : String(error),
    });
    memoryQueue = [];
  }
}

async function persistQueue(): Promise<void> {
  try {
    await AsyncStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(memoryQueue));
  } catch (error) {
    logger.error('Failed persisting offline queue to AsyncStorage', error);
  }
}

export async function getOfflineQueueItems(): Promise<OfflineMutationItem[]> {
  await ensureQueueLoaded();
  return [...memoryQueue];
}

export function getSyncStatusSnapshot(): SyncStatusSnapshot {
  return computeSnapshot();
}

export function subscribeSyncStatus(listener: SyncListener): () => void {
  listeners.add(listener);
  void ensureQueueLoaded().then(() => {
    listener(computeSnapshot());
  });
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Enqueues an idempotent write or soft delete using client UUID and `updated_at`
 * last-write-wins coalescing so replays never duplicate or regress newer edits.
 */
export async function enqueueOfflineMutation(
  item: Omit<OfflineMutationItem, 'queueId'>,
): Promise<void> {
  await ensureQueueLoaded();

  const candidate: OfflineMutationItem = {
    ...item,
    queueId: `${item.table}:${item.recordId}`,
  };

  const existingIndex = memoryQueue.findIndex(
    (entry) => entry.table === candidate.table && entry.recordId === candidate.recordId,
  );

  if (existingIndex >= 0) {
    const existing = memoryQueue[existingIndex];
    if (existing) {
      const resolution = resolveLastWriteWins(
        { id: candidate.recordId, updated_at: candidate.updatedAt },
        { id: existing.recordId, updated_at: existing.updatedAt },
      );
      if (resolution.source === 'incoming') {
        memoryQueue[existingIndex] = candidate;
      }
    }
  } else {
    memoryQueue.push(candidate);
  }

  lastError = null;
  await persistQueue();
  emitStatus();
}

async function executeQueuedMutation(item: OfflineMutationItem): Promise<void> {
  const supabase = getSupabaseClient();

  if (item.kind === 'soft_delete') {
    const { error } = await supabase
      .from(item.table)
      .update({
        deleted_at: item.deletedAt ?? item.updatedAt,
        updated_at: item.updatedAt,
      })
      .eq('id', item.recordId)
      .eq('user_id', item.userId);

    if (error) {
      throw mapSupabaseError(`Could not sync delete for ${item.table}.`, error);
    }
    return;
  }

  const { error } = await supabase.from(item.table).upsert(
    {
      ...item.payload,
      updated_at: item.updatedAt,
    },
    { onConflict: 'id' },
  );

  if (error) {
    throw mapSupabaseError(`Could not sync write for ${item.table}.`, error);
  }

  if (item.table === 'weight_logs' && typeof item.profileDailyKcalGoal === 'number') {
    const { error: profileError } = await supabase
      .from('profiles')
      .update({
        daily_kcal_goal: item.profileDailyKcalGoal,
        updated_at: item.updatedAt,
      })
      .eq('id', item.userId);
    if (profileError) {
      throw mapSupabaseError('Weight synced, but could not update calorie goal.', profileError);
    }
  }
}

export async function flushOfflineQueue(options?: {
  onSynced?: (tables: OfflineEntityTable[]) => void;
}): Promise<{ syncedCount: number; remainingCount: number }> {
  await ensureQueueLoaded();

  if (flushing) {
    return { syncedCount: 0, remainingCount: memoryQueue.length };
  }

  if (!getIsOnline() || !isSupabaseConfigured()) {
    emitStatus();
    return { syncedCount: 0, remainingCount: memoryQueue.length };
  }

  if (memoryQueue.length === 0) {
    lastError = null;
    emitStatus();
    void flushAppLogsQueue();
    return { syncedCount: 0, remainingCount: 0 };
  }

  flushing = true;
  lastError = null;
  emitStatus();

  let syncedCount = 0;
  const touchedTables = new Set<OfflineEntityTable>();

  try {
    while (memoryQueue.length > 0) {
      if (!getIsOnline()) {
        break;
      }

      const current = memoryQueue[0];
      if (!current) {
        break;
      }

      await retryWithBackoff(() => executeQueuedMutation(current), {
        maxAttempts: 3,
        baseDelayMs: 300,
        maxDelayMs: 2500,
      });

      memoryQueue = memoryQueue.slice(1);
      syncedCount += 1;
      touchedTables.add(current.table);
      await persistQueue();
      emitStatus();
    }

    if (memoryQueue.length === 0) {
      lastSyncedAt = new Date().toISOString();
    }

    if (touchedTables.size > 0) {
      options?.onSynced?.(Array.from(touchedTables));
    }

    void flushAppLogsQueue();
  } catch (error) {
    if (error instanceof NetworkError) {
      lastError = null;
    } else if (error instanceof AuthError) {
      lastError = error.userMessage;
    } else if (error instanceof AppError) {
      lastError = error.userMessage;
    } else {
      lastError = 'Sync failed. Tap to retry.';
    }
  } finally {
    flushing = false;
    emitStatus();
  }

  return { syncedCount, remainingCount: memoryQueue.length };
}

export async function clearOfflineQueue(): Promise<void> {
  memoryQueue = [];
  lastError = null;
  lastSyncedAt = null;
  loadedFromDisk = true;
  await persistQueue();
  emitStatus();
}

export function notifyNetworkReconnected(): void {
  emitStatus();
}

export function resetOfflineQueueForTests(): void {
  memoryQueue = [];
  loadedFromDisk = false;
  flushing = false;
  lastSyncedAt = null;
  lastError = null;
}

/**
 * Executes a remote write with exponential backoff when online, seamlessly falling back
 * to the persistent AsyncStorage offline queue when offline or experiencing a network drop.
 * Non-network errors (ServerError, AuthError, ValidationError) still throw immediately.
 */
export async function executeWithOfflineFallback<T>(options: {
  queueItem: Omit<OfflineMutationItem, 'queueId'>;
  onlineOperation: () => Promise<T>;
  offlineFallbackResult: T;
  errorMessage: string;
}): Promise<T> {
  if (!getIsOnline()) {
    await enqueueOfflineMutation(options.queueItem);
    return options.offlineFallbackResult;
  }

  try {
    return await retryWithBackoff(() => options.onlineOperation(), {
      maxAttempts: 2,
      baseDelayMs: 250,
    });
  } catch (error) {
    if (isNetworkLikeError(error)) {
      await enqueueOfflineMutation(options.queueItem);
      return options.offlineFallbackResult;
    }
    throw mapSupabaseError(options.errorMessage, error);
  }
}
