import {
  formatIsoDateLocal,
  type Profile,
  type ProgressGranularity,
  type ProgressOverview,
  type ProgressSeriesPoint,
} from '@fitnesstrek/shared';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { fetchProgressOverview, fetchProgressSeries } from '@/lib/progressService';

export const progressKeys = {
  all: ['progress'] as const,
  series: (userId: string, granularity: ProgressGranularity, endDateIso: string) =>
    ['progress', 'series', userId, granularity, endDateIso] as const,
  overview: (userId: string, endDateIso: string, weightKg: number, heightCm: number) =>
    ['progress', 'overview', userId, endDateIso, weightKg, heightCm] as const,
};

export function useProgressSeriesQuery(
  userId: string | undefined,
  granularity: ProgressGranularity,
  endDateIso: string = formatIsoDateLocal(),
): UseQueryResult<ProgressSeriesPoint[]> {
  return useQuery({
    queryKey: progressKeys.series(userId ?? 'anon', granularity, endDateIso),
    queryFn: () => fetchProgressSeries(granularity, endDateIso),
    enabled: Boolean(userId),
    staleTime: 60_000,
  });
}

export function useProgressOverviewQuery(
  userId: string | undefined,
  profile: Profile | null,
  endDateIso: string = formatIsoDateLocal(),
): UseQueryResult<ProgressOverview> {
  return useQuery({
    queryKey: progressKeys.overview(
      userId ?? 'anon',
      endDateIso,
      profile?.start_weight_kg ?? 0,
      profile?.height_cm ?? 0,
    ),
    queryFn: () => fetchProgressOverview(profile as Profile, endDateIso),
    enabled: Boolean(userId && profile),
    staleTime: 60_000,
  });
}
