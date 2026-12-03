import type { LogContext, LogLevel } from '@fitnesstrek/shared';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { getIsOnline } from './networkStatus';
import { getSupabaseClient, isSupabaseConfigured } from './supabase';

const LOG_STORAGE_KEY = 'fitnesstrek.app_logs_queue.v1';
const MAX_STORED_LOGS = 200;
const BATCH_SIZE = 20;

export interface PendingAppLogRow {
  id: string;
  user_id: string;
  level: LogLevel;
  screen: string;
  message: string;
  context: LogContext;
  app_version: string;
  device: string;
  created_at: string;
}

let activeUserId: string | null = null;
let currentScreen = 'unknown';
let memoryQueue: PendingAppLogRow[] = [];
let loadedFromDisk = false;
let flushing = false;
let scheduledFlushTimer: ReturnType<typeof setTimeout> | null = null;

function getAppVersionString(): string {
  const version = Constants.expoConfig?.version ?? '0.1.0';
  const build =
    Constants.nativeBuildVersion ??
    (Platform.OS === 'android' ? String(Constants.expoConfig?.android?.versionCode ?? '1') : '1');
  return `${version}+${build}`;
}

function getDeviceLabel(): string {
  const model = Device.modelName ?? Platform.OS;
  const osVer = Device.osVersion ?? '';
  return `${model}${osVer ? ` (${Platform.OS} ${osVer})` : ` (${Platform.OS})`}`;
}

async function ensureQueueLoaded(): Promise<void> {
  if (loadedFromDisk) {
    return;
  }
  loadedFromDisk = true;
  try {
    const raw = await AsyncStorage.getItem(LOG_STORAGE_KEY);
    if (!raw) {
      return;
    }
    const parsed = JSON.parse(raw) as PendingAppLogRow[];
    if (Array.isArray(parsed)) {
      memoryQueue = parsed;
    }
  } catch {
    // Ignore corrupt local log storage; keep running smoothly.
  }
}

async function persistQueue(): Promise<void> {
  try {
    await AsyncStorage.setItem(LOG_STORAGE_KEY, JSON.stringify(memoryQueue));
  } catch {
    // Best-effort local persistence for app telemetry logs.
  }
}

export function setCurrentScreenName(screenName: string): void {
  const normalized = screenName.trim();
  if (normalized.length > 0) {
    currentScreen = normalized;
  }
}

export function getCurrentScreenName(): string {
  return currentScreen;
}

export function setAppLogUserId(userId: string | null): void {
  activeUserId = userId;
  if (userId) {
    void flushAppLogsQueue();
  }
}

export async function getPendingAppLogCount(): Promise<number> {
  await ensureQueueLoaded();
  return memoryQueue.length;
}

export async function enqueueAppLog(entry: {
  level: LogLevel;
  message: string;
  context?: LogContext;
  errorMessage?: string;
  screen?: string;
}): Promise<void> {
  if (!activeUserId) {
    return;
  }

  await ensureQueueLoaded();

  const row: PendingAppLogRow = {
    id: Crypto.randomUUID(),
    user_id: activeUserId,
    level: entry.level,
    screen: entry.screen ?? currentScreen,
    message: entry.message,
    context: {
      ...(entry.context ?? {}),
      ...(entry.errorMessage ? { error: entry.errorMessage } : {}),
    },
    app_version: getAppVersionString(),
    device: getDeviceLabel(),
    created_at: new Date().toISOString(),
  };

  memoryQueue.push(row);
  if (memoryQueue.length > MAX_STORED_LOGS) {
    memoryQueue = memoryQueue.slice(memoryQueue.length - MAX_STORED_LOGS);
  }
  await persistQueue();

  if (entry.level === 'error') {
    void flushAppLogsQueue();
    return;
  }

  if (!scheduledFlushTimer) {
    scheduledFlushTimer = setTimeout(() => {
      scheduledFlushTimer = null;
      void flushAppLogsQueue();
    }, 10_000);
  }
}

export async function flushAppLogsQueue(): Promise<number> {
  if (flushing || !activeUserId || !isSupabaseConfigured() || !getIsOnline()) {
    return 0;
  }

  flushing = true;
  let flushedTotal = 0;

  try {
    await ensureQueueLoaded();
    const supabase = getSupabaseClient();

    while (memoryQueue.length > 0 && getIsOnline()) {
      const batch = memoryQueue.slice(0, BATCH_SIZE);
      const { error } = await supabase.from('app_logs').upsert(
        batch.map((item) => ({
          id: item.id,
          user_id: item.user_id,
          level: item.level,
          screen: item.screen,
          message: item.message,
          context: item.context,
          app_version: item.app_version,
          device: item.device,
        })),
        { onConflict: 'id' },
      );

      if (error) {
        break;
      }

      const flushedIds = new Set(batch.map((item) => item.id));
      memoryQueue = memoryQueue.filter((item) => !flushedIds.has(item.id));
      flushedTotal += batch.length;
      await persistQueue();
    }
  } catch {
    // Keep queued logs intact for the next online flush without recursing into logger.
  } finally {
    flushing = false;
  }

  return flushedTotal;
}

export function resetAppLogQueueForTests(): void {
  activeUserId = null;
  currentScreen = 'unknown';
  memoryQueue = [];
  loadedFromDisk = false;
  flushing = false;
  if (scheduledFlushTimer) {
    clearTimeout(scheduledFlushTimer);
    scheduledFlushTimer = null;
  }
}
