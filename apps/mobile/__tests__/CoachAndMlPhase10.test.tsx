import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { COACH_DISCLAIMER_TEXT } from '@fitnesstrek/shared';
import ProgressTabScreen from '../src/app/(tabs)/progress';
import RecipesTabScreen from '../src/app/(tabs)/recipes';
import * as coachService from '../src/lib/coachService';
import * as progressService from '../src/lib/progressService';
import * as recipeService from '../src/lib/recipeService';
import type { AuthContextValue } from '../src/providers/AuthProvider';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({}),
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

const mockUseAuth = jest.fn<AuthContextValue, []>();
jest.mock('../src/providers/AuthProvider', () => ({
  useAuth: () => mockUseAuth(),
}));

const activeClients: QueryClient[] = [];
function makeClient() {
  const c = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 5000 }, mutations: { retry: false } },
  });
  activeClients.push(c);
  return c;
}

const baseProfile = {
  id: 'user-1',
  gender: 'male' as const,
  height_cm: 180,
  birth_year: 1995,
  start_weight_kg: 82,
  goal_weight_kg: 76,
  target_date: '2027-06-01',
  activity_level: 'moderate' as const,
  units: 'metric' as const,
  daily_kcal_goal: 2100,
  scan_training_consent: false,
  created_at: '2026-12-03T00:00:00Z',
  updated_at: '2026-12-03T00:00:00Z',
  deleted_at: null,
};

describe('Phase 10 AI Coach, Goal Weight Prediction, & Content Recommender', () => {
  jest.setTimeout(15000);

  afterEach(() => {
    for (const c of activeClients.splice(0)) {
      c.clear();
    }
    jest.restoreAllMocks();
    mockUseAuth.mockReset();
  });

  it('displays goal weight forecast date and 3 AI coach tips with medical disclaimer + graceful fallback', async () => {
    mockUseAuth.mockReturnValue({
      isConfigured: true,
      isLoading: false,
      session: null,
      user: { id: 'user-1', email: 'a@b.com' } as never,
      profile: baseProfile,
      profileError: null,
      refreshProfile: jest.fn(async () => {}),
      setProfile: jest.fn(),
      signOut: jest.fn(async () => {}),
    });

    jest.spyOn(progressService, 'fetchProgressSeries').mockResolvedValue([
      {
        bucketDate: '2026-11-19',
        label: '11/19',
        avgWeightKg: 82.0,
        eatenKcal: 1900,
        carbsKcal: 800,
        proteinKcal: 500,
        fatKcal: 600,
        burnedKcal: 250,
        steps: 5000,
        waterMl: 2000,
      },
      {
        bucketDate: '2026-11-26',
        label: '11/26',
        avgWeightKg: 81.2,
        eatenKcal: 1850,
        carbsKcal: 780,
        proteinKcal: 520,
        fatKcal: 550,
        burnedKcal: 260,
        steps: 5200,
        waterMl: 2100,
      },
      {
        bucketDate: '2026-12-03',
        label: '12/03',
        avgWeightKg: 80.5,
        eatenKcal: 1880,
        carbsKcal: 800,
        proteinKcal: 530,
        fatKcal: 550,
        burnedKcal: 280,
        steps: 5500,
        waterMl: 2200,
      },
    ]);

    jest.spyOn(progressService, 'fetchProgressOverview').mockResolvedValue({
      latestWeightKg: 80.5,
      currentStreakDays: 10,
      longestStreakDays: 12,
      totalLoggedDays: 30,
      bmi: 24.8,
      bmiCategory: 'Normal',
    });

    jest.spyOn(coachService, 'fetchAiCoachAdvice').mockResolvedValue({
      tips: [
        { title: 'Tip A', action: 'Keep meals spaced evenly.', metricRef: 'avg_eaten_kcal' },
        { title: 'Tip B', action: 'Add 25g extra protein.', metricRef: 'avg_protein_g' },
        { title: 'Tip C', action: 'Take two 25 min brisk walks.', metricRef: 'workout_frequency' },
      ],
      disclaimer: COACH_DISCLAIMER_TEXT,
      source: 'fallback',
      cached: false,
      generatedAt: '2026-12-03T12:00:00Z',
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    });

    const qc = makeClient();
    await render(
      <QueryClientProvider client={qc}>
        <ProgressTabScreen />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Estimated Goal Date')).toBeTruthy();
      expect(screen.getByLabelText('Estimated goal weight date')).not.toHaveTextContent(
        'Need more weight logs',
      );
      expect(screen.getByText('AI Wellness Coach')).toBeTruthy();
      expect(screen.getByText('1. Tip A')).toBeTruthy();
      expect(screen.getByText('2. Tip B')).toBeTruthy();
      expect(screen.getByText('3. Tip C')).toBeTruthy();
      expect(screen.getByText(COACH_DISCLAIMER_TEXT)).toBeTruthy();
    });
  });

  it('shows Recommended For Your Budget shelf on Recipes tab using content-based scoring', async () => {
    mockUseAuth.mockReturnValue({
      isConfigured: true,
      isLoading: false,
      session: null,
      user: { id: 'user-1', email: 'a@b.com' } as never,
      profile: baseProfile,
      profileError: null,
      refreshProfile: jest.fn(async () => {}),
      setProfile: jest.fn(),
      signOut: jest.fn(async () => {}),
    });

    const sample = {
      id: 'rec-fit-1',
      name: 'High Protein Quinoa Bowl',
      normalized_name: 'high protein quinoa bowl',
      source: 'fitnesstrek',
      source_id: 'q1',
      minutes: 20,
      servings: 1,
      steps: ['Cook quinoa and serve with grilled tofu.'],
      kcal_per_serving: 490,
      protein_per_serving: 38,
      carbs_per_serving: 46,
      fat_per_serving: 14,
      diet_tags: ['High Protein', 'Vegetarian'],
      allergens: [],
      meal_types: ['Dinner'],
      thumb_path: null,
      full_path: null,
      created_at: '2026-12-03T00:00:00Z',
      updated_at: '2026-12-03T00:00:00Z',
    };

    jest.spyOn(recipeService, 'fetchRecipeSections').mockResolvedValue({
      highProtein: [sample],
      newThisWeek: [sample],
      favoriteIds: [],
    });
    jest.spyOn(recipeService, 'fetchRecipesPage').mockResolvedValue({
      items: [sample],
      nextOffset: null,
    });

    const qc = makeClient();
    await render(
      <QueryClientProvider client={qc}>
        <RecipesTabScreen />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Recommended For Your Budget')).toBeTruthy();
    });
  });
});
