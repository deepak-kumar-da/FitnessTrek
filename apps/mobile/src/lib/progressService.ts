import {
  calculateBmi,
  formatIsoDateLocal,
  type Profile,
  type ProgressGranularity,
  type ProgressOverview,
  type ProgressSeriesPoint,
} from '@fitnesstrek/shared';
import { getSupabaseClient } from './supabase';
import { mapSupabaseError } from './supabaseErrors';

interface RawSeriesRow {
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

interface RawOverviewRow {
  latest_weight_kg: number | string | null;
  current_streak_days: number | string | null;
  longest_streak_days: number | string | null;
  total_logged_days: number | string | null;
}

export async function fetchProgressSeries(
  granularity: ProgressGranularity,
  endDateIso: string = formatIsoDateLocal(),
): Promise<ProgressSeriesPoint[]> {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('get_progress_series', {
      p_granularity: granularity,
      p_end_date: endDateIso,
    });

    if (error) {
      throw mapSupabaseError('Could not load progress chart data.', error);
    }

    return ((data ?? []) as RawSeriesRow[]).map((row) => ({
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
    throw mapSupabaseError('Could not load progress chart data.', error);
  }
}

export async function fetchProgressOverview(
  profile: Profile,
  endDateIso: string = formatIsoDateLocal(),
): Promise<ProgressOverview> {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('get_progress_overview', {
      p_end_date: endDateIso,
    });

    if (error) {
      throw mapSupabaseError('Could not load progress summary.', error);
    }

    const row = Array.isArray(data)
      ? (data[0] as RawOverviewRow | undefined)
      : (data as RawOverviewRow | null);

    const latestWeightKg = Number(row?.latest_weight_kg ?? profile.start_weight_kg);
    const bmiResult = calculateBmi(latestWeightKg, profile.height_cm);

    return {
      latestWeightKg,
      currentStreakDays: Math.round(Number(row?.current_streak_days ?? 0)),
      longestStreakDays: Math.round(Number(row?.longest_streak_days ?? 0)),
      totalLoggedDays: Math.round(Number(row?.total_logged_days ?? 0)),
      bmi: bmiResult.bmi,
      bmiCategory: bmiResult.category,
    };
  } catch (error) {
    throw mapSupabaseError('Could not load progress summary.', error);
  }
}
