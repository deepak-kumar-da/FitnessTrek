import { calculateWorkoutBurnKcal, kgToLb, type Units } from '@fitnesstrek/shared';
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

export interface SelectableWorkoutActivity {
  workoutCatalogId: string | null;
  name: string;
  category: string;
  met: number;
}

export interface LogWorkoutModalProps {
  visible: boolean;
  activity: SelectableWorkoutActivity | null;
  weightKg: number;
  units: Units;
  defaultDurationMinutes?: number;
  isSubmitting?: boolean;
  onClose: () => void;
  onConfirm: (durationMinutes: number, burnedKcal: number) => void;
}

const QUICK_MINUTES = [15, 30, 45, 60] as const;

export function LogWorkoutModal({
  visible,
  activity,
  weightKg,
  units,
  defaultDurationMinutes = 30,
  isSubmitting = false,
  onClose,
  onConfirm,
}: LogWorkoutModalProps) {
  const [durationText, setDurationText] = useState(String(defaultDurationMinutes));
  const [errorText, setErrorText] = useState<string | null>(null);

  const parsedDuration = Number(durationText);
  const validDuration =
    Number.isFinite(parsedDuration) && parsedDuration >= 1 && parsedDuration <= 1440;

  const estimatedKcal = useMemo(() => {
    if (!activity || !validDuration) {
      return 0;
    }
    return calculateWorkoutBurnKcal({
      met: activity.met,
      weightKg,
      durationMinutes: parsedDuration,
    });
  }, [activity, parsedDuration, validDuration, weightKg]);

  if (!activity) {
    return null;
  }

  const weightDisplay =
    units === 'imperial'
      ? `${kgToLb(weightKg).toFixed(1)} lb (${weightKg.toFixed(1)} kg)`
      : `${weightKg.toFixed(1)} kg`;

  const hoursText = validDuration ? (parsedDuration / 60).toFixed(2) : '0.00';

  const handleConfirm = (): void => {
    const minutes = Math.round(parsedDuration);
    if (!Number.isFinite(parsedDuration) || minutes < 1 || minutes > 1440) {
      setErrorText('Enter a duration between 1 and 1440 minutes.');
      return;
    }
    const burned = calculateWorkoutBurnKcal({
      met: activity.met,
      weightKg,
      durationMinutes: minutes,
    });
    onConfirm(minutes, burned);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.headerRow}>
            <View style={styles.titleBlock}>
              <Text style={styles.categoryBadge}>{activity.category}</Text>
              <Text style={styles.title}>{activity.name}</Text>
            </View>
            <View style={styles.metBadge}>
              <Text style={styles.metLabel}>MET</Text>
              <Text style={styles.metValue}>{activity.met.toFixed(1)}</Text>
            </View>
          </View>

          <Text style={styles.weightInfo}>Using weight: {weightDisplay}</Text>

          <Text style={styles.fieldLabel}>Duration (minutes)</Text>
          <TextInput
            value={durationText}
            onChangeText={(value) => {
              setDurationText(value);
              setErrorText(null);
            }}
            keyboardType="number-pad"
            style={styles.input}
            placeholder="30"
            placeholderTextColor="#64748B"
            accessibilityLabel="Duration in minutes"
          />

          <View style={styles.quickRow}>
            {QUICK_MINUTES.map((mins) => {
              const active = Number(durationText) === mins;
              return (
                <Pressable
                  key={mins}
                  onPress={() => {
                    setDurationText(String(mins));
                    setErrorText(null);
                  }}
                  style={[styles.quickChip, active && styles.quickChipActive]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.quickChipText, active && styles.quickChipTextActive]}>
                    {mins} min
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.burnCard}>
            <Text style={styles.burnTitle}>Estimated Calories Burned</Text>
            <Text style={styles.burnValue} accessibilityLabel="Estimated calories burned">
              {estimatedKcal} kcal
            </Text>
            <Text style={styles.formulaText}>
              MET ({activity.met.toFixed(1)}) × {weightKg.toFixed(1)} kg × {hoursText} hr
            </Text>
          </View>

          {errorText && <Text style={styles.errorText}>{errorText}</Text>}

          <View style={styles.actions}>
            <Pressable
              onPress={onClose}
              style={styles.cancelButton}
              accessibilityRole="button"
              accessibilityLabel="Cancel Workout Log"
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleConfirm}
              disabled={isSubmitting}
              style={styles.confirmButton}
              accessibilityRole="button"
              accessibilityLabel="Confirm Log Workout"
            >
              <Text style={styles.confirmText}>{isSubmitting ? 'Saving...' : 'Log Workout'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#0F172A',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    gap: 12,
    borderTopWidth: 1,
    borderColor: '#1E293B',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  titleBlock: { flex: 1, gap: 4 },
  categoryBadge: {
    alignSelf: 'flex-start',
    color: '#38BDF8',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  title: { color: '#F8FAFC', fontSize: 18, fontWeight: '700' },
  metBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    borderWidth: 1,
    borderColor: '#10B981',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'center',
  },
  metLabel: { color: '#94A3B8', fontSize: 10, fontWeight: '700' },
  metValue: { color: '#10B981', fontSize: 15, fontWeight: '800' },
  weightInfo: { color: '#94A3B8', fontSize: 13 },
  fieldLabel: { color: '#CBD5E1', fontSize: 13, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    backgroundColor: '#1E293B',
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '600',
  },
  quickRow: { flexDirection: 'row', gap: 8 },
  quickChip: {
    flex: 1,
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
  },
  quickChipActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.18)',
    borderColor: '#10B981',
  },
  quickChipText: { color: '#CBD5E1', fontSize: 13, fontWeight: '600' },
  quickChipTextActive: { color: '#10B981' },
  burnCard: {
    backgroundColor: '#1E293B',
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  burnTitle: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  burnValue: { color: '#10B981', fontSize: 24, fontWeight: '800' },
  formulaText: { color: '#94A3B8', fontSize: 12 },
  errorText: { color: '#FCA5A5', fontSize: 13 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  cancelButton: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#1E293B',
  },
  cancelText: { color: '#E2E8F0', fontWeight: '700', fontSize: 14 },
  confirmButton: {
    flex: 2,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#10B981',
  },
  confirmText: { color: '#052E16', fontWeight: '800', fontSize: 14 },
});
