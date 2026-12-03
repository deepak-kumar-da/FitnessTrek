import type {
  CustomWorkout,
  CustomWorkoutCreateInput,
  WorkoutCatalogItem,
  WorkoutLog,
  WorkoutLogCreateInput,
} from '@fitnesstrek/shared';
import * as Crypto from 'expo-crypto';
import { executeWithOfflineFallback } from './offlineQueue';
import { getSupabaseClient } from './supabase';
import { mapSupabaseError } from './supabaseErrors';

export interface WorkoutDashboardData {
  dayLogs: WorkoutLog[];
  historyLogs: WorkoutLog[];
  customWorkouts: CustomWorkout[];
  latestWeightKg: number | null;
}

export function generateWorkoutUuid(): string {
  return Crypto.randomUUID();
}

export async function fetchWorkoutCatalog(options: {
  query?: string;
  category?: string;
  onlyPopular?: boolean;
  limit?: number;
}): Promise<WorkoutCatalogItem[]> {
  try {
    const supabase = getSupabaseClient();
    const trimmed = (options.query ?? '').trim();
    const category = options.category ?? 'All';
    const limit = options.limit ?? 120;

    let queryBuilder = supabase
      .from('workout_catalog')
      .select('id,name,category,met,is_popular,created_at,updated_at');

    if (category && category !== 'All') {
      queryBuilder = queryBuilder.eq('category', category);
    }

    if (trimmed.length > 0) {
      queryBuilder = queryBuilder.ilike('name', `%${trimmed}%`);
    } else if (options.onlyPopular) {
      queryBuilder = queryBuilder.eq('is_popular', true);
    }

    const { data, error } = await queryBuilder
      .order('is_popular', { ascending: false })
      .order('name', { ascending: true })
      .limit(limit);

    if (error) {
      throw mapSupabaseError('Could not load workout catalog.', error);
    }

    return (data ?? []) as WorkoutCatalogItem[];
  } catch (error) {
    throw mapSupabaseError('Could not load workout catalog.', error);
  }
}

export async function fetchWorkoutDashboardData(
  userId: string,
  dateIso: string,
): Promise<WorkoutDashboardData> {
  try {
    const supabase = getSupabaseClient();
    const [dayRes, historyRes, customRes, weightRes] = await Promise.all([
      supabase
        .from('workout_logs')
        .select('*')
        .eq('user_id', userId)
        .eq('logged_at', dateIso)
        .is('deleted_at', null)
        .order('created_at', { ascending: false }),
      supabase
        .from('workout_logs')
        .select('*')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .order('logged_at', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(60),
      supabase
        .from('custom_workouts')
        .select('*')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .order('name', { ascending: true }),
      supabase
        .from('weight_logs')
        .select('weight_kg')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .order('logged_at', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (dayRes.error) {
      throw mapSupabaseError('Could not load daily workouts.', dayRes.error);
    }
    if (historyRes.error) {
      throw mapSupabaseError('Could not load workout history.', historyRes.error);
    }
    if (customRes.error) {
      throw mapSupabaseError('Could not load custom workouts.', customRes.error);
    }
    if (weightRes.error) {
      throw mapSupabaseError('Could not load current weight.', weightRes.error);
    }

    const latestWeightRow = weightRes.data as { weight_kg?: number } | null;

    return {
      dayLogs: (dayRes.data ?? []) as WorkoutLog[],
      historyLogs: (historyRes.data ?? []) as WorkoutLog[],
      customWorkouts: (customRes.data ?? []) as CustomWorkout[],
      latestWeightKg:
        latestWeightRow?.weight_kg !== undefined ? Number(latestWeightRow.weight_kg) : null,
    };
  } catch (error) {
    throw mapSupabaseError('Could not load workouts.', error);
  }
}

export async function createWorkoutLog(input: WorkoutLogCreateInput): Promise<WorkoutLog> {
  const now = new Date().toISOString();
  const payload = {
    id: input.id,
    user_id: input.user_id,
    workout_catalog_id: input.workout_catalog_id,
    name: input.name,
    category: input.category,
    met: input.met,
    duration_minutes: input.duration_minutes,
    burned_kcal: input.burned_kcal,
    steps: input.steps ?? null,
    logged_at: input.logged_at,
    updated_at: now,
  };
  const localRecord: WorkoutLog = {
    ...payload,
    created_at: now,
    deleted_at: null,
  };

  return executeWithOfflineFallback({
    queueItem: {
      table: 'workout_logs',
      kind: 'upsert',
      recordId: input.id,
      userId: input.user_id,
      updatedAt: now,
      payload,
    },
    offlineFallbackResult: localRecord,
    errorMessage: 'Could not save workout log.',
    onlineOperation: async () => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('workout_logs')
        .upsert(payload, { onConflict: 'id' })
        .select('*')
        .single();
      if (error || !data) {
        throw mapSupabaseError('Could not save workout log.', error ?? new Error('Missing row'));
      }
      return data as WorkoutLog;
    },
  });
}

export async function softDeleteWorkoutLog(id: string, userId: string): Promise<void> {
  const now = new Date().toISOString();
  return executeWithOfflineFallback({
    queueItem: {
      table: 'workout_logs',
      kind: 'soft_delete',
      recordId: id,
      userId,
      updatedAt: now,
      deletedAt: now,
      payload: {},
    },
    offlineFallbackResult: undefined,
    errorMessage: 'Could not delete workout log.',
    onlineOperation: async () => {
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from('workout_logs')
        .update({ deleted_at: now, updated_at: now })
        .eq('id', id)
        .eq('user_id', userId);
      if (error) {
        throw mapSupabaseError('Could not delete workout log.', error);
      }
    },
  });
}

export async function upsertDailyStepsLog(input: {
  id: string;
  userId: string;
  dateIso: string;
  steps: number;
  burnedKcal: number;
  name: string;
}): Promise<WorkoutLog> {
  try {
    const supabase = getSupabaseClient();
    const { data: existing, error: fetchError } = await supabase
      .from('workout_logs')
      .select('id')
      .eq('user_id', input.userId)
      .eq('logged_at', input.dateIso)
      .eq('category', 'Steps')
      .is('deleted_at', null)
      .limit(1)
      .maybeSingle();

    if (fetchError) {
      throw mapSupabaseError('Could not check existing step entry.', fetchError);
    }

    const targetId = (existing as { id?: string } | null)?.id ?? input.id;

    const { data, error } = await supabase
      .from('workout_logs')
      .upsert(
        {
          id: targetId,
          user_id: input.userId,
          workout_catalog_id: null,
          name: input.name,
          category: 'Steps',
          met: 0,
          duration_minutes: 0,
          burned_kcal: input.burnedKcal,
          steps: input.steps,
          logged_at: input.dateIso,
        },
        { onConflict: 'id' },
      )
      .select('*')
      .single();

    if (error || !data) {
      throw mapSupabaseError('Could not save daily steps.', error ?? new Error('Missing row'));
    }

    return data as WorkoutLog;
  } catch (error) {
    throw mapSupabaseError('Could not save daily steps.', error);
  }
}

export async function createCustomWorkout(input: CustomWorkoutCreateInput): Promise<CustomWorkout> {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('custom_workouts')
      .upsert(
        {
          id: input.id,
          user_id: input.user_id,
          name: input.name.trim(),
          category: input.category,
          met: input.met,
        },
        { onConflict: 'id' },
      )
      .select('*')
      .single();

    if (error || !data) {
      throw mapSupabaseError('Could not save custom workout.', error ?? new Error('Missing row'));
    }

    return data as CustomWorkout;
  } catch (error) {
    throw mapSupabaseError('Could not save custom workout.', error);
  }
}

export async function softDeleteCustomWorkout(id: string, userId: string): Promise<void> {
  try {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('custom_workouts')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', userId);

    if (error) {
      throw mapSupabaseError('Could not delete custom workout.', error);
    }
  } catch (error) {
    throw mapSupabaseError('Could not delete custom workout.', error);
  }
}
