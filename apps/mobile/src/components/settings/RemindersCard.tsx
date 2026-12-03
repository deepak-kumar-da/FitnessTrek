import { AppError, type ReminderKind, type ReminderScheduleItem } from '@fitnesstrek/shared';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import {
  DEFAULT_REMINDER_SCHEDULES,
  loadReminderPreferences,
  sendTestReminderNotification,
  updateReminderSchedule,
} from '@/lib/notifications';

const KIND_LABELS: Record<ReminderKind, string> = {
  meals: 'Meal Logging',
  water: 'Water Intake',
  weight: 'Weight Check-in',
};

const TIME_PRESETS: Record<
  ReminderKind,
  readonly { hour: number; minute: number; label: string }[]
> = {
  meals: [
    { hour: 12, minute: 30, label: '12:30' },
    { hour: 13, minute: 0, label: '13:00' },
    { hour: 19, minute: 30, label: '19:30' },
  ],
  water: [
    { hour: 10, minute: 0, label: '10:00' },
    { hour: 15, minute: 0, label: '15:00' },
    { hour: 18, minute: 0, label: '18:00' },
  ],
  weight: [
    { hour: 7, minute: 30, label: '07:30' },
    { hour: 8, minute: 0, label: '08:00' },
    { hour: 21, minute: 0, label: '21:00' },
  ],
};

function formatTime(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function RemindersCard() {
  const [prefs, setPrefs] = useState<Record<ReminderKind, ReminderScheduleItem>>(
    DEFAULT_REMINDER_SCHEDULES,
  );
  const [busyKind, setBusyKind] = useState<ReminderKind | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void loadReminderPreferences().then((loaded) => {
      if (active) {
        setPrefs(loaded);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleUpdateItem = async (nextItem: ReminderScheduleItem): Promise<void> => {
    setBusyKind(nextItem.kind);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const updated = await updateReminderSchedule(prefs, nextItem);
      setPrefs(updated);
      setStatusMessage(
        nextItem.enabled
          ? `${KIND_LABELS[nextItem.kind]} reminder scheduled daily at ${formatTime(
              nextItem.hour,
              nextItem.minute,
            )}.`
          : `${KIND_LABELS[nextItem.kind]} reminder turned off.`,
      );
    } catch (error) {
      setErrorMessage(
        error instanceof AppError ? error.userMessage : 'Could not update reminder settings.',
      );
    } finally {
      setBusyKind(null);
    }
  };

  const handleTest = async (item: ReminderScheduleItem): Promise<void> => {
    setBusyKind(item.kind);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await sendTestReminderNotification(item);
      setStatusMessage(`Test reminder scheduled in 2 seconds for ${KIND_LABELS[item.kind]}.`);
    } catch (error) {
      setErrorMessage(
        error instanceof AppError ? error.userMessage : 'Could not schedule test notification.',
      );
    } finally {
      setBusyKind(null);
    }
  };

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="subtitle">Reminders</ThemedText>
      <Text style={styles.subtitle}>
        Daily local notifications for meals, water, and weigh-ins.
      </Text>

      {(['meals', 'water', 'weight'] as const).map((kind) => {
        const item = prefs[kind];
        return (
          <View key={kind} style={styles.reminderRow}>
            <View style={styles.reminderHeader}>
              <View style={styles.labelCol}>
                <Text style={styles.reminderTitle}>{KIND_LABELS[kind]}</Text>
                <Text style={styles.reminderTime}>
                  {item.enabled
                    ? `Daily at ${formatTime(item.hour, item.minute)}`
                    : `Off (default ${formatTime(item.hour, item.minute)})`}
                </Text>
              </View>
              <Switch
                value={item.enabled}
                disabled={busyKind === kind}
                onValueChange={(enabled) => void handleUpdateItem({ ...item, enabled })}
                accessibilityLabel={`Toggle ${KIND_LABELS[kind]} reminder`}
              />
            </View>

            <View style={styles.presetRow}>
              {TIME_PRESETS[kind].map((preset) => {
                const selected = item.hour === preset.hour && item.minute === preset.minute;
                return (
                  <Pressable
                    key={preset.label}
                    onPress={() =>
                      void handleUpdateItem({
                        ...item,
                        hour: preset.hour,
                        minute: preset.minute,
                        enabled: true,
                      })
                    }
                    style={[styles.timeChip, selected && styles.timeChipActive]}
                    accessibilityRole="button"
                  >
                    <Text style={[styles.timeText, selected && styles.timeTextActive]}>
                      {preset.label}
                    </Text>
                  </Pressable>
                );
              })}

              <Pressable
                onPress={() => void handleTest(item)}
                disabled={busyKind === kind}
                style={styles.testChip}
                accessibilityRole="button"
                accessibilityLabel={`Test ${KIND_LABELS[kind]} reminder`}
              >
                <Text style={styles.testChipText}>Test</Text>
              </Pressable>
            </View>
          </View>
        );
      })}

      {errorMessage && (
        <View style={styles.errorBox} accessibilityRole="alert">
          <Text style={styles.errorText}>{errorMessage}</Text>
        </View>
      )}

      {statusMessage && (
        <View style={styles.infoBox}>
          <Text style={styles.infoText}>{statusMessage}</Text>
        </View>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, padding: 18, gap: 12 },
  subtitle: { color: '#94A3B8', fontSize: 12 },
  reminderRow: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  reminderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  labelCol: { gap: 2 },
  reminderTitle: { color: '#F8FAFC', fontSize: 14, fontWeight: '700' },
  reminderTime: { color: '#94A3B8', fontSize: 12 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  timeChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
  },
  timeChipActive: {
    borderColor: '#10B981',
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
  },
  timeText: { color: '#CBD5E1', fontSize: 12, fontWeight: '600' },
  timeTextActive: { color: '#10B981' },
  testChip: {
    marginLeft: 'auto',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
  },
  testChipText: { color: '#38BDF8', fontSize: 12, fontWeight: '700' },
  errorBox: {
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderWidth: 1,
    borderColor: '#EF4444',
    borderRadius: 10,
    padding: 10,
  },
  errorText: { color: '#FCA5A5', fontSize: 12 },
  infoBox: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderWidth: 1,
    borderColor: '#10B981',
    borderRadius: 10,
    padding: 10,
  },
  infoText: { color: '#6EE7B7', fontSize: 12 },
});
