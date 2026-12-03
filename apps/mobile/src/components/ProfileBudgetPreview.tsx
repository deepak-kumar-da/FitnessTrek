import { calculateDailyCalorieGoal, type ActivityLevel, type Gender } from '@fitnesstrek/shared';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';

export interface ProfileBudgetPreviewProps {
  gender: Gender;
  weightKg: number;
  goalWeightKg: number;
  heightCm: number;
  birthYear: number;
  targetDate: string;
  activityLevel: ActivityLevel;
}

export function ProfileBudgetPreview(props: ProfileBudgetPreviewProps) {
  let summary: ReturnType<typeof calculateDailyCalorieGoal> | null = null;
  let calcError: string | null = null;

  try {
    summary = calculateDailyCalorieGoal({
      gender: props.gender,
      weightKg: props.weightKg,
      goalWeightKg: props.goalWeightKg,
      heightCm: props.heightCm,
      birthYear: props.birthYear,
      targetDate: props.targetDate,
      activityLevel: props.activityLevel,
    });
  } catch (error) {
    calcError = error instanceof Error ? error.message : 'Enter valid numbers to preview budget.';
  }

  if (!summary) {
    return (
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="small">
          {calcError ?? 'Complete fields to preview your daily goal.'}
        </ThemedText>
      </ThemedView>
    );
  }

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="subtitle">Daily Calorie &amp; Macro Plan</ThemedText>

      <View style={styles.goalRow}>
        <ThemedText type="title" style={styles.goalNumber}>
          {summary.dailyKcalGoal}
        </ThemedText>
        <ThemedText type="small" style={styles.goalUnit}>
          kcal / day
        </ThemedText>
      </View>

      <View style={styles.metricsRow}>
        <View style={styles.metricItem}>
          <ThemedText type="small" style={styles.metricLabel}>
            BMR
          </ThemedText>
          <ThemedText type="smallBold">{summary.bmr} kcal</ThemedText>
        </View>
        <View style={styles.metricItem}>
          <ThemedText type="small" style={styles.metricLabel}>
            TDEE
          </ThemedText>
          <ThemedText type="smallBold">{summary.tdee} kcal</ThemedText>
        </View>
        <View style={styles.metricItem}>
          <ThemedText type="small" style={styles.metricLabel}>
            Timeline
          </ThemedText>
          <ThemedText type="smallBold">{summary.daysRemaining} d</ThemedText>
        </View>
      </View>

      <View style={styles.metricsRow}>
        <View style={styles.metricItem}>
          <ThemedText type="small" style={styles.metricLabel}>
            Carbs
          </ThemedText>
          <ThemedText type="smallBold">{summary.macros.carbsG} g</ThemedText>
        </View>
        <View style={styles.metricItem}>
          <ThemedText type="small" style={styles.metricLabel}>
            Protein
          </ThemedText>
          <ThemedText type="smallBold">{summary.macros.proteinG} g</ThemedText>
        </View>
        <View style={styles.metricItem}>
          <ThemedText type="small" style={styles.metricLabel}>
            Fat
          </ThemedText>
          <ThemedText type="smallBold">{summary.macros.fatG} g</ThemedText>
        </View>
      </View>

      {summary.clampedToMinimum && (
        <View style={styles.warningBox} accessibilityRole="alert">
          <ThemedText type="small" style={styles.warningText}>
            Target clamped to the 1200 kcal/day safety minimum. Consider extending your target date.
          </ThemedText>
        </View>
      )}

      {summary.belowBmrWarning && (
        <View style={styles.warningBox} accessibilityRole="alert">
          <ThemedText type="small" style={styles.warningText}>
            Warning: Your daily goal ({summary.dailyKcalGoal} kcal) is below your estimated BMR (
            {summary.bmr} kcal). A slower pace is recommended.
          </ThemedText>
        </View>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    padding: 16,
    gap: 12,
  },
  goalRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  goalNumber: {
    color: '#10B981',
  },
  goalUnit: {
    opacity: 0.8,
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  metricItem: {
    flex: 1,
    gap: 2,
  },
  metricLabel: {
    opacity: 0.7,
  },
  warningBox: {
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    borderColor: '#F59E0B',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  warningText: {
    color: '#F59E0B',
  },
});
