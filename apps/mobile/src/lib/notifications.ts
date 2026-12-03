import {
  AppError,
  logger,
  type ReminderKind,
  type ReminderScheduleItem,
} from '@fitnesstrek/shared';
import {
  AndroidImportance,
  SchedulableTriggerInputTypes,
  cancelScheduledNotificationAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const STORAGE_KEY = 'fitnesstrek.reminders.v1';

export const DEFAULT_REMINDER_SCHEDULES: Record<ReminderKind, ReminderScheduleItem> = {
  meals: {
    kind: 'meals',
    enabled: false,
    hour: 12,
    minute: 30,
    title: 'Time to log your meal',
    body: 'Track your meals and macros in FitnessTrek.',
  },
  water: {
    kind: 'water',
    enabled: false,
    hour: 15,
    minute: 0,
    title: 'Hydration check',
    body: 'Log a glass of water toward your daily goal.',
  },
  weight: {
    kind: 'weight',
    enabled: false,
    hour: 8,
    minute: 0,
    title: 'Morning weigh-in',
    body: 'Log your weight to keep your daily calorie target up to date.',
  },
};

export function reminderNotificationId(kind: ReminderKind): string {
  return `fitnesstrek-reminder-${kind}`;
}

export function initNotificationsHandler(): void {
  if (Platform.OS === 'web') {
    return;
  }
  setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export async function loadReminderPreferences(): Promise<
  Record<ReminderKind, ReminderScheduleItem>
> {
  try {
    let raw: string | null = null;
    if (Platform.OS === 'web') {
      raw = typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) : null;
    } else {
      raw = await SecureStore.getItemAsync(STORAGE_KEY);
    }
    if (!raw) {
      return { ...DEFAULT_REMINDER_SCHEDULES };
    }
    const parsed = JSON.parse(raw) as Partial<Record<ReminderKind, ReminderScheduleItem>>;
    return {
      meals: { ...DEFAULT_REMINDER_SCHEDULES.meals, ...parsed.meals },
      water: { ...DEFAULT_REMINDER_SCHEDULES.water, ...parsed.water },
      weight: { ...DEFAULT_REMINDER_SCHEDULES.weight, ...parsed.weight },
    };
  } catch (error) {
    logger.warn('Could not load saved reminder preferences', {
      reason: error instanceof Error ? error.message : String(error),
    });
    return { ...DEFAULT_REMINDER_SCHEDULES };
  }
}

async function saveReminderPreferences(
  prefs: Record<ReminderKind, ReminderScheduleItem>,
): Promise<void> {
  const serialized = JSON.stringify(prefs);
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, serialized);
    }
    return;
  }
  await SecureStore.setItemAsync(STORAGE_KEY, serialized);
}

async function ensureNotificationPermissionAndChannel(): Promise<void> {
  if (Platform.OS === 'web') {
    throw new AppError('Local reminders are not supported in web browsers.', {
      code: 'VALIDATION_ERROR',
      userMessage: 'Daily push reminders require the Android or iOS mobile app.',
    });
  }

  if (Platform.OS === 'android') {
    await setNotificationChannelAsync('reminders', {
      name: 'Daily Reminders',
      importance: AndroidImportance.DEFAULT,
    });
  }

  const current = await getPermissionsAsync();
  let status = current.status;
  if (status !== 'granted') {
    const requested = await requestPermissionsAsync();
    status = requested.status;
  }

  if (status !== 'granted') {
    throw new AppError('Notification permission denied', {
      code: 'PERMISSION_DENIED',
      userMessage: 'Notification permission was denied. Enable notifications in device settings.',
      retryable: false,
    });
  }
}

export async function updateReminderSchedule(
  currentPrefs: Record<ReminderKind, ReminderScheduleItem>,
  nextItem: ReminderScheduleItem,
): Promise<Record<ReminderKind, ReminderScheduleItem>> {
  const id = reminderNotificationId(nextItem.kind);

  try {
    if (Platform.OS !== 'web') {
      await cancelScheduledNotificationAsync(id).catch(() => {});
    }

    if (nextItem.enabled) {
      await ensureNotificationPermissionAndChannel();
      await scheduleNotificationAsync({
        identifier: id,
        content: {
          title: nextItem.title,
          body: nextItem.body,
          sound: true,
        },
        trigger: {
          type: SchedulableTriggerInputTypes.DAILY,
          hour: nextItem.hour,
          minute: nextItem.minute,
          ...(Platform.OS === 'android' ? { channelId: 'reminders' } : {}),
        },
      });
    }

    const updatedPrefs: Record<ReminderKind, ReminderScheduleItem> = {
      ...currentPrefs,
      [nextItem.kind]: nextItem,
    };
    await saveReminderPreferences(updatedPrefs);
    return updatedPrefs;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    logger.error('Failed updating reminder schedule', error, { kind: nextItem.kind });
    throw new AppError('Failed scheduling reminder', {
      code: 'UNKNOWN_ERROR',
      userMessage: 'Could not update reminder schedule. Please try again.',
      retryable: true,
      cause: error,
    });
  }
}

export async function sendTestReminderNotification(item: ReminderScheduleItem): Promise<void> {
  try {
    await ensureNotificationPermissionAndChannel();
    await scheduleNotificationAsync({
      content: {
        title: `${item.title} (Test)`,
        body: item.body,
        sound: true,
      },
      trigger: {
        type: SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 2,
        repeats: false,
        ...(Platform.OS === 'android' ? { channelId: 'reminders' } : {}),
      },
    });
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    logger.error('Failed scheduling test notification', error);
    throw new AppError('Could not schedule test reminder', {
      code: 'UNKNOWN_ERROR',
      userMessage: 'Could not send test reminder.',
      retryable: true,
      cause: error,
    });
  }
}

export async function cancelAllFitnessTrekReminders(): Promise<void> {
  try {
    if (Platform.OS !== 'web') {
      await Promise.all([
        cancelScheduledNotificationAsync(reminderNotificationId('meals')).catch(() => {}),
        cancelScheduledNotificationAsync(reminderNotificationId('water')).catch(() => {}),
        cancelScheduledNotificationAsync(reminderNotificationId('weight')).catch(() => {}),
      ]);
      await SecureStore.deleteItemAsync(STORAGE_KEY).catch(() => {});
    } else if (typeof window !== 'undefined') {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch (error) {
    logger.warn('Failed clearing reminders on sign out/deletion', {
      reason: error instanceof Error ? error.message : String(error),
    });
  }
}
