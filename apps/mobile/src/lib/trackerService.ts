import {
  calculateDailyCalorieGoal,
  normalizeFoodSearchQuery,
  retryWithBackoff,
  type FoodItem,
  type FoodLog,
  type FoodLogCreateInput,
  type MealType,
  type Profile,
  type WaterLog,
  type WeightLog,
} from '@fitnesstrek/shared';
import * as Crypto from 'expo-crypto';
import { getSupabaseClient } from './supabase';
import { mapSupabaseError } from './supabaseErrors';
import { executeWithOfflineFallback } from './offlineQueue';

export interface DailyTrackerData {
  foodLogs: FoodLog[];
  waterLogs: WaterLog[];
  burnedKcal: number;
  latestWeightLog: WeightLog | null;
}

const mapTrackerError = mapSupabaseError;

export function generateUuid(): string {
  return Crypto.randomUUID();
}

export async function fetchDailyTrackerData(
  userId: string,
  dateIso: string,
): Promise<DailyTrackerData> {
  try {
    const supabase = getSupabaseClient();
    const [foodRes, waterRes, workoutRes, weightRes] = await Promise.all([
      supabase
        .from('food_logs')
        .select('*')
        .eq('user_id', userId)
        .eq('logged_at', dateIso)
        .is('deleted_at', null)
        .order('created_at', { ascending: true }),
      supabase
        .from('water_logs')
        .select('*')
        .eq('user_id', userId)
        .eq('logged_at', dateIso)
        .is('deleted_at', null)
        .order('created_at', { ascending: true }),
      supabase
        .from('workout_logs')
        .select('burned_kcal')
        .eq('user_id', userId)
        .eq('logged_at', dateIso)
        .is('deleted_at', null),
      supabase
        .from('weight_logs')
        .select('*')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .order('logged_at', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (foodRes.error) {
      throw mapTrackerError('Could not load food logs.', foodRes.error);
    }
    if (waterRes.error) {
      throw mapTrackerError('Could not load water logs.', waterRes.error);
    }
    if (workoutRes.error) {
      throw mapTrackerError('Could not load workout calories.', workoutRes.error);
    }
    if (weightRes.error) {
      throw mapTrackerError('Could not load weight history.', weightRes.error);
    }

    const burnedKcal = (workoutRes.data ?? []).reduce(
      (sum, row) => sum + Number((row as { burned_kcal: number }).burned_kcal || 0),
      0,
    );

    return {
      foodLogs: (foodRes.data ?? []) as FoodLog[],
      waterLogs: (waterRes.data ?? []) as WaterLog[],
      burnedKcal,
      latestWeightLog: (weightRes.data as WeightLog | null) ?? null,
    };
  } catch (error) {
    throw mapTrackerError('Could not load daily tracker data.', error);
  }
}

export async function searchFoods(rawQuery: string, limit = 25): Promise<FoodItem[]> {
  const normalized = normalizeFoodSearchQuery(rawQuery);
  if (normalized.length < 2) {
    return [];
  }

  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('foods')
      .select(
        'id,name,normalized_name,source,source_id,barcode,kcal_per_100g,protein_per_100g,carbs_per_100g,fat_per_100g,default_serving_g,serving_label,is_outlier',
      )
      .ilike('normalized_name', `%${normalized}%`)
      .order('is_outlier', { ascending: true })
      .order('name', { ascending: true })
      .limit(limit);

    if (error) {
      throw mapTrackerError('Food search failed. Please retry.', error);
    }

    return (data ?? []) as FoodItem[];
  } catch (error) {
    throw mapTrackerError('Food search failed. Please retry.', error);
  }
}

export async function createFoodLog(input: FoodLogCreateInput): Promise<FoodLog> {
  const now = new Date().toISOString();
  const payload = {
    id: input.id,
    user_id: input.user_id,
    food_id: input.food_id,
    recipe_id: input.recipe_id ?? null,
    logged_at: input.logged_at,
    meal_type: input.meal_type,
    quantity: input.quantity,
    name: input.name,
    kcal: input.kcal,
    protein: input.protein,
    carbs: input.carbs,
    fat: input.fat,
    serving: input.serving,
    updated_at: now,
  };

  const localRecord: FoodLog = {
    ...payload,
    created_at: now,
    deleted_at: null,
  };

  return executeWithOfflineFallback({
    queueItem: {
      table: 'food_logs',
      kind: 'upsert',
      recordId: input.id,
      userId: input.user_id,
      updatedAt: now,
      payload,
    },
    offlineFallbackResult: localRecord,
    errorMessage: 'Could not save food log.',
    onlineOperation: async () => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('food_logs')
        .upsert(payload, { onConflict: 'id' })
        .select('*')
        .single();

      if (error || !data) {
        throw mapTrackerError('Could not save food log.', error ?? new Error('Missing row'));
      }
      return data as FoodLog;
    },
  });
}

export async function updateFoodLog(
  id: string,
  userId: string,
  patch: {
    meal_type: MealType;
    quantity: number;
    kcal: number;
    protein: number;
    carbs: number;
    fat: number;
    serving: string;
  },
): Promise<FoodLog> {
  const now = new Date().toISOString();
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await retryWithBackoff(
      async () =>
        await supabase
          .from('food_logs')
          .update({ ...patch, updated_at: now })
          .eq('id', id)
          .eq('user_id', userId)
          .select('*')
          .single(),
      { maxAttempts: 2, baseDelayMs: 250 },
    );

    if (error || !data) {
      throw mapTrackerError('Could not update food log.', error ?? new Error('Missing row'));
    }

    return data as FoodLog;
  } catch (error) {
    throw mapTrackerError('Could not update food log.', error);
  }
}

export async function softDeleteFoodLog(id: string, userId: string): Promise<void> {
  const now = new Date().toISOString();
  return executeWithOfflineFallback({
    queueItem: {
      table: 'food_logs',
      kind: 'soft_delete',
      recordId: id,
      userId,
      updatedAt: now,
      deletedAt: now,
      payload: {},
    },
    offlineFallbackResult: undefined,
    errorMessage: 'Could not delete food log.',
    onlineOperation: async () => {
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from('food_logs')
        .update({ deleted_at: now, updated_at: now })
        .eq('id', id)
        .eq('user_id', userId);
      if (error) {
        throw mapTrackerError('Could not delete food log.', error);
      }
    },
  });
}

export async function createWaterLog(input: {
  id: string;
  user_id: string;
  logged_at: string;
  amount_ml: number;
}): Promise<WaterLog> {
  const now = new Date().toISOString();
  const payload = { ...input, updated_at: now };
  const localRecord: WaterLog = {
    ...payload,
    created_at: now,
    deleted_at: null,
  };

  return executeWithOfflineFallback({
    queueItem: {
      table: 'water_logs',
      kind: 'upsert',
      recordId: input.id,
      userId: input.user_id,
      updatedAt: now,
      payload,
    },
    offlineFallbackResult: localRecord,
    errorMessage: 'Could not log water.',
    onlineOperation: async () => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('water_logs')
        .upsert(payload, { onConflict: 'id' })
        .select('*')
        .single();
      if (error || !data) {
        throw mapTrackerError('Could not log water.', error ?? new Error('Missing row'));
      }
      return data as WaterLog;
    },
  });
}

export async function softDeleteWaterLog(id: string, userId: string): Promise<void> {
  const now = new Date().toISOString();
  return executeWithOfflineFallback({
    queueItem: {
      table: 'water_logs',
      kind: 'soft_delete',
      recordId: id,
      userId,
      updatedAt: now,
      deletedAt: now,
      payload: {},
    },
    offlineFallbackResult: undefined,
    errorMessage: 'Could not remove water entry.',
    onlineOperation: async () => {
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from('water_logs')
        .update({ deleted_at: now, updated_at: now })
        .eq('id', id)
        .eq('user_id', userId);
      if (error) {
        throw mapTrackerError('Could not remove water entry.', error);
      }
    },
  });
}

export async function updateWeightAndRecomputeGoal(input: {
  id: string;
  userId: string;
  profile: Profile;
  weightKg: number;
  loggedAt: string;
}): Promise<{ weightLog: WeightLog; updatedProfile: Profile }> {
  const now = new Date().toISOString();
  const recomputed = calculateDailyCalorieGoal({
    gender: input.profile.gender,
    weightKg: input.weightKg,
    goalWeightKg: input.profile.goal_weight_kg,
    heightCm: input.profile.height_cm,
    birthYear: input.profile.birth_year,
    targetDate: input.profile.target_date,
    activityLevel: input.profile.activity_level,
  });

  const weightPayload = {
    id: input.id,
    user_id: input.userId,
    weight_kg: Number(input.weightKg.toFixed(2)),
    logged_at: input.loggedAt,
    updated_at: now,
  };
  const localWeightLog: WeightLog = {
    ...weightPayload,
    created_at: now,
    deleted_at: null,
  };
  const localProfile: Profile = {
    ...input.profile,
    daily_kcal_goal: recomputed.dailyKcalGoal,
    updated_at: now,
  };

  return executeWithOfflineFallback({
    queueItem: {
      table: 'weight_logs',
      kind: 'upsert',
      recordId: input.id,
      userId: input.userId,
      updatedAt: now,
      payload: weightPayload,
      profileDailyKcalGoal: recomputed.dailyKcalGoal,
    },
    offlineFallbackResult: { weightLog: localWeightLog, updatedProfile: localProfile },
    errorMessage: 'Could not update weight.',
    onlineOperation: async () => {
      const supabase = getSupabaseClient();
      const [weightRes, profileRes] = await Promise.all([
        supabase
          .from('weight_logs')
          .upsert(weightPayload, { onConflict: 'id' })
          .select('*')
          .single(),
        supabase
          .from('profiles')
          .update({ daily_kcal_goal: recomputed.dailyKcalGoal, updated_at: now })
          .eq('id', input.userId)
          .select('*')
          .single(),
      ]);

      if (weightRes.error || !weightRes.data) {
        throw mapTrackerError(
          'Could not save weight entry.',
          weightRes.error ?? new Error('Missing weight row'),
        );
      }
      if (profileRes.error || !profileRes.data) {
        throw mapTrackerError(
          'Weight saved, but could not update calorie goal.',
          profileRes.error ?? new Error('Missing profile row'),
        );
      }

      return {
        weightLog: weightRes.data as WeightLog,
        updatedProfile: profileRes.data as Profile,
      };
    },
  });
}
