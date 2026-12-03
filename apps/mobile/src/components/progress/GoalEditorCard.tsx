import {
  ACTIVITY_LABELS,
  AppError,
  calculateDailyCalorieGoal,
  kgToLb,
  lbToKg,
  validateProfileForm,
  type ActivityLevel,
  type Profile,
} from '@fitnesstrek/shared';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';

export interface GoalEditorCardProps {
  profile: Profile;
  currentWeightKg: number;
  isSaving: boolean;
  onSaveGoal: (nextProfileInput: {
    goal_weight_kg: number;
    target_date: string;
    activity_level: ActivityLevel;
    daily_kcal_goal: number;
  }) => Promise<void>;
}

const ACTIVITY_KEYS: readonly ActivityLevel[] = [
  'sedentary',
  'light',
  'moderate',
  'active',
  'very_active',
];

export function GoalEditorCard({
  profile,
  currentWeightKg,
  isSaving,
  onSaveGoal,
}: GoalEditorCardProps) {
  const isImperial = profile.units === 'imperial';
  const unitLabel = isImperial ? 'lb' : 'kg';

  const formatGoalWeight = (kg: number): string =>
    isImperial ? kgToLb(kg).toFixed(1) : kg.toFixed(1);

  const [expanded, setExpanded] = useState(false);
  const [goalWeightText, setGoalWeightText] = useState(() =>
    formatGoalWeight(profile.goal_weight_kg),
  );
  const [targetDate, setTargetDate] = useState(profile.target_date);
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(profile.activity_level);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [successText, setSuccessText] = useState<string | null>(null);

  const goalWeightKg = useMemo(() => {
    const raw = Number(goalWeightText);
    return isImperial ? lbToKg(raw) : raw;
  }, [goalWeightText, isImperial]);

  const previewKcal = useMemo(() => {
    try {
      const res = calculateDailyCalorieGoal({
        gender: profile.gender,
        weightKg: currentWeightKg,
        goalWeightKg,
        heightCm: profile.height_cm,
        birthYear: profile.birth_year,
        targetDate: targetDate.trim(),
        activityLevel,
      });
      return res.dailyKcalGoal;
    } catch {
      return null;
    }
  }, [activityLevel, currentWeightKg, goalWeightKg, profile, targetDate]);

  const handleOpen = (): void => {
    setGoalWeightText(formatGoalWeight(profile.goal_weight_kg));
    setTargetDate(profile.target_date);
    setActivityLevel(profile.activity_level);
    setErrorText(null);
    setSuccessText(null);
    setExpanded(true);
  };

  const handleSave = async (): Promise<void> => {
    const validation = validateProfileForm({
      gender: profile.gender,
      heightCm: profile.height_cm,
      birthYear: profile.birth_year,
      currentWeightKg,
      goalWeightKg,
      targetDate: targetDate.trim(),
      activityLevel,
      units: profile.units,
    });

    if (!validation.valid) {
      const firstErr = Object.values(validation.errors)[0];
      setErrorText(firstErr ?? 'Enter valid goal details.');
      return;
    }

    try {
      setErrorText(null);
      const goal = calculateDailyCalorieGoal({
        gender: profile.gender,
        weightKg: currentWeightKg,
        goalWeightKg,
        heightCm: profile.height_cm,
        birthYear: profile.birth_year,
        targetDate: targetDate.trim(),
        activityLevel,
      });

      await onSaveGoal({
        goal_weight_kg: Number(goalWeightKg.toFixed(2)),
        target_date: targetDate.trim(),
        activity_level: activityLevel,
        daily_kcal_goal: goal.dailyKcalGoal,
      });

      setExpanded(false);
      setSuccessText(`Goal updated: ${goal.dailyKcalGoal} kcal/day`);
    } catch (error) {
      setErrorText(
        error instanceof AppError ? error.userMessage : 'Could not update calorie goal.',
      );
    }
  };

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.summaryCol}>
          <ThemedText type="subtitle">Goal &amp; Target</ThemedText>
          <Text style={styles.summaryText} accessibilityLabel="Goal summary text">
            Target: {formatGoalWeight(profile.goal_weight_kg)} {unitLabel} by {profile.target_date}{' '}
            • {profile.daily_kcal_goal} kcal/day
          </Text>
        </View>
        {!expanded && (
          <Pressable
            onPress={handleOpen}
            style={styles.editButton}
            accessibilityRole="button"
            accessibilityLabel="Edit Goal"
          >
            <Text style={styles.editButtonText}>Edit Goal</Text>
          </Pressable>
        )}
      </View>

      {successText && <Text style={styles.successText}>{successText}</Text>}

      {expanded && (
        <View style={styles.editorBox}>
          <Text style={styles.label}>Goal Weight ({unitLabel})</Text>
          <TextInput
            value={goalWeightText}
            onChangeText={(text) => {
              setGoalWeightText(text);
              setErrorText(null);
            }}
            keyboardType="decimal-pad"
            style={styles.input}
            accessibilityLabel="Edit goal weight"
          />

          <Text style={styles.label}>Target Date (YYYY-MM-DD)</Text>
          <TextInput
            value={targetDate}
            onChangeText={(text) => {
              setTargetDate(text);
              setErrorText(null);
            }}
            style={styles.input}
            accessibilityLabel="Edit target date"
          />

          <Text style={styles.label}>Activity Level</Text>
          <View style={styles.activityStack}>
            {ACTIVITY_KEYS.map((lvl) => {
              const selected = activityLevel === lvl;
              return (
                <Pressable
                  key={lvl}
                  onPress={() => setActivityLevel(lvl)}
                  style={[styles.activityChip, selected && styles.activityChipActive]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.activityText, selected && styles.activityTextActive]}>
                    {ACTIVITY_LABELS[lvl]}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {previewKcal !== null && (
            <Text style={styles.previewText}>New daily budget: {previewKcal} kcal/day</Text>
          )}

          {errorText && <Text style={styles.errorText}>{errorText}</Text>}

          <View style={styles.actions}>
            <Pressable
              onPress={() => setExpanded(false)}
              style={styles.cancelButton}
              accessibilityRole="button"
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={() => void handleSave()}
              disabled={isSaving}
              style={styles.saveButton}
              accessibilityRole="button"
              accessibilityLabel="Save Goal Changes"
            >
              <Text style={styles.saveText}>{isSaving ? 'Saving...' : 'Save Goal'}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, padding: 16, gap: 10 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  summaryCol: { flex: 1, gap: 2 },
  summaryText: { color: '#CBD5E1', fontSize: 12 },
  editButton: {
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    borderWidth: 1,
    borderColor: '#10B981',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  editButtonText: { color: '#10B981', fontSize: 12, fontWeight: '700' },
  successText: { color: '#10B981', fontSize: 12, fontWeight: '700' },
  editorBox: { backgroundColor: '#0F172A', borderRadius: 12, padding: 12, gap: 8 },
  label: { color: '#CBD5E1', fontSize: 12, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: '#F8FAFC',
    fontSize: 14,
  },
  activityStack: { gap: 6 },
  activityChip: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#1E293B',
  },
  activityChipActive: {
    borderColor: '#10B981',
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
  },
  activityText: { color: '#CBD5E1', fontSize: 12 },
  activityTextActive: { color: '#10B981', fontWeight: '700' },
  previewText: { color: '#38BDF8', fontSize: 13, fontWeight: '700' },
  errorText: { color: '#FCA5A5', fontSize: 12 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  cancelButton: {
    flex: 1,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#1E293B',
  },
  cancelText: { color: '#E2E8F0', fontSize: 13, fontWeight: '700' },
  saveButton: {
    flex: 1,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#10B981',
  },
  saveText: { color: '#052E16', fontSize: 13, fontWeight: '800' },
});
