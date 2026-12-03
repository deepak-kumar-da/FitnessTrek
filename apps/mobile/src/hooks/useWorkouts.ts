import type {
  CustomWorkout,
  CustomWorkoutCreateInput,
  WorkoutCatalogItem,
  WorkoutLog,
  WorkoutLogCreateInput,
} from '@fitnesstrek/shared';
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import { type DailyTrackerData } from '@/lib/trackerService';
import {
  createCustomWorkout,
  createWorkoutLog,
  fetchWorkoutCatalog,
  fetchWorkoutDashboardData,
  generateWorkoutUuid,
  softDeleteCustomWorkout,
  softDeleteWorkoutLog,
  upsertDailyStepsLog,
  type WorkoutDashboardData,
} from '@/lib/workoutService';
import { getIsOnline } from '@/lib/networkStatus';
import { trackerKeys } from './useTracker';

export const workoutKeys = {
  all: ['workouts'] as const,
  dashboard: (userId: string, dateIso: string) =>
    ['workouts', 'dashboard', userId, dateIso] as const,
  catalog: (query: string, category: string, onlyPopular: boolean) =>
    ['workouts', 'catalog', query.trim().toLowerCase(), category, onlyPopular] as const,
};

export function useWorkoutCatalogQuery(
  query: string,
  category: string,
): UseQueryResult<WorkoutCatalogItem[]> {
  const trimmed = query.trim();
  const onlyPopular = trimmed.length === 0 && category === 'All';

  return useQuery({
    queryKey: workoutKeys.catalog(trimmed, category, onlyPopular),
    queryFn: () =>
      fetchWorkoutCatalog({
        query: trimmed,
        category,
        onlyPopular,
      }),
    staleTime: 5 * 60_000,
  });
}

export function useWorkoutDashboardQuery(
  userId: string | undefined,
  dateIso: string,
): UseQueryResult<WorkoutDashboardData> {
  return useQuery({
    queryKey: workoutKeys.dashboard(userId ?? 'anon', dateIso),
    queryFn: () => fetchWorkoutDashboardData(userId ?? '', dateIso),
    enabled: Boolean(userId),
  });
}

export function useLogWorkoutMutation(
  userId: string,
  dateIso: string,
): UseMutationResult<
  WorkoutLog,
  Error,
  Omit<WorkoutLogCreateInput, 'id' | 'user_id' | 'logged_at'>
> {
  const queryClient = useQueryClient();
  const dashboardKey = workoutKeys.dashboard(userId, dateIso);
  const trackerKey = trackerKeys.day(userId, dateIso);

  return useMutation({
    mutationFn: (payload) =>
      createWorkoutLog({
        ...payload,
        id: generateWorkoutUuid(),
        user_id: userId,
        logged_at: dateIso,
      }),
    onMutate: async (payload) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: dashboardKey }),
        queryClient.cancelQueries({ queryKey: trackerKey }),
      ]);

      const previousDashboard = queryClient.getQueryData<WorkoutDashboardData>(dashboardKey);
      const previousTracker = queryClient.getQueryData<DailyTrackerData>(trackerKey);
      const now = new Date().toISOString();

      const optimisticLog: WorkoutLog = {
        id: `optimistic-${generateWorkoutUuid()}`,
        user_id: userId,
        workout_catalog_id: payload.workout_catalog_id,
        name: payload.name,
        category: payload.category,
        met: payload.met,
        duration_minutes: payload.duration_minutes,
        burned_kcal: payload.burned_kcal,
        steps: payload.steps ?? null,
        logged_at: dateIso,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };

      queryClient.setQueryData<WorkoutDashboardData>(dashboardKey, (old) => ({
        dayLogs: [optimisticLog, ...(old?.dayLogs ?? [])],
        historyLogs: [optimisticLog, ...(old?.historyLogs ?? [])],
        customWorkouts: old?.customWorkouts ?? [],
        latestWeightKg: old?.latestWeightKg ?? null,
      }));

      queryClient.setQueryData<DailyTrackerData>(trackerKey, (old) =>
        old
          ? {
              ...old,
              burnedKcal: Number((old.burnedKcal + payload.burned_kcal).toFixed(1)),
            }
          : old,
      );

      return { previousDashboard, previousTracker };
    },
    onError: (_err, _vars, context) => {
      if (context?.previousDashboard) {
        queryClient.setQueryData(dashboardKey, context.previousDashboard);
      }
      if (context?.previousTracker) {
        queryClient.setQueryData(trackerKey, context.previousTracker);
      }
    },
    onSettled: () => {
      if (getIsOnline()) {
        void queryClient.invalidateQueries({ queryKey: workoutKeys.all });
        void queryClient.invalidateQueries({ queryKey: trackerKey });
      }
    },
  });
}

export function useDeleteWorkoutLogMutation(
  userId: string,
  dateIso: string,
): UseMutationResult<void, Error, WorkoutLog> {
  const queryClient = useQueryClient();
  const dashboardKey = workoutKeys.dashboard(userId, dateIso);
  const trackerKey = trackerKeys.day(userId, dateIso);

  return useMutation({
    mutationFn: (log) => softDeleteWorkoutLog(log.id, userId),
    onMutate: async (log) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: dashboardKey }),
        queryClient.cancelQueries({ queryKey: trackerKey }),
      ]);

      const previousDashboard = queryClient.getQueryData<WorkoutDashboardData>(dashboardKey);
      const previousTracker = queryClient.getQueryData<DailyTrackerData>(trackerKey);

      queryClient.setQueryData<WorkoutDashboardData>(dashboardKey, (old) => {
        if (!old) {
          return old;
        }
        return {
          ...old,
          dayLogs: old.dayLogs.filter((entry) => entry.id !== log.id),
          historyLogs: old.historyLogs.filter((entry) => entry.id !== log.id),
        };
      });

      if (log.logged_at === dateIso) {
        queryClient.setQueryData<DailyTrackerData>(trackerKey, (old) =>
          old
            ? {
                ...old,
                burnedKcal: Math.max(0, Number((old.burnedKcal - log.burned_kcal).toFixed(1))),
              }
            : old,
        );
      }

      return { previousDashboard, previousTracker };
    },
    onError: (_err, _vars, context) => {
      if (context?.previousDashboard) {
        queryClient.setQueryData(dashboardKey, context.previousDashboard);
      }
      if (context?.previousTracker) {
        queryClient.setQueryData(trackerKey, context.previousTracker);
      }
    },
    onSettled: () => {
      if (getIsOnline()) {
        void queryClient.invalidateQueries({ queryKey: workoutKeys.all });
        void queryClient.invalidateQueries({ queryKey: trackerKey });
      }
    },
  });
}

export function useSaveDailyStepsMutation(
  userId: string,
  dateIso: string,
): UseMutationResult<WorkoutLog, Error, { steps: number; burnedKcal: number; name: string }> {
  const queryClient = useQueryClient();
  const dashboardKey = workoutKeys.dashboard(userId, dateIso);
  const trackerKey = trackerKeys.day(userId, dateIso);

  return useMutation({
    mutationFn: ({ steps, burnedKcal, name }) =>
      upsertDailyStepsLog({
        id: generateWorkoutUuid(),
        userId,
        dateIso,
        steps,
        burnedKcal,
        name,
      }),
    onMutate: async ({ steps, burnedKcal, name }) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: dashboardKey }),
        queryClient.cancelQueries({ queryKey: trackerKey }),
      ]);

      const previousDashboard = queryClient.getQueryData<WorkoutDashboardData>(dashboardKey);
      const previousTracker = queryClient.getQueryData<DailyTrackerData>(trackerKey);
      const now = new Date().toISOString();

      const existingStepsLog = previousDashboard?.dayLogs.find((item) => item.category === 'Steps');
      const prevStepsBurn = existingStepsLog?.burned_kcal ?? 0;

      const optimisticStepsLog: WorkoutLog = {
        id: existingStepsLog?.id ?? `optimistic-${generateWorkoutUuid()}`,
        user_id: userId,
        workout_catalog_id: null,
        name,
        category: 'Steps',
        met: 0,
        duration_minutes: 0,
        burned_kcal: burnedKcal,
        steps,
        logged_at: dateIso,
        created_at: existingStepsLog?.created_at ?? now,
        updated_at: now,
        deleted_at: null,
      };

      queryClient.setQueryData<WorkoutDashboardData>(dashboardKey, (old) => {
        const filteredDay = (old?.dayLogs ?? []).filter((item) => item.category !== 'Steps');
        const filteredHistory = (old?.historyLogs ?? []).filter(
          (item) => !(item.category === 'Steps' && item.logged_at === dateIso),
        );
        return {
          dayLogs: [optimisticStepsLog, ...filteredDay],
          historyLogs: [optimisticStepsLog, ...filteredHistory],
          customWorkouts: old?.customWorkouts ?? [],
          latestWeightKg: old?.latestWeightKg ?? null,
        };
      });

      queryClient.setQueryData<DailyTrackerData>(trackerKey, (old) =>
        old
          ? {
              ...old,
              burnedKcal: Math.max(
                0,
                Number((old.burnedKcal - prevStepsBurn + burnedKcal).toFixed(1)),
              ),
            }
          : old,
      );

      return { previousDashboard, previousTracker };
    },
    onError: (_err, _vars, context) => {
      if (context?.previousDashboard) {
        queryClient.setQueryData(dashboardKey, context.previousDashboard);
      }
      if (context?.previousTracker) {
        queryClient.setQueryData(trackerKey, context.previousTracker);
      }
    },
    onSettled: () => {
      if (getIsOnline()) {
        void queryClient.invalidateQueries({ queryKey: workoutKeys.all });
        void queryClient.invalidateQueries({ queryKey: trackerKey });
      }
    },
  });
}

export function useCreateCustomWorkoutMutation(
  userId: string,
  dateIso: string,
): UseMutationResult<CustomWorkout, Error, Omit<CustomWorkoutCreateInput, 'id' | 'user_id'>> {
  const queryClient = useQueryClient();
  const dashboardKey = workoutKeys.dashboard(userId, dateIso);

  return useMutation({
    mutationFn: (payload) =>
      createCustomWorkout({
        ...payload,
        id: generateWorkoutUuid(),
        user_id: userId,
      }),
    onMutate: async (payload) => {
      await queryClient.cancelQueries({ queryKey: dashboardKey });
      const previousDashboard = queryClient.getQueryData<WorkoutDashboardData>(dashboardKey);
      const now = new Date().toISOString();

      const optimisticCustom: CustomWorkout = {
        id: `optimistic-${generateWorkoutUuid()}`,
        user_id: userId,
        name: payload.name.trim(),
        category: payload.category,
        met: payload.met,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };

      queryClient.setQueryData<WorkoutDashboardData>(dashboardKey, (old) => ({
        dayLogs: old?.dayLogs ?? [],
        historyLogs: old?.historyLogs ?? [],
        customWorkouts: [...(old?.customWorkouts ?? []), optimisticCustom].sort((a, b) =>
          a.name.localeCompare(b.name),
        ),
        latestWeightKg: old?.latestWeightKg ?? null,
      }));

      return { previousDashboard };
    },
    onError: (_err, _vars, context) => {
      if (context?.previousDashboard) {
        queryClient.setQueryData(dashboardKey, context.previousDashboard);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: workoutKeys.all });
    },
  });
}

export function useDeleteCustomWorkoutMutation(
  userId: string,
  dateIso: string,
): UseMutationResult<void, Error, string> {
  const queryClient = useQueryClient();
  const dashboardKey = workoutKeys.dashboard(userId, dateIso);

  return useMutation({
    mutationFn: (id) => softDeleteCustomWorkout(id, userId),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: dashboardKey });
      const previousDashboard = queryClient.getQueryData<WorkoutDashboardData>(dashboardKey);

      queryClient.setQueryData<WorkoutDashboardData>(dashboardKey, (old) => {
        if (!old) {
          return old;
        }
        return {
          ...old,
          customWorkouts: old.customWorkouts.filter((item) => item.id !== id),
        };
      });

      return { previousDashboard };
    },
    onError: (_err, _vars, context) => {
      if (context?.previousDashboard) {
        queryClient.setQueryData(dashboardKey, context.previousDashboard);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: workoutKeys.all });
    },
  });
}
