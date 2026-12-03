import {
  buildFallbackCoachResponse,
  normalizeCoachResponse,
  type CoachResponse,
  type FallbackCoachInput,
  type ProgressSeriesPoint,
} from '@fitnesstrek/shared';
import { getSupabaseClient } from './supabase';

export function summarizeSeriesForCoach(params: {
  dailyKcalGoal: number;
  series: readonly ProgressSeriesPoint[];
}): FallbackCoachInput {
  const recent14 = params.series.slice(-14);
  const loggedDays = recent14.filter((p) => p.eatenKcal > 0);
  const divisor = Math.max(1, loggedDays.length);

  const totalEaten = loggedDays.reduce((s, p) => s + p.eatenKcal, 0);
  const totalProteinG = loggedDays.reduce((s, p) => s + p.proteinKcal / 4, 0);
  const totalBurned = recent14.reduce((s, p) => s + p.burnedKcal, 0);
  const workoutDays = recent14.filter((p) => p.burnedKcal > 0).length;

  return {
    dailyKcalGoal: params.dailyKcalGoal,
    daysLogged: loggedDays.length,
    avgEatenKcal: Math.round(totalEaten / divisor),
    avgProteinG: Math.round(totalProteinG / divisor),
    workoutCount: workoutDays,
    avgBurnedKcal: Math.round(totalBurned / Math.max(1, recent14.length)),
  };
}

export async function fetchAiCoachAdvice(params: {
  dateIso: string;
  forceRefresh?: boolean;
  summary: FallbackCoachInput;
}): Promise<CoachResponse> {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke('coach', {
      body: {
        dateIso: params.dateIso,
        forceRefresh: Boolean(params.forceRefresh),
        summary: params.summary,
      },
    });

    if (error || !data) {
      return buildFallbackCoachResponse(params.summary);
    }

    return normalizeCoachResponse(data, params.summary);
  } catch {
    // Graceful offline / service-down degradation: always returns schema-validated 3-tip JSON.
    return buildFallbackCoachResponse(params.summary);
  }
}
