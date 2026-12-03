import {
  AppError,
  formatIsoDateLocal,
  predictGoalWeightDate,
  type CoachResponse,
  type ProgressGranularity,
} from '@fitnesstrek/shared';
import { useQueryClient } from '@tanstack/react-query';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BmiCard } from '@/components/progress/BmiCard';
import { CoachCard } from '@/components/progress/CoachCard';
import { GoalEditorCard } from '@/components/progress/GoalEditorCard';
import { GoalWeightForecastCard } from '@/components/progress/GoalWeightForecastCard';
import {
  CalorieMacrosChart,
  MetricBarChart,
  WaterIntakeChart,
  WeightTrendChart,
} from '@/components/progress/ProgressCharts';
import { StreakCard } from '@/components/progress/StreakCard';
import { ThemedView } from '@/components/themed-view';
import { ErrorStateCard } from '@/components/tracker/Skeletons';
import { WorkoutListSkeleton } from '@/components/workout/WorkoutSkeletons';
import {
  progressKeys,
  useProgressOverviewQuery,
  useProgressSeriesQuery,
} from '@/hooks/useProgress';
import { trackerKeys } from '@/hooks/useTracker';
import { fetchAiCoachAdvice, summarizeSeriesForCoach } from '@/lib/coachService';
import { upsertProfile } from '@/lib/profileService';
import { useAuth } from '@/providers/AuthProvider';

const GRANULARITY_TABS: readonly { id: ProgressGranularity; label: string }[] = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
];

export default function ProgressTabScreen() {
  const queryClient = useQueryClient();
  const { user, profile, setProfile } = useAuth();
  const todayIso = useMemo(() => formatIsoDateLocal(), []);
  const [granularity, setGranularity] = useState<ProgressGranularity>('daily');
  const [savingGoal, setSavingGoal] = useState(false);

  const seriesQuery = useProgressSeriesQuery(user?.id, granularity, todayIso);
  const overviewQuery = useProgressOverviewQuery(user?.id, profile, todayIso);

  const isLoading = seriesQuery.isPending || overviewQuery.isPending;
  const error = seriesQuery.error ?? overviewQuery.error;

  const [coachData, setCoachData] = useState<CoachResponse | null>(null);
  const [coachLoading, setCoachLoading] = useState(false);

  const weightPrediction = useMemo(() => {
    if (!profile) {
      return null;
    }
    return predictGoalWeightDate({
      currentWeightKg: overviewQuery.data?.latestWeightKg ?? profile.start_weight_kg,
      goalWeightKg: profile.goal_weight_kg,
      dailyKcalGoal: profile.daily_kcal_goal,
      series: seriesQuery.data ?? [],
      referenceDateIso: todayIso,
    });
  }, [overviewQuery.data?.latestWeightKg, profile, seriesQuery.data, todayIso]);

  const loadCoach = useCallback(
    async (forceRefresh = false) => {
      if (!profile) return;
      setCoachLoading(true);
      try {
        const summary = summarizeSeriesForCoach({
          dailyKcalGoal: profile.daily_kcal_goal,
          series: seriesQuery.data ?? [],
        });
        const response = await fetchAiCoachAdvice({
          dateIso: todayIso,
          forceRefresh,
          summary,
        });
        setCoachData(response);
      } finally {
        setCoachLoading(false);
      }
    },
    [profile, seriesQuery.data, todayIso],
  );

  useEffect(() => {
    if (!profile || !seriesQuery.data || coachData) {
      return;
    }
    let active = true;
    const summary = summarizeSeriesForCoach({
      dailyKcalGoal: profile.daily_kcal_goal,
      series: seriesQuery.data,
    });
    void fetchAiCoachAdvice({ dateIso: todayIso, summary }).then((response) => {
      if (active) {
        setCoachData(response);
      }
    });
    return () => {
      active = false;
    };
  }, [coachData, profile, seriesQuery.data, todayIso]);

  const handleSaveGoal = async (nextGoal: {
    goal_weight_kg: number;
    target_date: string;
    activity_level: NonNullable<typeof profile>['activity_level'];
    daily_kcal_goal: number;
  }): Promise<void> => {
    if (!user || !profile) {
      return;
    }
    setSavingGoal(true);
    try {
      const updated = await upsertProfile({
        id: user.id,
        gender: profile.gender,
        height_cm: profile.height_cm,
        birth_year: profile.birth_year,
        start_weight_kg: profile.start_weight_kg,
        goal_weight_kg: nextGoal.goal_weight_kg,
        target_date: nextGoal.target_date,
        activity_level: nextGoal.activity_level,
        units: profile.units,
        daily_kcal_goal: nextGoal.daily_kcal_goal,
      });
      setProfile(updated);
      void queryClient.invalidateQueries({ queryKey: progressKeys.all });
      void queryClient.invalidateQueries({ queryKey: trackerKeys.all });
    } finally {
      setSavingGoal(false);
    }
  };

  if (!profile) {
    return (
      <ThemedView style={styles.screen}>
        <ScrollView contentContainerStyle={styles.content}>
          <WorkoutListSkeleton />
        </ScrollView>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={seriesQuery.isRefetching || overviewQuery.isRefetching}
            onRefresh={() => {
              void seriesQuery.refetch();
              void overviewQuery.refetch();
            }}
          />
        }
      >
        <View style={styles.segmentRow}>
          {GRANULARITY_TABS.map((tab) => {
            const active = granularity === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setGranularity(tab.id)}
                style={[styles.segmentButton, active && styles.segmentButtonActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {isLoading ? (
          <WorkoutListSkeleton />
        ) : error ? (
          <ErrorStateCard
            title="Could not load progress analytics"
            message={
              error instanceof AppError ? error.userMessage : 'Check your connection and try again.'
            }
            onRetry={() => {
              void seriesQuery.refetch();
              void overviewQuery.refetch();
            }}
          />
        ) : (
          <>
            {overviewQuery.data && (
              <>
                <BmiCard
                  bmi={overviewQuery.data.bmi}
                  category={overviewQuery.data.bmiCategory}
                  weightKg={overviewQuery.data.latestWeightKg}
                  heightCm={profile.height_cm}
                  units={profile.units}
                />

                <StreakCard
                  currentStreakDays={overviewQuery.data.currentStreakDays}
                  longestStreakDays={overviewQuery.data.longestStreakDays}
                  totalLoggedDays={overviewQuery.data.totalLoggedDays}
                />

                <GoalEditorCard
                  profile={profile}
                  currentWeightKg={overviewQuery.data.latestWeightKg}
                  isSaving={savingGoal}
                  onSaveGoal={handleSaveGoal}
                />

                {weightPrediction && <GoalWeightForecastCard prediction={weightPrediction} />}

                <CoachCard
                  coach={coachData}
                  loading={coachLoading}
                  onRefresh={() => void loadCoach(true)}
                />
              </>
            )}

            {seriesQuery.data && (
              <>
                <WeightTrendChart series={seriesQuery.data} units={profile.units} />

                <CalorieMacrosChart series={seriesQuery.data} />

                <MetricBarChart
                  title="Calories Burned"
                  emptyLabel="No workouts logged in this period."
                  series={seriesQuery.data}
                  color="#F97316"
                  unitSuffix="kcal"
                  readoutLabel="Total calories burned"
                  getValue={(pt) => pt.burnedKcal}
                />

                <MetricBarChart
                  title="Steps"
                  emptyLabel="No steps logged in this period."
                  series={seriesQuery.data}
                  color="#A855F7"
                  unitSuffix="steps"
                  readoutLabel="Total steps"
                  getValue={(pt) => pt.steps}
                />

                <WaterIntakeChart series={seriesQuery.data} units={profile.units} />
              </>
            )}
          </>
        )}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 36 },
  segmentRow: {
    flexDirection: 'row',
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  segmentButton: {
    flex: 1,
    borderRadius: 9,
    paddingVertical: 9,
    alignItems: 'center',
  },
  segmentButtonActive: { backgroundColor: '#1E293B' },
  segmentText: { color: '#94A3B8', fontSize: 13, fontWeight: '700' },
  segmentTextActive: { color: '#10B981' },
});
