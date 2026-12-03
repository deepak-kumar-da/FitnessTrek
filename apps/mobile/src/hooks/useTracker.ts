import {
  calculateDailyCalorieGoal,
  normalizeFoodSearchQuery,
  type FoodItem,
  type FoodLog,
  type FoodLogCreateInput,
  type MealType,
  type Profile,
  type WaterLog,
  type WeightLog,
} from '@fitnesstrek/shared';
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import {
  createFoodLog,
  createWaterLog,
  fetchDailyTrackerData,
  generateUuid,
  searchFoods,
  softDeleteFoodLog,
  softDeleteWaterLog,
  updateFoodLog,
  updateWeightAndRecomputeGoal,
  type DailyTrackerData,
} from '@/lib/trackerService';
import { getIsOnline } from '@/lib/networkStatus';

export const trackerKeys = {
  all: ['tracker'] as const,
  day: (userId: string, dateIso: string) => ['tracker', 'day', userId, dateIso] as const,
  foodSearch: (query: string) => ['foods', 'search', query] as const,
};

export function useDailyTrackerQuery(
  userId: string | undefined,
  dateIso: string,
): UseQueryResult<DailyTrackerData> {
  return useQuery({
    queryKey: trackerKeys.day(userId ?? 'anon', dateIso),
    queryFn: () => fetchDailyTrackerData(userId ?? '', dateIso),
    enabled: Boolean(userId),
  });
}

export function useFoodSearchQuery(rawQuery: string): UseQueryResult<FoodItem[]> {
  const normalized = normalizeFoodSearchQuery(rawQuery);
  return useQuery({
    queryKey: trackerKeys.foodSearch(normalized),
    queryFn: () => searchFoods(normalized),
    enabled: normalized.length >= 2,
    staleTime: 60_000,
  });
}

export function useAddFoodLogMutation(
  userId: string,
  dateIso: string,
): UseMutationResult<FoodLog, Error, Omit<FoodLogCreateInput, 'id' | 'user_id' | 'logged_at'>> {
  const queryClient = useQueryClient();
  const key = trackerKeys.day(userId, dateIso);

  return useMutation({
    mutationFn: (payload) =>
      createFoodLog({
        ...payload,
        id: generateUuid(),
        user_id: userId,
        logged_at: dateIso,
      }),
    onMutate: async (payload) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<DailyTrackerData>(key);
      const now = new Date().toISOString();
      const optimisticLog: FoodLog = {
        id: `optimistic-${generateUuid()}`,
        user_id: userId,
        food_id: payload.food_id,
        recipe_id: payload.recipe_id ?? null,
        logged_at: dateIso,
        meal_type: payload.meal_type,
        quantity: payload.quantity,
        name: payload.name,
        kcal: payload.kcal,
        protein: payload.protein,
        carbs: payload.carbs,
        fat: payload.fat,
        serving: payload.serving,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };

      queryClient.setQueryData<DailyTrackerData>(key, (old) => ({
        foodLogs: [...(old?.foodLogs ?? []), optimisticLog],
        waterLogs: old?.waterLogs ?? [],
        burnedKcal: old?.burnedKcal ?? 0,
        latestWeightLog: old?.latestWeightLog ?? null,
      }));

      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(key, context.previous);
      }
    },
    onSettled: () => {
      if (getIsOnline()) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
    },
  });
}

export function useUpdateFoodLogMutation(
  userId: string,
  dateIso: string,
): UseMutationResult<
  FoodLog,
  Error,
  {
    id: string;
    meal_type: MealType;
    quantity: number;
    kcal: number;
    protein: number;
    carbs: number;
    fat: number;
    serving: string;
  }
> {
  const queryClient = useQueryClient();
  const key = trackerKeys.day(userId, dateIso);

  return useMutation({
    mutationFn: ({ id, ...patch }) => updateFoodLog(id, userId, patch),
    onMutate: async ({ id, ...patch }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<DailyTrackerData>(key);
      queryClient.setQueryData<DailyTrackerData>(key, (old) => {
        if (!old) {
          return old;
        }
        return {
          ...old,
          foodLogs: old.foodLogs.map((log) =>
            log.id === id ? { ...log, ...patch, updated_at: new Date().toISOString() } : log,
          ),
        };
      });
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(key, context.previous);
      }
    },
    onSettled: () => {
      if (getIsOnline()) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
    },
  });
}

export function useDeleteFoodLogMutation(
  userId: string,
  dateIso: string,
): UseMutationResult<void, Error, string> {
  const queryClient = useQueryClient();
  const key = trackerKeys.day(userId, dateIso);

  return useMutation({
    mutationFn: (id) => softDeleteFoodLog(id, userId),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<DailyTrackerData>(key);
      queryClient.setQueryData<DailyTrackerData>(key, (old) => {
        if (!old) {
          return old;
        }
        return {
          ...old,
          foodLogs: old.foodLogs.filter((log) => log.id !== id),
        };
      });
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(key, context.previous);
      }
    },
    onSettled: () => {
      if (getIsOnline()) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
    },
  });
}

export function useAddWaterMutation(
  userId: string,
  dateIso: string,
): UseMutationResult<WaterLog, Error, number> {
  const queryClient = useQueryClient();
  const key = trackerKeys.day(userId, dateIso);

  return useMutation({
    mutationFn: (amountMl) =>
      createWaterLog({
        id: generateUuid(),
        user_id: userId,
        logged_at: dateIso,
        amount_ml: amountMl,
      }),
    onMutate: async (amountMl) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<DailyTrackerData>(key);
      const now = new Date().toISOString();
      const optimisticWater: WaterLog = {
        id: `optimistic-${generateUuid()}`,
        user_id: userId,
        logged_at: dateIso,
        amount_ml: amountMl,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
      queryClient.setQueryData<DailyTrackerData>(key, (old) => ({
        foodLogs: old?.foodLogs ?? [],
        waterLogs: [...(old?.waterLogs ?? []), optimisticWater],
        burnedKcal: old?.burnedKcal ?? 0,
        latestWeightLog: old?.latestWeightLog ?? null,
      }));
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(key, context.previous);
      }
    },
    onSettled: () => {
      if (getIsOnline()) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
    },
  });
}

export function useDeleteWaterMutation(
  userId: string,
  dateIso: string,
): UseMutationResult<void, Error, string> {
  const queryClient = useQueryClient();
  const key = trackerKeys.day(userId, dateIso);

  return useMutation({
    mutationFn: (id) => softDeleteWaterLog(id, userId),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<DailyTrackerData>(key);
      queryClient.setQueryData<DailyTrackerData>(key, (old) => {
        if (!old) {
          return old;
        }
        return {
          ...old,
          waterLogs: old.waterLogs.filter((entry) => entry.id !== id),
        };
      });
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(key, context.previous);
      }
    },
    onSettled: () => {
      if (getIsOnline()) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
    },
  });
}

export function useUpdateWeightMutation(
  userId: string,
  dateIso: string,
  profile: Profile | null,
  setProfile: (next: Profile | null) => void,
): UseMutationResult<{ weightLog: WeightLog; updatedProfile: Profile }, Error, number> {
  const queryClient = useQueryClient();
  const key = trackerKeys.day(userId, dateIso);

  return useMutation({
    mutationFn: (weightKg) => {
      if (!profile) {
        throw new Error('Profile required before updating weight');
      }
      return updateWeightAndRecomputeGoal({
        id: generateUuid(),
        userId,
        profile,
        weightKg,
        loggedAt: dateIso,
      });
    },
    onMutate: async (weightKg) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<DailyTrackerData>(key);
      const previousProfile = profile;
      const now = new Date().toISOString();

      const optimisticWeight: WeightLog = {
        id: `optimistic-${generateUuid()}`,
        user_id: userId,
        logged_at: dateIso,
        weight_kg: weightKg,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };

      queryClient.setQueryData<DailyTrackerData>(key, (old) => ({
        foodLogs: old?.foodLogs ?? [],
        waterLogs: old?.waterLogs ?? [],
        burnedKcal: old?.burnedKcal ?? 0,
        latestWeightLog: optimisticWeight,
      }));

      if (profile) {
        const goal = calculateDailyCalorieGoal({
          gender: profile.gender,
          weightKg,
          goalWeightKg: profile.goal_weight_kg,
          heightCm: profile.height_cm,
          birthYear: profile.birth_year,
          targetDate: profile.target_date,
          activityLevel: profile.activity_level,
        });
        setProfile({ ...profile, daily_kcal_goal: goal.dailyKcalGoal });
      }

      return { previous, previousProfile };
    },
    onSuccess: (result) => {
      setProfile(result.updatedProfile);
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(key, context.previous);
      }
      if (context?.previousProfile) {
        setProfile(context.previousProfile);
      }
    },
    onSettled: () => {
      if (getIsOnline()) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
    },
  });
}
