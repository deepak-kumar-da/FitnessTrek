import fs from 'node:fs';
import path from 'node:path';
import type { Profile, RecipeWithIngredients } from '@fitnesstrek/shared';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebAuthProvider } from '@/components/WebAuthProvider';
import { WebNav } from '@/components/WebNav';
import * as webService from '@/lib/webService';
import DashboardPage from '../dashboard/page';
import ExportPage from '../export/page';
import { generateMetadata as generateRecipeMetadata } from '../recipes/[id]/page';
import RecipesBrowserPage from '../recipes/page';

vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const sampleProfile: Profile = {
  id: 'user-web-1',
  gender: 'male',
  height_cm: 180,
  birth_year: 1995,
  start_weight_kg: 80,
  goal_weight_kg: 74,
  target_date: '2027-06-01',
  activity_level: 'moderate',
  units: 'metric',
  daily_kcal_goal: 2250,
  scan_training_consent: false,
  created_at: '2026-12-03T00:00:00Z',
  updated_at: '2026-12-03T00:00:00Z',
  deleted_at: null,
};

const sampleRecipe: RecipeWithIngredients = {
  id: 'recipe-seo-1',
  name: 'High Protein Berry Oats',
  normalized_name: 'high protein berry oats',
  source: 'fitnesstrek',
  source_id: 'r1',
  minutes: 10,
  servings: 2,
  steps: ['Simmer oats with milk.', 'Top with berries and protein yogurt.'],
  kcal_per_serving: 410,
  protein_per_serving: 32,
  carbs_per_serving: 52,
  fat_per_serving: 8,
  diet_tags: ['High Protein', 'Vegetarian'],
  allergens: ['Dairy'],
  meal_types: ['Breakfast'],
  thumb_path: 'r1/thumb.jpg',
  full_path: 'r1/full.jpg',
  created_at: '2026-12-03T00:00:00Z',
  updated_at: '2026-12-03T00:00:00Z',
  ingredients: [
    {
      id: 'ing-1',
      recipe_id: 'recipe-seo-1',
      food_id: null,
      name: 'Rolled oats',
      quantity: 100,
      unit: 'g',
      grams: 100,
      sort_order: 1,
    },
  ],
};

vi.mock('@/components/WebAuthProvider', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/components/WebAuthProvider')>();
  return {
    ...actual,
    useWebAuth: vi.fn(() => ({
      isConfigured: true,
      isLoading: false,
      session: null,
      user: { id: 'user-web-1', email: 'web@fitnesstrek.app' },
      profile: sampleProfile,
      profileError: null,
      refreshProfile: vi.fn(async () => {}),
      setProfile: vi.fn(),
      signOut: vi.fn(async () => {}),
    })),
  };
});

describe('Phase 9 Web Pages & SEO Metadata', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('never references SUPABASE_SERVICE_ROLE_KEY anywhere in apps/web/src', () => {
    const srcDir = path.resolve(__dirname, '../..');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== '__tests__') walk(full);
        } else if (/\.(ts|tsx)$/.test(entry.name)) {
          files.push(full);
        }
      }
    };
    walk(srcDir);

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const codeOnly = content.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      expect(codeOnly).not.toContain('SUPABASE_SERVICE_ROLE_KEY');
    }
  });

  it('generates SEO title, description, and OpenGraph metadata for recipe detail pages', async () => {
    vi.spyOn(webService, 'fetchRecipeByIdPublic').mockResolvedValue(sampleRecipe);

    const meta = await generateRecipeMetadata({
      params: Promise.resolve({ id: 'recipe-seo-1' }),
    });

    expect(meta.title).toBe('High Protein Berry Oats — Recipe & Nutrition');
    expect(meta.description).toContain('410 kcal');
    expect(meta.description).toContain('32g protein');
    expect(meta.openGraph?.title).toBe('High Protein Berry Oats | FitnessTrek');
  });

  it('renders responsive navigation links', () => {
    render(
      <WebAuthProvider>
        <WebNav />
      </WebAuthProvider>,
    );

    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/dashboard');
    expect(screen.getByRole('link', { name: 'Logs' })).toHaveAttribute('href', '/logs');
    expect(screen.getByRole('link', { name: 'Recipes' })).toHaveAttribute('href', '/recipes');
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');
    expect(screen.getByRole('link', { name: 'Export' })).toHaveAttribute('href', '/export');
  });

  it('renders Dashboard with today logs, calorie budget ring, and charts', async () => {
    vi.spyOn(webService, 'fetchWebDailyLogs').mockResolvedValue({
      foodLogs: [
        {
          id: 'food-1',
          user_id: 'user-web-1',
          food_id: null,
          recipe_id: null,
          logged_at: '2026-12-03',
          meal_type: 'breakfast',
          quantity: 1,
          name: 'Mobile Logged Oats',
          kcal: 350,
          protein: 14,
          carbs: 55,
          fat: 7,
          serving: '1 bowl',
          created_at: '2026-12-03T08:00:00Z',
          updated_at: '2026-12-03T08:00:00Z',
          deleted_at: null,
        },
      ],
      waterLogs: [],
      weightLogs: [],
      workoutLogs: [],
      burnedKcal: 200,
      latestWeightKg: 80,
      summary: {
        goalKcal: 2250,
        eatenKcal: 350,
        burnedKcal: 200,
        remainingKcal: 2100,
        proteinG: 14,
        carbsG: 55,
        fatG: 7,
        waterMl: 500,
        macroTargets: {
          carbsG: 225,
          proteinG: 141,
          fatG: 62,
          carbsKcal: 900,
          proteinKcal: 564,
          fatKcal: 558,
        },
        mealCalories: {
          breakfast: 350,
          lunch: 0,
          dinner: 0,
          snacks: 0,
        },
        mealBudgets: {
          breakfast: 562,
          lunch: 675,
          dinner: 675,
          snacks: 338,
        },
      },
    });
    vi.spyOn(webService, 'fetchWebProgressOverview').mockResolvedValue({
      latestWeightKg: 80,
      currentStreakDays: 4,
      longestStreakDays: 8,
      totalLoggedDays: 14,
      bmi: 24.7,
      bmiCategory: 'Normal',
    });
    vi.spyOn(webService, 'fetchWebProgressSeries').mockResolvedValue([
      {
        bucketDate: '2026-12-03',
        label: '12/03',
        avgWeightKg: 80,
        eatenKcal: 350,
        carbsKcal: 220,
        proteinKcal: 56,
        fatKcal: 63,
        burnedKcal: 200,
        steps: 4500,
        waterMl: 500,
      },
    ]);
    vi.spyOn(webService, 'fetchWebRecipes').mockResolvedValue([sampleRecipe]);
    vi.spyOn(webService, 'fetchWebCoachAdvice').mockResolvedValue({
      tips: [
        { title: 'Coach Tip 1', action: 'Keep water steady.', metricRef: 'water' },
        { title: 'Coach Tip 2', action: 'Hit protein target.', metricRef: 'protein' },
        { title: 'Coach Tip 3', action: 'Take a 20m walk.', metricRef: 'workouts' },
      ],
      disclaimer:
        'For general wellness information only — not medical or clinical nutrition advice.',
      source: 'fallback',
      cached: false,
      generatedAt: '2026-12-03T12:00:00Z',
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    });

    render(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByText('Mobile Logged Oats')).toBeTruthy();
      expect(
        screen.getByRole('img', { name: /Calorie budget ring: 2100 kcal remaining/i }),
      ).toBeTruthy();
      expect(screen.getByRole('img', { name: 'Weight trend chart' })).toBeTruthy();
      expect(screen.getByText('4 days')).toBeTruthy();
      expect(screen.getByText('AI Wellness Coach')).toBeTruthy();
      expect(screen.getByText('Recommended Recipes For Today')).toBeTruthy();
    });
  });

  it('renders recipe browser cards and CSV data export page', async () => {
    vi.spyOn(webService, 'fetchWebRecipes').mockResolvedValue([sampleRecipe]);

    render(<RecipesBrowserPage />);
    await waitFor(() => {
      expect(screen.getByText('High Protein Berry Oats')).toBeTruthy();
      expect(screen.getByRole('link', { name: /High Protein Berry Oats/i })).toHaveAttribute(
        'href',
        '/recipes/recipe-seo-1',
      );
    });

    vi.spyOn(webService, 'fetchWebExportData').mockResolvedValue({
      payload: {
        profile: sampleProfile,
        foodLogs: [],
        workoutLogs: [],
        waterLogs: [],
        weightLogs: [],
      },
      csv: 'record_type,id,date,label\nprofile,user-web-1,2027-06-01,gender:male\n',
      rowCount: 0,
    });
    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    URL.createObjectURL = vi.fn(() => 'blob:mock-csv');
    URL.revokeObjectURL = vi.fn();

    render(<ExportPage />);
    fireEvent.click(screen.getByRole('button', { name: /Download My Data/i }));

    await waitFor(() => {
      expect(screen.getByText(/Downloaded fitnesstrek-export-/)).toBeTruthy();
      expect(clickSpy).toHaveBeenCalled();
    });

    URL.createObjectURL = originalCreateObjectUrl;
    URL.revokeObjectURL = originalRevokeObjectUrl;
  });
});
