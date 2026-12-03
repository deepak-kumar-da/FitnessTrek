import {
  AppError,
  MEAL_TYPES,
  formatIsoDateLocal,
  summarizeDailyTracker,
  type FoodLog,
  type MealType,
} from '@fitnesstrek/shared';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ThemedView } from '@/components/themed-view';
import { CalorieBudgetCard } from '@/components/tracker/CalorieBudgetCard';
import { EditFoodLogModal } from '@/components/tracker/EditFoodLogModal';
import { MealSectionCard } from '@/components/tracker/MealSectionCard';
import { ErrorStateCard, TrackerSkeleton } from '@/components/tracker/Skeletons';
import { WaterCard } from '@/components/tracker/WaterCard';
import { WeekDateStrip } from '@/components/tracker/WeekDateStrip';
import { WeightCard } from '@/components/tracker/WeightCard';
import {
  useAddWaterMutation,
  useDailyTrackerQuery,
  useDeleteFoodLogMutation,
  useDeleteWaterMutation,
  useUpdateFoodLogMutation,
  useUpdateWeightMutation,
} from '@/hooks/useTracker';
import { useAuth } from '@/providers/AuthProvider';

export default function TrackerTabScreen() {
  const router = useRouter();
  const { user, profile, setProfile } = useAuth();
  const todayIso = useMemo(() => formatIsoDateLocal(), []);
  const [selectedDateIso, setSelectedDateIso] = useState(todayIso);
  const [editingLog, setEditingLog] = useState<FoodLog | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);

  const userId = user?.id ?? '';
  const trackerQuery = useDailyTrackerQuery(user?.id, selectedDateIso);

  const updateFoodMutation = useUpdateFoodLogMutation(userId, selectedDateIso);
  const deleteFoodMutation = useDeleteFoodLogMutation(userId, selectedDateIso);
  const addWaterMutation = useAddWaterMutation(userId, selectedDateIso);
  const deleteWaterMutation = useDeleteWaterMutation(userId, selectedDateIso);
  const updateWeightMutation = useUpdateWeightMutation(
    userId,
    selectedDateIso,
    profile,
    setProfile,
  );

  const dailyKcalGoal = profile?.daily_kcal_goal ?? 2000;
  const foodLogs = useMemo(() => trackerQuery.data?.foodLogs ?? [], [trackerQuery.data]);
  const waterLogs = useMemo(() => trackerQuery.data?.waterLogs ?? [], [trackerQuery.data]);
  const burnedKcal = trackerQuery.data?.burnedKcal ?? 0;

  const summary = useMemo(
    () =>
      summarizeDailyTracker({
        dailyKcalGoal,
        foodLogs,
        burnedKcal,
        waterLogs,
      }),
    [burnedKcal, dailyKcalGoal, foodLogs, waterLogs],
  );

  const logsByMeal = useMemo(() => {
    const grouped: Record<MealType, FoodLog[]> = {
      breakfast: [],
      lunch: [],
      dinner: [],
      snacks: [],
    };
    for (const log of foodLogs) {
      grouped[log.meal_type].push(log);
    }
    return grouped;
  }, [foodLogs]);

  const handleMutationError = (error: unknown, fallback: string): void => {
    setMutationError(error instanceof AppError ? error.userMessage : fallback);
  };

  const handleOpenAddFood = (mealType: MealType): void => {
    router.push({
      pathname: '/food-search',
      params: { meal: mealType, date: selectedDateIso },
    });
  };

  if (!profile) {
    return (
      <ThemedView style={styles.screen}>
        <ScrollView contentContainerStyle={styles.content}>
          <TrackerSkeleton />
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
            refreshing={trackerQuery.isRefetching}
            onRefresh={() => void trackerQuery.refetch()}
          />
        }
      >
        <WeekDateStrip
          selectedDateIso={selectedDateIso}
          todayIso={todayIso}
          onSelectDate={(next) => {
            setMutationError(null);
            setSelectedDateIso(next);
          }}
        />

        {mutationError && (
          <View style={styles.bannerError} accessibilityRole="alert">
            <Text style={styles.bannerErrorText}>{mutationError}</Text>
          </View>
        )}

        {trackerQuery.isPending ? (
          <TrackerSkeleton />
        ) : trackerQuery.isError ? (
          <ErrorStateCard
            title="Could not load daily logs"
            message={
              trackerQuery.error instanceof AppError
                ? trackerQuery.error.userMessage
                : 'Check your connection and try again.'
            }
            onRetry={() => void trackerQuery.refetch()}
          />
        ) : (
          <>
            <CalorieBudgetCard summary={summary} />

            {MEAL_TYPES.map((mealType) => (
              <MealSectionCard
                key={mealType}
                mealType={mealType}
                logs={logsByMeal[mealType]}
                eatenKcal={summary.mealCalories[mealType]}
                suggestedKcal={summary.mealBudgets[mealType]}
                onAddFood={handleOpenAddFood}
                onEditLog={setEditingLog}
                onDeleteLog={(id) => {
                  setMutationError(null);
                  deleteFoodMutation.mutate(id, {
                    onError: (err) => handleMutationError(err, 'Could not delete food log.'),
                  });
                }}
              />
            ))}

            <WaterCard
              waterLogs={waterLogs}
              totalMl={summary.waterMl}
              units={profile.units}
              onAddWater={(amountMl) => {
                setMutationError(null);
                addWaterMutation.mutate(amountMl, {
                  onError: (err) => handleMutationError(err, 'Could not log water.'),
                });
              }}
              onRemoveWater={(id) => {
                setMutationError(null);
                deleteWaterMutation.mutate(id, {
                  onError: (err) => handleMutationError(err, 'Could not undo water.'),
                });
              }}
            />

            <WeightCard
              profile={profile}
              latestWeightLog={trackerQuery.data?.latestWeightLog ?? null}
              isUpdating={updateWeightMutation.isPending}
              onUpdateWeight={(weightKg) => {
                setMutationError(null);
                updateWeightMutation.mutate(weightKg, {
                  onError: (err) => handleMutationError(err, 'Could not update weight and goal.'),
                });
              }}
            />
          </>
        )}
      </ScrollView>

      <EditFoodLogModal
        key={editingLog?.id ?? 'none'}
        log={editingLog}
        visible={Boolean(editingLog)}
        onClose={() => setEditingLog(null)}
        onSave={(patch) => {
          setMutationError(null);
          updateFoodMutation.mutate(patch, {
            onError: (err) => handleMutationError(err, 'Could not update food log.'),
          });
        }}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 36 },
  bannerError: {
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderWidth: 1,
    borderColor: '#EF4444',
    borderRadius: 10,
    padding: 10,
  },
  bannerErrorText: {
    color: '#FCA5A5',
    fontSize: 13,
  },
});
