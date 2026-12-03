import {
  AppError,
  WORKOUT_CATEGORIES,
  calculateWorkoutBurnKcal,
  formatIsoDateLocal,
  summarizeDailyWorkouts,
  type WorkoutLog,
} from '@fitnesstrek/shared';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { ErrorStateCard } from '@/components/tracker/Skeletons';
import { WeekDateStrip } from '@/components/tracker/WeekDateStrip';
import { CustomWorkoutModal } from '@/components/workout/CustomWorkoutModal';
import {
  LogWorkoutModal,
  type SelectableWorkoutActivity,
} from '@/components/workout/LogWorkoutModal';
import { StepsCard } from '@/components/workout/StepsCard';
import { WorkoutListSkeleton } from '@/components/workout/WorkoutSkeletons';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import {
  useCreateCustomWorkoutMutation,
  useDeleteCustomWorkoutMutation,
  useDeleteWorkoutLogMutation,
  useLogWorkoutMutation,
  useSaveDailyStepsMutation,
  useWorkoutCatalogQuery,
  useWorkoutDashboardQuery,
} from '@/hooks/useWorkouts';
import { useAuth } from '@/providers/AuthProvider';

type WorkoutListTab = 'popular' | 'history' | 'custom';

export default function WorkoutTabScreen() {
  const { user, profile } = useAuth();
  const todayIso = useMemo(() => formatIsoDateLocal(), []);
  const [selectedDateIso, setSelectedDateIso] = useState(todayIso);
  const [activeTab, setActiveTab] = useState<WorkoutListTab>('popular');
  const [searchText, setSearchText] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedActivity, setSelectedActivity] = useState<SelectableWorkoutActivity | null>(null);
  const [defaultDuration, setDefaultDuration] = useState<number>(30);
  const [customModalVisible, setCustomModalVisible] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);

  const debouncedQuery = useDebouncedValue(searchText, 250);
  const userId = user?.id ?? '';

  const dashboardQuery = useWorkoutDashboardQuery(user?.id, selectedDateIso);
  const catalogQuery = useWorkoutCatalogQuery(debouncedQuery, selectedCategory);

  const logWorkoutMutation = useLogWorkoutMutation(userId, selectedDateIso);
  const deleteLogMutation = useDeleteWorkoutLogMutation(userId, selectedDateIso);
  const saveStepsMutation = useSaveDailyStepsMutation(userId, selectedDateIso);
  const createCustomMutation = useCreateCustomWorkoutMutation(userId, selectedDateIso);
  const deleteCustomMutation = useDeleteCustomWorkoutMutation(userId, selectedDateIso);

  const currentWeightKg = dashboardQuery.data?.latestWeightKg ?? profile?.start_weight_kg ?? 70;
  const dayLogs = useMemo(() => dashboardQuery.data?.dayLogs ?? [], [dashboardQuery.data]);
  const summary = useMemo(() => summarizeDailyWorkouts(dayLogs), [dayLogs]);

  const filteredHistory = useMemo(() => {
    const items = dashboardQuery.data?.historyLogs ?? [];
    const q = debouncedQuery.trim().toLowerCase();
    if (!q) {
      return items;
    }
    return items.filter(
      (item) => item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q),
    );
  }, [dashboardQuery.data, debouncedQuery]);

  const filteredCustomWorkouts = useMemo(() => {
    const items = dashboardQuery.data?.customWorkouts ?? [];
    const q = debouncedQuery.trim().toLowerCase();
    if (!q) {
      return items;
    }
    return items.filter(
      (item) => item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q),
    );
  }, [dashboardQuery.data, debouncedQuery]);

  const handleMutationError = (error: unknown, fallback: string): void => {
    setMutationError(error instanceof AppError ? error.userMessage : fallback);
  };

  const handleOpenActivity = (activity: SelectableWorkoutActivity, durationMinutes = 30): void => {
    setMutationError(null);
    setDefaultDuration(durationMinutes);
    setSelectedActivity(activity);
  };

  const handleConfirmLog = (durationMinutes: number, burnedKcal: number): void => {
    if (!selectedActivity) {
      return;
    }
    setMutationError(null);
    const target = selectedActivity;
    setSelectedActivity(null);

    logWorkoutMutation.mutate(
      {
        workout_catalog_id: target.workoutCatalogId,
        name: target.name,
        category: target.category,
        met: target.met,
        duration_minutes: durationMinutes,
        burned_kcal: burnedKcal,
      },
      {
        onError: (err) => handleMutationError(err, 'Could not log workout.'),
      },
    );
  };

  const renderHistoryRow = (log: WorkoutLog) => {
    const isStepsOnly = log.category === 'Steps' && log.duration_minutes === 0;
    return (
      <ThemedView key={log.id} type="backgroundElement" style={styles.listCard}>
        <View style={styles.cardMain}>
          <Text style={styles.cardTitle}>{log.name}</Text>
          <Text style={styles.cardSubtitle}>
            {log.logged_at} • {log.category}
            {isStepsOnly && log.steps !== null
              ? ` • ${log.steps.toLocaleString()} steps`
              : ` • ${log.duration_minutes} min • MET ${log.met.toFixed(1)}`}
          </Text>
        </View>
        <View style={styles.historyRight}>
          <Text style={styles.kcalBadge}>{log.burned_kcal} kcal</Text>
          <View style={styles.historyActions}>
            {!isStepsOnly && (
              <Pressable
                onPress={() =>
                  handleOpenActivity(
                    {
                      workoutCatalogId: log.workout_catalog_id,
                      name: log.name,
                      category: log.category,
                      met: log.met,
                    },
                    Math.max(1, log.duration_minutes),
                  )
                }
                style={styles.againButton}
                accessibilityRole="button"
              >
                <Text style={styles.againText}>Again</Text>
              </Pressable>
            )}
            <Pressable
              onPress={() => {
                setMutationError(null);
                deleteLogMutation.mutate(log, {
                  onError: (err) => handleMutationError(err, 'Could not delete workout log.'),
                });
              }}
              style={styles.deleteButton}
              accessibilityRole="button"
              accessibilityLabel={`Delete ${log.name}`}
            >
              <Text style={styles.deleteText}>Delete</Text>
            </Pressable>
          </View>
        </View>
      </ThemedView>
    );
  };

  return (
    <ThemedView style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={dashboardQuery.isRefetching || catalogQuery.isRefetching}
            onRefresh={() => {
              void dashboardQuery.refetch();
              void catalogQuery.refetch();
            }}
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

        <ThemedView type="backgroundElement" style={styles.summaryCard}>
          <View style={styles.summaryStat}>
            <Text style={styles.summaryValue} accessibilityLabel="Daily burned calories">
              {Math.round(summary.totalBurnedKcal)} kcal
            </Text>
            <Text style={styles.summaryLabel}>Burned</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryStat}>
            <Text style={styles.summaryValue}>{summary.totalDurationMinutes} min</Text>
            <Text style={styles.summaryLabel}>Active Time</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryStat}>
            <Text style={styles.summaryValue}>{summary.workoutCount}</Text>
            <Text style={styles.summaryLabel}>Workouts</Text>
          </View>
        </ThemedView>

        <StepsCard
          dateIso={selectedDateIso}
          totalSteps={summary.totalSteps}
          weightKg={currentWeightKg}
          isSaving={saveStepsMutation.isPending}
          onSaveSteps={(payload) => {
            setMutationError(null);
            saveStepsMutation.mutate(payload, {
              onError: (err) => handleMutationError(err, 'Could not save steps.'),
            });
          }}
        />

        <View style={styles.searchBox}>
          <TextInput
            value={searchText}
            onChangeText={setSearchText}
            placeholder="Search 100+ workouts (e.g. running, yoga, cycling)"
            placeholderTextColor="#64748B"
            style={styles.searchInput}
            accessibilityLabel="Search workouts"
          />
          {searchText.length > 0 && (
            <Pressable
              onPress={() => setSearchText('')}
              style={styles.clearButton}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
            >
              <Text style={styles.clearText}>Clear</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.segmentRow}>
          {(
            [
              { key: 'popular', label: 'Popular' },
              { key: 'history', label: 'History' },
              { key: 'custom', label: 'My Workouts' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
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

        {activeTab === 'popular' && (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.categoryStrip}
            >
              {WORKOUT_CATEGORIES.map((category) => {
                const active = selectedCategory === category;
                return (
                  <Pressable
                    key={category}
                    onPress={() => setSelectedCategory(category)}
                    style={[styles.categoryChip, active && styles.categoryChipActive]}
                    accessibilityRole="button"
                  >
                    <Text
                      style={[styles.categoryChipText, active && styles.categoryChipTextActive]}
                    >
                      {category}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {catalogQuery.isPending ? (
              <WorkoutListSkeleton />
            ) : catalogQuery.isError ? (
              <ErrorStateCard
                title="Could not load workout catalog"
                message={
                  catalogQuery.error instanceof AppError
                    ? catalogQuery.error.userMessage
                    : 'Check your connection and try again.'
                }
                onRetry={() => void catalogQuery.refetch()}
              />
            ) : catalogQuery.data.length === 0 ? (
              <ThemedView type="backgroundElement" style={styles.emptyCard}>
                <ThemedText type="subtitle">No matching workouts</ThemedText>
                <Text style={styles.emptyText}>
                  Try another search term or save a custom activity with your own MET value.
                </Text>
                <Pressable
                  onPress={() => setCustomModalVisible(true)}
                  style={styles.createCtaButton}
                  accessibilityRole="button"
                >
                  <Text style={styles.createCtaText}>+ Create Custom Workout</Text>
                </Pressable>
              </ThemedView>
            ) : (
              <View style={styles.listStack}>
                {catalogQuery.data.map((item) => {
                  const previewBurn = calculateWorkoutBurnKcal({
                    met: item.met,
                    weightKg: currentWeightKg,
                    durationMinutes: 30,
                  });
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() =>
                        handleOpenActivity({
                          workoutCatalogId: item.id,
                          name: item.name,
                          category: item.category,
                          met: item.met,
                        })
                      }
                      accessibilityRole="button"
                      accessibilityLabel={`Log ${item.name}`}
                    >
                      <ThemedView type="backgroundElement" style={styles.listCard}>
                        <View style={styles.cardMain}>
                          <Text style={styles.cardTitle}>{item.name}</Text>
                          <Text style={styles.cardSubtitle}>
                            {item.category} • MET {item.met.toFixed(1)} • ~{previewBurn} kcal / 30
                            min
                          </Text>
                        </View>
                        <View style={styles.logPill}>
                          <Text style={styles.logPillText}>+ Log</Text>
                        </View>
                      </ThemedView>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </>
        )}

        {activeTab === 'history' && (
          <>
            {dashboardQuery.isPending ? (
              <WorkoutListSkeleton />
            ) : dashboardQuery.isError ? (
              <ErrorStateCard
                title="Could not load workout history"
                message={
                  dashboardQuery.error instanceof AppError
                    ? dashboardQuery.error.userMessage
                    : 'Check your connection and try again.'
                }
                onRetry={() => void dashboardQuery.refetch()}
              />
            ) : filteredHistory.length === 0 ? (
              <ThemedView type="backgroundElement" style={styles.emptyCard}>
                <ThemedText type="subtitle">No workout history yet</ThemedText>
                <Text style={styles.emptyText}>
                  Pick an activity from Popular or My Workouts to log your first session.
                </Text>
              </ThemedView>
            ) : (
              <View style={styles.listStack}>{filteredHistory.map(renderHistoryRow)}</View>
            )}
          </>
        )}

        {activeTab === 'custom' && (
          <>
            <Pressable
              onPress={() => setCustomModalVisible(true)}
              style={styles.newCustomBanner}
              accessibilityRole="button"
              accessibilityLabel="New Custom Workout"
            >
              <Text style={styles.newCustomText}>+ Create Custom Workout</Text>
            </Pressable>

            {dashboardQuery.isPending ? (
              <WorkoutListSkeleton />
            ) : dashboardQuery.isError ? (
              <ErrorStateCard
                title="Could not load custom workouts"
                message={
                  dashboardQuery.error instanceof AppError
                    ? dashboardQuery.error.userMessage
                    : 'Check your connection and try again.'
                }
                onRetry={() => void dashboardQuery.refetch()}
              />
            ) : filteredCustomWorkouts.length === 0 ? (
              <ThemedView type="backgroundElement" style={styles.emptyCard}>
                <ThemedText type="subtitle">No custom workouts yet</ThemedText>
                <Text style={styles.emptyText}>
                  Create custom activities for sports or routines tailored to you.
                </Text>
              </ThemedView>
            ) : (
              <View style={styles.listStack}>
                {filteredCustomWorkouts.map((custom) => {
                  const previewBurn = calculateWorkoutBurnKcal({
                    met: custom.met,
                    weightKg: currentWeightKg,
                    durationMinutes: 30,
                  });
                  return (
                    <ThemedView key={custom.id} type="backgroundElement" style={styles.listCard}>
                      <Pressable
                        onPress={() =>
                          handleOpenActivity({
                            workoutCatalogId: null,
                            name: custom.name,
                            category: custom.category,
                            met: custom.met,
                          })
                        }
                        style={styles.cardMain}
                        accessibilityRole="button"
                        accessibilityLabel={`Log ${custom.name}`}
                      >
                        <Text style={styles.cardTitle}>{custom.name}</Text>
                        <Text style={styles.cardSubtitle}>
                          {custom.category} • MET {custom.met.toFixed(1)} • ~{previewBurn} kcal / 30
                          min
                        </Text>
                      </Pressable>
                      <View style={styles.historyActions}>
                        <Pressable
                          onPress={() =>
                            handleOpenActivity({
                              workoutCatalogId: null,
                              name: custom.name,
                              category: custom.category,
                              met: custom.met,
                            })
                          }
                          style={styles.logPill}
                          accessibilityRole="button"
                        >
                          <Text style={styles.logPillText}>+ Log</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            setMutationError(null);
                            deleteCustomMutation.mutate(custom.id, {
                              onError: (err) =>
                                handleMutationError(err, 'Could not delete custom workout.'),
                            });
                          }}
                          style={styles.deleteButton}
                          accessibilityRole="button"
                          accessibilityLabel={`Delete custom ${custom.name}`}
                        >
                          <Text style={styles.deleteText}>Delete</Text>
                        </Pressable>
                      </View>
                    </ThemedView>
                  );
                })}
              </View>
            )}
          </>
        )}
      </ScrollView>

      <LogWorkoutModal
        key={selectedActivity?.name ?? 'none'}
        visible={Boolean(selectedActivity)}
        activity={selectedActivity}
        weightKg={currentWeightKg}
        units={profile?.units ?? 'metric'}
        defaultDurationMinutes={defaultDuration}
        isSubmitting={logWorkoutMutation.isPending}
        onClose={() => setSelectedActivity(null)}
        onConfirm={handleConfirmLog}
      />

      <CustomWorkoutModal
        visible={customModalVisible}
        weightKg={currentWeightKg}
        isSaving={createCustomMutation.isPending}
        onClose={() => setCustomModalVisible(false)}
        onSave={(input) => {
          setMutationError(null);
          setCustomModalVisible(false);
          createCustomMutation.mutate(input, {
            onError: (err) => handleMutationError(err, 'Could not save custom workout.'),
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
  bannerErrorText: { color: '#FCA5A5', fontSize: 13 },
  summaryCard: {
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryStat: { flex: 1, alignItems: 'center', gap: 2 },
  summaryValue: { color: '#10B981', fontSize: 18, fontWeight: '800' },
  summaryLabel: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  summaryDivider: { width: 1, height: 28, backgroundColor: '#1E293B' },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 12,
    backgroundColor: '#0F172A',
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: '#F8FAFC',
    fontSize: 14,
  },
  clearButton: {
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#1E293B',
  },
  clearText: { color: '#CBD5E1', fontSize: 12, fontWeight: '700' },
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
  categoryStrip: { gap: 8, paddingVertical: 2 },
  categoryChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
  },
  categoryChipActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    borderColor: '#10B981',
  },
  categoryChipText: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  categoryChipTextActive: { color: '#10B981' },
  listStack: { gap: 10 },
  listCard: {
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardMain: { flex: 1, gap: 3 },
  cardTitle: { color: '#F8FAFC', fontSize: 15, fontWeight: '700' },
  cardSubtitle: { color: '#94A3B8', fontSize: 12 },
  logPill: {
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    borderWidth: 1,
    borderColor: '#10B981',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  logPillText: { color: '#10B981', fontSize: 12, fontWeight: '800' },
  historyRight: { alignItems: 'flex-end', gap: 6 },
  kcalBadge: { color: '#10B981', fontSize: 14, fontWeight: '800' },
  historyActions: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  againButton: {
    backgroundColor: '#1E293B',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  againText: { color: '#38BDF8', fontSize: 12, fontWeight: '700' },
  deleteButton: {
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  deleteText: { color: '#FCA5A5', fontSize: 12, fontWeight: '700' },
  emptyCard: { borderRadius: 14, padding: 18, gap: 8, alignItems: 'flex-start' },
  emptyText: { color: '#94A3B8', fontSize: 13 },
  createCtaButton: {
    marginTop: 4,
    backgroundColor: '#10B981',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  createCtaText: { color: '#052E16', fontSize: 13, fontWeight: '800' },
  newCustomBanner: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderWidth: 1,
    borderColor: '#10B981',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  newCustomText: { color: '#10B981', fontSize: 14, fontWeight: '800' },
});
