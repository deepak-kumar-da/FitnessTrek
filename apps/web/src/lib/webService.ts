import {
  AppError,
  buildFallbackCoachResponse,
  buildRecipeImageUrl,
  buildUserDataExportCsv,
  calculateBmi,
  formatIsoDateLocal,
  normalizeCoachResponse,
  normalizeFoodSearchQuery,
  scaleRecipeNutrition,
  summarizeDailyTracker,
  type CoachResponse,
  type DailyTrackerSummary,
  type FoodItem,
  type FoodLog,
  type FoodLogCreateInput,
  type MealType,
  type Profile,
  type ProfileUpsertInput,
  type ProgressGranularity,
  type ProgressOverview,
  type ProgressSeriesPoint,
  type Recipe,
  type RecipeFilterOptions,
  type RecipeIngredient,
  type RecipeWithIngredients,
  type UserExportPayload,
  type WaterLog,
  type WeightLog,
  type WorkoutCatalogItem,
  type WorkoutLog,
  type WorkoutLogCreateInput,
} from '@fitnesstrek/shared';
import { mapWebSupabaseError } from './errors';
import { createPublicServerSupabaseClient, getWebSupabaseClient } from './supabase';

export interface WebDailyLogsData {
  foodLogs: FoodLog[];
  waterLogs: WaterLog[];
  weightLogs: WeightLog[];
  workoutLogs: WorkoutLog[];
  burnedKcal: number;
  latestWeightKg: number | null;
  summary: DailyTrackerSummary;
}

export async function fetchWebProfile(userId: string): Promise<Profile | null> {
  try {
    const supabase = getWebSupabaseClient();
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .is('deleted_at', null)
      .maybeSingle();

    if (error) {
      throw mapWebSupabaseError('Could not load your profile.', error);
    }

    return (data as Profile | null) ?? null;
  } catch (error) {
    throw mapWebSupabaseError('Could not load your profile.', error);
  }
}

export async function upsertWebProfile(input: ProfileUpsertInput): Promise<Profile> {
  try {
    const supabase = getWebSupabaseClient();
    const { data, error } = await supabase
      .from('profiles')
      .upsert(input, { onConflict: 'id' })
      .select('*')
      .single();

    if (error || !data) {
      throw mapWebSupabaseError(
        'Could not save profile changes.',
        error ?? new Error('No profile row returned'),
      );
    }

    return data as Profile;
  } catch (error) {
    throw mapWebSupabaseError('Could not save profile changes.', error);
  }
}

export async function updateWebScanConsent(userId: string, consent: boolean): Promise<boolean> {
  try {
    const supabase = getWebSupabaseClient();
    const { data, error } = await supabase
      .from('profiles')
      .update({ scan_training_consent: consent })
      .eq('id', userId)
      .select('scan_training_consent')
      .single();

    if (error || !data) {
      throw mapWebSupabaseError('Could not update scan training consent.', error);
    }

    return Boolean((data as { scan_training_consent?: boolean }).scan_training_consent);
  } catch (error) {
    throw mapWebSupabaseError('Could not update scan training consent.', error);
  }
}

export async function fetchWebDailyLogs(
  userId: string,
  dateIso: string,
  dailyKcalGoal: number,
): Promise<WebDailyLogsData> {
  try {
    const supabase = getWebSupabaseClient();
    const [foodRes, waterRes, weightRes, workoutRes, latestWeightRes] = await Promise.all([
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
        .from('weight_logs')
        .select('*')
        .eq('user_id', userId)
        .eq('logged_at', dateIso)
        .is('deleted_at', null)
        .order('created_at', { ascending: false }),
      supabase
        .from('workout_logs')
        .select('*')
        .eq('user_id', userId)
        .eq('logged_at', dateIso)
        .is('deleted_at', null)
        .order('created_at', { ascending: true }),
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

    if (foodRes.error) throw mapWebSupabaseError('Could not load food logs.', foodRes.error);
    if (waterRes.error) throw mapWebSupabaseError('Could not load water logs.', waterRes.error);
    if (weightRes.error) throw mapWebSupabaseError('Could not load weight logs.', weightRes.error);
    if (workoutRes.error)
      throw mapWebSupabaseError('Could not load workout logs.', workoutRes.error);
    if (latestWeightRes.error)
      throw mapWebSupabaseError('Could not load latest weight.', latestWeightRes.error);

    const foodLogs = (foodRes.data ?? []) as FoodLog[];
    const waterLogs = (waterRes.data ?? []) as WaterLog[];
    const weightLogs = (weightRes.data ?? []) as WeightLog[];
    const workoutLogs = (workoutRes.data ?? []) as WorkoutLog[];
    const burnedKcal = Number(
      workoutLogs.reduce((sum, w) => sum + Number(w.burned_kcal || 0), 0).toFixed(1),
    );
    const summary = summarizeDailyTracker({
      dailyKcalGoal,
      foodLogs,
      burnedKcal,
      waterLogs,
    });
    const latestWeightKg = latestWeightRes.data
      ? Number((latestWeightRes.data as { weight_kg: number }).weight_kg)
      : null;

    return {
      foodLogs,
      waterLogs,
      weightLogs,
      workoutLogs,
      burnedKcal,
      latestWeightKg,
      summary,
    };
  } catch (error) {
    throw mapWebSupabaseError('Could not load daily logs.', error);
  }
}

export async function searchWebFoods(query: string): Promise<FoodItem[]> {
  const normalized = normalizeFoodSearchQuery(query);
  if (normalized.length < 2) {
    return [];
  }

  try {
    const supabase = getWebSupabaseClient();
    const { data, error } = await supabase
      .from('foods')
      .select('*')
      .ilike('normalized_name', `%${normalized}%`)
      .order('is_outlier', { ascending: true })
      .order('name', { ascending: true })
      .limit(20);

    if (error) {
      throw mapWebSupabaseError('Could not search foods.', error);
    }

    return (data ?? []) as FoodItem[];
  } catch (error) {
    throw mapWebSupabaseError('Could not search foods.', error);
  }
}

export async function createWebFoodLog(input: FoodLogCreateInput): Promise<FoodLog> {
  try {
    const supabase = getWebSupabaseClient();
    const { data, error } = await supabase.from('food_logs').insert(input).select('*').single();

    if (error || !data) {
      throw mapWebSupabaseError('Could not add food log.', error);
    }

    return data as FoodLog;
  } catch (error) {
    throw mapWebSupabaseError('Could not add food log.', error);
  }
}

export async function updateWebFoodLog(
  id: string,
  userId: string,
  updates: {
    meal_type: MealType;
    quantity: number;
    kcal: number;
    protein: number;
    carbs: number;
    fat: number;
    serving: string;
  },
): Promise<FoodLog> {
  try {
    const supabase = getWebSupabaseClient();
    const { data, error } = await supabase
      .from('food_logs')
      .update(updates)
      .eq('id', id)
      .eq('user_id', userId)
      .select('*')
      .single();

    if (error || !data) {
      throw mapWebSupabaseError('Could not update food log.', error);
    }

    return data as FoodLog;
  } catch (error) {
    throw mapWebSupabaseError('Could not update food log.', error);
  }
}

export async function softDeleteWebRow(
  table: 'food_logs' | 'water_logs' | 'weight_logs' | 'workout_logs',
  id: string,
  userId: string,
): Promise<void> {
  try {
    const supabase = getWebSupabaseClient();
    const { error } = await supabase
      .from(table)
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', userId);

    if (error) {
      throw mapWebSupabaseError(`Could not remove entry from ${table}.`, error);
    }
  } catch (error) {
    throw mapWebSupabaseError(`Could not remove entry from ${table}.`, error);
  }
}

export async function createWebWaterLog(
  userId: string,
  loggedAt: string,
  amountMl: number,
): Promise<WaterLog> {
  try {
    const supabase = getWebSupabaseClient();
    const { data, error } = await supabase
      .from('water_logs')
      .insert({
        id: crypto.randomUUID(),
        user_id: userId,
        logged_at: loggedAt,
        amount_ml: amountMl,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw mapWebSupabaseError('Could not add water intake.', error);
    }

    return data as WaterLog;
  } catch (error) {
    throw mapWebSupabaseError('Could not add water intake.', error);
  }
}

export async function createWebWeightLog(
  userId: string,
  loggedAt: string,
  weightKg: number,
): Promise<WeightLog> {
  try {
    const supabase = getWebSupabaseClient();
    const { data, error } = await supabase
      .from('weight_logs')
      .insert({
        id: crypto.randomUUID(),
        user_id: userId,
        logged_at: loggedAt,
        weight_kg: weightKg,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw mapWebSupabaseError('Could not record weight entry.', error);
    }

    return data as WeightLog;
  } catch (error) {
    throw mapWebSupabaseError('Could not record weight entry.', error);
  }
}

export async function fetchWebWorkoutCatalog(query = ''): Promise<WorkoutCatalogItem[]> {
  try {
    const supabase = getWebSupabaseClient();
    let builder = supabase
      .from('workout_catalog')
      .select('*')
      .order('is_popular', { ascending: false })
      .order('name', { ascending: true })
      .limit(25);
    const cleaned = query.trim();
    if (cleaned.length >= 2) {
      builder = builder.ilike('name', `%${cleaned}%`);
    }
    const { data, error } = await builder;
    if (error) {
      throw mapWebSupabaseError('Could not load workout catalog.', error);
    }
    return (data ?? []) as WorkoutCatalogItem[];
  } catch (error) {
    throw mapWebSupabaseError('Could not load workout catalog.', error);
  }
}

export async function createWebWorkoutLog(input: WorkoutLogCreateInput): Promise<WorkoutLog> {
  try {
    const supabase = getWebSupabaseClient();
    const { data, error } = await supabase.from('workout_logs').insert(input).select('*').single();

    if (error || !data) {
      throw mapWebSupabaseError('Could not save workout log.', error);
    }

    return data as WorkoutLog;
  } catch (error) {
    throw mapWebSupabaseError('Could not save workout log.', error);
  }
}

export async function fetchWebProgressSeries(
  granularity: ProgressGranularity,
  endDateIso: string = formatIsoDateLocal(),
): Promise<ProgressSeriesPoint[]> {
  try {
    const supabase = getWebSupabaseClient();
    const { data, error } = await supabase.rpc('get_progress_series', {
      p_granularity: granularity,
      p_end_date: endDateIso,
    });

    if (error) {
      throw mapWebSupabaseError('Could not load progress chart series.', error);
    }

    interface RawRow {
      bucket_date: string;
      label: string;
      avg_weight_kg: number | string | null;
      eaten_kcal: number | string | null;
      carbs_kcal: number | string | null;
      protein_kcal: number | string | null;
      fat_kcal: number | string | null;
      burned_kcal: number | string | null;
      steps: number | string | null;
      water_ml: number | string | null;
    }

    return ((data ?? []) as RawRow[]).map((row) => ({
      bucketDate: String(row.bucket_date),
      label: String(row.label),
      avgWeightKg:
        row.avg_weight_kg !== null && row.avg_weight_kg !== undefined
          ? Number(row.avg_weight_kg)
          : null,
      eatenKcal: Number(row.eaten_kcal ?? 0),
      carbsKcal: Number(row.carbs_kcal ?? 0),
      proteinKcal: Number(row.protein_kcal ?? 0),
      fatKcal: Number(row.fat_kcal ?? 0),
      burnedKcal: Number(row.burned_kcal ?? 0),
      steps: Math.round(Number(row.steps ?? 0)),
      waterMl: Math.round(Number(row.water_ml ?? 0)),
    }));
  } catch (error) {
    throw mapWebSupabaseError('Could not load progress chart series.', error);
  }
}

export async function fetchWebProgressOverview(
  profile: Profile,
  endDateIso: string = formatIsoDateLocal(),
): Promise<ProgressOverview> {
  try {
    const supabase = getWebSupabaseClient();
    const { data, error } = await supabase.rpc('get_progress_overview', {
      p_end_date: endDateIso,
    });

    if (error) {
      throw mapWebSupabaseError('Could not load progress overview.', error);
    }

    const row = Array.isArray(data) ? data[0] : data;
    const latestWeightKg = Number(row?.latest_weight_kg ?? profile.start_weight_kg ?? 70);
    const { bmi, category } = calculateBmi(latestWeightKg, profile.height_cm);

    return {
      latestWeightKg,
      currentStreakDays: Math.round(Number(row?.current_streak_days ?? 0)),
      longestStreakDays: Math.round(Number(row?.longest_streak_days ?? 0)),
      totalLoggedDays: Math.round(Number(row?.total_logged_days ?? 0)),
      bmi,
      bmiCategory: category,
    };
  } catch (error) {
    throw mapWebSupabaseError('Could not load progress overview.', error);
  }
}

export async function fetchWebRecipes(filters: RecipeFilterOptions = {}): Promise<Recipe[]> {
  try {
    const supabase = createPublicServerSupabaseClient() ?? getWebSupabaseClient();
    let builder = supabase
      .from('recipes')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(40);

    const normalized = normalizeFoodSearchQuery(filters.query ?? '');
    if (normalized.length > 0) {
      builder = builder.ilike('normalized_name', `%${normalized}%`);
    }
    if (filters.dietTag) {
      builder = builder.contains('diet_tags', [filters.dietTag]);
    }
    if (filters.mealType) {
      builder = builder.contains('meal_types', [filters.mealType]);
    }
    if (filters.energyRange === 'under_300') {
      builder = builder.lte('kcal_per_serving', 300);
    } else if (filters.energyRange === '300_600') {
      builder = builder.gt('kcal_per_serving', 300).lte('kcal_per_serving', 600);
    } else if (filters.energyRange === 'over_600') {
      builder = builder.gt('kcal_per_serving', 600);
    }

    const { data, error } = await builder;
    if (error) {
      throw mapWebSupabaseError('Could not load recipes.', error);
    }

    return (data ?? []) as Recipe[];
  } catch (error) {
    throw mapWebSupabaseError('Could not load recipes.', error);
  }
}

export async function fetchRecipeByIdPublic(id: string): Promise<RecipeWithIngredients | null> {
  const supabase = createPublicServerSupabaseClient();
  if (!supabase) {
    return null;
  }

  try {
    const [recipeRes, ingredientsRes] = await Promise.all([
      supabase.from('recipes').select('*').eq('id', id).maybeSingle(),
      supabase
        .from('recipe_ingredients')
        .select('*')
        .eq('recipe_id', id)
        .order('sort_order', { ascending: true }),
    ]);

    if (recipeRes.error || !recipeRes.data) {
      return null;
    }

    return {
      ...(recipeRes.data as Recipe),
      ingredients: (ingredientsRes.data ?? []) as RecipeIngredient[],
    };
  } catch {
    return null;
  }
}

export async function fetchRecipeByIdClient(id: string): Promise<RecipeWithIngredients | null> {
  try {
    const supabase = getWebSupabaseClient();
    const [recipeRes, ingredientsRes] = await Promise.all([
      supabase.from('recipes').select('*').eq('id', id).maybeSingle(),
      supabase
        .from('recipe_ingredients')
        .select('*')
        .eq('recipe_id', id)
        .order('sort_order', { ascending: true }),
    ]);

    if (recipeRes.error) {
      throw mapWebSupabaseError('Could not load recipe details.', recipeRes.error);
    }
    if (!recipeRes.data) {
      return null;
    }

    return {
      ...(recipeRes.data as Recipe),
      ingredients: (ingredientsRes.data ?? []) as RecipeIngredient[],
    };
  } catch (error) {
    throw mapWebSupabaseError('Could not load recipe details.', error);
  }
}

export async function logRecipeToWebTracker(params: {
  userId: string;
  recipe: Recipe;
  servingsCount: number;
  mealType: MealType;
  dateIso?: string;
}): Promise<FoodLog> {
  const scaled = scaleRecipeNutrition(params.recipe, params.servingsCount);
  const servingLabel =
    params.servingsCount === 1 ? '1 serving' : `${params.servingsCount} servings`;

  return createWebFoodLog({
    id: crypto.randomUUID(),
    user_id: params.userId,
    food_id: null,
    recipe_id: params.recipe.id,
    logged_at: params.dateIso ?? formatIsoDateLocal(),
    meal_type: params.mealType,
    quantity: params.servingsCount,
    name: params.recipe.name,
    kcal: scaled.kcal,
    protein: scaled.protein,
    carbs: scaled.carbs,
    fat: scaled.fat,
    serving: servingLabel,
  });
}

export function getWebRecipeImageUrl(
  recipe: Pick<Recipe, 'thumb_path' | 'full_path'>,
  full = false,
): string | null {
  const path = full
    ? (recipe.full_path ?? recipe.thumb_path)
    : (recipe.thumb_path ?? recipe.full_path);
  return buildRecipeImageUrl(process.env['NEXT_PUBLIC_SUPABASE_URL'], path);
}

export async function fetchWebExportData(
  userId: string,
  profile: Profile | null,
): Promise<{ payload: UserExportPayload; csv: string; rowCount: number }> {
  try {
    const supabase = getWebSupabaseClient();
    const [foodRes, workoutRes, waterRes, weightRes] = await Promise.all([
      supabase
        .from('food_logs')
        .select('*')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .order('logged_at', { ascending: true }),
      supabase
        .from('workout_logs')
        .select('*')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .order('logged_at', { ascending: true }),
      supabase
        .from('water_logs')
        .select('*')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .order('logged_at', { ascending: true }),
      supabase
        .from('weight_logs')
        .select('*')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .order('logged_at', { ascending: true }),
    ]);

    if (foodRes.error)
      throw mapWebSupabaseError('Could not load food logs for export.', foodRes.error);
    if (workoutRes.error)
      throw mapWebSupabaseError('Could not load workout logs for export.', workoutRes.error);
    if (waterRes.error)
      throw mapWebSupabaseError('Could not load water logs for export.', waterRes.error);
    if (weightRes.error)
      throw mapWebSupabaseError('Could not load weight logs for export.', weightRes.error);

    const payload: UserExportPayload = {
      profile,
      foodLogs: (foodRes.data ?? []) as FoodLog[],
      workoutLogs: (workoutRes.data ?? []) as WorkoutLog[],
      waterLogs: (waterRes.data ?? []) as WaterLog[],
      weightLogs: (weightRes.data ?? []) as WeightLog[],
    };

    const csv = buildUserDataExportCsv(payload);
    const rowCount =
      payload.foodLogs.length +
      payload.workoutLogs.length +
      payload.waterLogs.length +
      payload.weightLogs.length;

    return { payload, csv, rowCount };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw mapWebSupabaseError('Could not export your data as CSV.', error);
  }
}

export async function fetchWebCoachAdvice(params: {
  dateIso: string;
  dailyKcalGoal: number;
  series: readonly ProgressSeriesPoint[];
  forceRefresh?: boolean;
}): Promise<CoachResponse> {
  const recent14 = params.series.slice(-14);
  const loggedDays = recent14.filter((p) => p.eatenKcal > 0);
  const divisor = Math.max(1, loggedDays.length);
  const summary = {
    dailyKcalGoal: params.dailyKcalGoal,
    daysLogged: loggedDays.length,
    avgEatenKcal: Math.round(loggedDays.reduce((s, p) => s + p.eatenKcal, 0) / divisor),
    avgProteinG: Math.round(loggedDays.reduce((s, p) => s + p.proteinKcal / 4, 0) / divisor),
    workoutCount: recent14.filter((p) => p.burnedKcal > 0).length,
    avgBurnedKcal: Math.round(
      recent14.reduce((s, p) => s + p.burnedKcal, 0) / Math.max(1, recent14.length),
    ),
  };

  try {
    const supabase = getWebSupabaseClient();
    const { data, error } = await supabase.functions.invoke('coach', {
      body: {
        dateIso: params.dateIso,
        forceRefresh: Boolean(params.forceRefresh),
        summary,
      },
    });
    if (error || !data) {
      return buildFallbackCoachResponse(summary);
    }
    return normalizeCoachResponse(data, summary);
  } catch {
    return buildFallbackCoachResponse(summary);
  }
}
