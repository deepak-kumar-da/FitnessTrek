import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { AppError, RECIPE_PAGE_SIZE, formatIsoDateLocal, type Recipe } from '@fitnesstrek/shared';
import RecipesTabScreen from '../src/app/(tabs)/recipes';
import TrackerTabScreen from '../src/app/(tabs)/tracker';
import RecipeDetailScreen from '../src/app/recipe/[id]';
import * as recipeService from '../src/lib/recipeService';
import * as supabaseModule from '../src/lib/supabase';
import * as trackerService from '../src/lib/trackerService';
import type { AuthContextValue } from '../src/providers/AuthProvider';

const mockPush = jest.fn();
const mockBack = jest.fn();
let mockRouteParams: { id?: string } = { id: 'rec-paneer' };

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack, replace: jest.fn() }),
  useLocalSearchParams: () => mockRouteParams,
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

const mockUseAuth = jest.fn<AuthContextValue, []>();

jest.mock('../src/providers/AuthProvider', () => ({
  useAuth: () => mockUseAuth(),
}));

const todayIso = formatIsoDateLocal();

const baseProfile = {
  id: 'user-1',
  gender: 'male' as const,
  height_cm: 180,
  birth_year: 1996,
  start_weight_kg: 80,
  goal_weight_kg: 75,
  target_date: '2027-06-01',
  activity_level: 'moderate' as const,
  units: 'metric' as const,
  daily_kcal_goal: 2000,
  created_at: '2026-12-03T00:00:00Z',
  updated_at: '2026-12-03T00:00:00Z',
  deleted_at: null,
};

function makeRecipe(id: string, name: string, overrides?: Partial<Recipe>): Recipe {
  return {
    id,
    name,
    normalized_name: name.toLowerCase(),
    source: 'foodcom',
    source_id: id,
    minutes: 25,
    servings: 4,
    steps: ['Prep ingredients.', 'Cook until tender.'],
    kcal_per_serving: 420,
    protein_per_serving: 28,
    carbs_per_serving: 30,
    fat_per_serving: 18,
    diet_tags: ['vegetarian', 'high-protein'],
    allergens: ['dairy'],
    meal_types: ['dinner'],
    thumb_path: null,
    full_path: null,
    created_at: '2026-12-03T00:00:00Z',
    updated_at: '2026-12-03T00:00:00Z',
    ...overrides,
  };
}

const activeClients: QueryClient[] = [];

function makeQueryClient() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 5000 },
      mutations: { retry: false },
    },
  });
  activeClients.push(client);
  return client;
}

function mockSignedInUser() {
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
}

describe('Phase 5 Recipes & Recipe Detail', () => {
  jest.setTimeout(15000);

  beforeEach(() => {
    mockRouteParams = { id: 'rec-paneer' };
    mockPush.mockReset();
    mockBack.mockReset();
  });

  afterEach(() => {
    for (const client of activeClients.splice(0)) {
      client.clear();
    }
    jest.restoreAllMocks();
    mockUseAuth.mockReset();
  });

  it('recovers from recipe list error with Retry, displays sections, and supports 20-per-page pagination & favorite toggle', async () => {
    mockSignedInUser();

    const page1 = Array.from({ length: RECIPE_PAGE_SIZE }, (_, idx) =>
      makeRecipe(`rec-${idx + 1}`, `Protein Bowl ${idx + 1}`),
    );
    const page2 = [makeRecipe('rec-21', 'Greek Lentil Salad')];

    let favoriteIds: string[] = [];

    jest.spyOn(recipeService, 'fetchRecipeSections').mockImplementation(async () => ({
      highProtein: page1.slice(0, 1),
      newThisWeek: page1.slice(1, 2),
      favoriteIds: [...favoriteIds],
    }));

    const fetchPageSpy = jest
      .spyOn(recipeService, 'fetchRecipesPage')
      .mockRejectedValueOnce(
        new AppError('Network down', {
          code: 'NETWORK_ERROR',
          userMessage: 'Connection lost. Check your network and tap Retry.',
          retryable: true,
        }),
      )
      .mockImplementation(async ({ offset = 0 }) => {
        if (offset === 0) {
          return { items: page1, nextOffset: RECIPE_PAGE_SIZE };
        }
        return { items: page2, nextOffset: null };
      });

    const toggleSpy = jest
      .spyOn(recipeService, 'toggleRecipeFavorite')
      .mockImplementation(async ({ recipeId, isCurrentlyFavorite }) => {
        favoriteIds = isCurrentlyFavorite
          ? favoriteIds.filter((id) => id !== recipeId)
          : [...favoriteIds, recipeId];
      });

    const qc = makeQueryClient();
    await render(
      <QueryClientProvider client={qc}>
        <RecipesTabScreen />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Could not load recipes')).toBeTruthy();
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => {
      expect(fetchPageSpy).toHaveBeenCalledTimes(2);
      expect(screen.getAllByText('High Protein').length).toBeGreaterThanOrEqual(2);
      expect(screen.getAllByText('New This Week').length).toBeGreaterThanOrEqual(2);
      expect(screen.getByText('20 loaded')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Open recipe Protein Bowl 1' })).toBeTruthy();
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Favorite Protein Bowl 1' }));

    await waitFor(() => {
      expect(toggleSpy).toHaveBeenCalledWith({
        userId: 'user-1',
        recipeId: 'rec-1',
        isCurrentlyFavorite: false,
      });
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Open recipe Protein Bowl 1' }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/recipe/[id]',
      params: { id: 'rec-1' },
    });
  });

  it('scales servings from 4 to 2 halving every ingredient, renders missing image placeholder, and logs recipe into Tracker', async () => {
    mockSignedInUser();

    const serverFoodLogs: Awaited<
      ReturnType<typeof trackerService.fetchDailyTrackerData>
    >['foodLogs'] = [];

    jest.spyOn(trackerService, 'fetchDailyTrackerData').mockImplementation(async () => ({
      foodLogs: [...serverFoodLogs],
      waterLogs: [],
      burnedKcal: 0,
      latestWeightLog: null,
    }));

    jest.spyOn(recipeService, 'fetchRecipeSections').mockResolvedValue({
      highProtein: [],
      newThisWeek: [],
      favoriteIds: [],
    });

    jest.spyOn(recipeService, 'fetchRecipeDetail').mockResolvedValue({
      ...makeRecipe('rec-paneer', 'High Protein Paneer Tikka', {
        servings: 4,
        kcal_per_serving: 360,
        protein_per_serving: 28,
        carbs_per_serving: 14,
        fat_per_serving: 20,
        thumb_path: null,
        full_path: null,
      }),
      ingredients: [
        {
          id: 'ing-1',
          recipe_id: 'rec-paneer',
          food_id: null,
          name: 'Paneer',
          quantity: 2,
          unit: 'cups',
          grams: 400,
          sort_order: 0,
        },
        {
          id: 'ing-2',
          recipe_id: 'rec-paneer',
          food_id: null,
          name: 'Olive Oil',
          quantity: 1,
          unit: 'tbsp',
          grams: 14,
          sort_order: 1,
        },
      ],
    });

    const createFoodSpy = jest
      .spyOn(trackerService, 'createFoodLog')
      .mockImplementation(async (input) => {
        const created = {
          ...input,
          recipe_id: input.recipe_id ?? null,
          created_at: '2026-12-03T13:00:00Z',
          updated_at: '2026-12-03T13:00:00Z',
          deleted_at: null,
        };
        serverFoodLogs.push(created);
        return created;
      });

    const qc = makeQueryClient();
    await render(
      <QueryClientProvider client={qc}>
        <TrackerTabScreen />
        <RecipeDetailScreen />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('High Protein Paneer Tikka')).toBeTruthy();
      expect(screen.getByText('No Photo')).toBeTruthy();
      expect(screen.getByLabelText('Recipe servings count')).toHaveTextContent('4 servings');
      expect(screen.getByText('2 cups Paneer (400 g)')).toBeTruthy();
      expect(screen.getByText('1 tbsp Olive Oil (14 g)')).toBeTruthy();
      expect(screen.getByLabelText('Calories eaten')).toHaveTextContent('0 kcal');
    });

    const decrementButton = screen.getByRole('button', { name: 'Decrease servings' });
    await fireEvent.press(decrementButton);
    await fireEvent.press(decrementButton);

    await waitFor(() => {
      expect(screen.getByLabelText('Recipe servings count')).toHaveTextContent('2 servings');
      expect(screen.getByText('1 cups Paneer (200 g)')).toBeTruthy();
      expect(screen.getByText('0.5 tbsp Olive Oil (7 g)')).toBeTruthy();
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Log Recipe' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Confirm Log Recipe' }));

    await waitFor(() => {
      expect(createFoodSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          recipe_id: 'rec-paneer',
          food_id: null,
          meal_type: 'dinner',
          name: 'High Protein Paneer Tikka',
          kcal: 360,
          logged_at: todayIso,
        }),
      );
      expect(screen.getByLabelText('Calories eaten')).toHaveTextContent('360 kcal');
      expect(screen.getByLabelText('Remaining calories')).toHaveTextContent('1640');
    });
  });

  it('fetchRecipesPage avoids count:exact, omits heavy steps column, and uses indexed search/sort patterns', async () => {
    const selectMock = jest.fn();
    const ilikeMock = jest.fn();
    const orderMock = jest.fn();
    const rangeMock = jest.fn(async () => ({ data: [], error: null }));

    const builder = {
      select: (...args: unknown[]) => {
        selectMock(...args);
        return builder;
      },
      ilike: (...args: unknown[]) => {
        ilikeMock(...args);
        return builder;
      },
      contains: () => builder,
      lt: () => builder,
      gte: () => builder,
      lte: () => builder,
      gt: () => builder,
      in: () => builder,
      order: (...args: unknown[]) => {
        orderMock(...args);
        return builder;
      },
      range: rangeMock,
    };

    jest.spyOn(supabaseModule, 'getSupabaseClient').mockReturnValue({
      from: () => builder,
    } as never);

    await recipeService.fetchRecipesPage({
      offset: 0,
      filters: { section: 'all', query: 'pa' },
    });

    expect(selectMock).toHaveBeenCalledTimes(1);
    const [columnsArg, optionsArg] = selectMock.mock.calls[0] as [string, unknown];
    expect(columnsArg).not.toContain('steps');
    expect(columnsArg).not.toContain('full_path');
    expect(optionsArg).toBeUndefined();
    expect(ilikeMock).toHaveBeenCalledWith('normalized_name', 'pa%');
    expect(orderMock).toHaveBeenNthCalledWith(1, 'name', { ascending: true });
    expect(orderMock).toHaveBeenNthCalledWith(2, 'id', { ascending: true });

    await recipeService.fetchRecipesPage({
      offset: 0,
      filters: { section: 'all', query: 'paneer' },
    });
    expect(ilikeMock).toHaveBeenLastCalledWith('normalized_name', '%paneer%');
  });
});
