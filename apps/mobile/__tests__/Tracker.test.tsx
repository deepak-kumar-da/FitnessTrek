import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { AppError, formatIsoDateLocal } from '@fitnesstrek/shared';
import TrackerTabScreen from '../src/app/(tabs)/tracker';
import FoodSearchScreen from '../src/app/food-search';
import * as trackerService from '../src/lib/trackerService';
import type { AuthContextValue } from '../src/providers/AuthProvider';

const mockPush = jest.fn();
const mockBack = jest.fn();
let mockSearchParams: { meal?: string; date?: string } = {};

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack, replace: jest.fn() }),
  useLocalSearchParams: () => mockSearchParams,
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

const activeClients: QueryClient[] = [];

function makeQueryClient() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 1000 },
      mutations: { retry: false },
    },
  });
  activeClients.push(client);
  return client;
}

describe('Phase 3 Tracker & Food Search', () => {
  jest.setTimeout(15000);

  beforeEach(() => {
    mockSearchParams = { meal: 'breakfast', date: todayIso };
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

  it('shows error state with Retry and loads daily tracker summary', async () => {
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

    const fetchSpy = jest
      .spyOn(trackerService, 'fetchDailyTrackerData')
      .mockRejectedValueOnce(
        new AppError('Offline', {
          code: 'NETWORK_ERROR',
          userMessage: 'Connection lost. Check your network and tap Retry.',
          retryable: true,
        }),
      )
      .mockResolvedValueOnce({
        foodLogs: [
          {
            id: 'log-1',
            user_id: 'user-1',
            food_id: 'food-1',
            recipe_id: null,
            logged_at: todayIso,
            meal_type: 'breakfast',
            quantity: 1,
            name: 'Rolled Oats',
            kcal: 300,
            protein: 10,
            carbs: 52,
            fat: 5,
            serving: '80 g',
            created_at: '2026-12-03T08:00:00Z',
            updated_at: '2026-12-03T08:00:00Z',
            deleted_at: null,
          },
        ],
        waterLogs: [],
        burnedKcal: 150,
        latestWeightLog: null,
      });

    const qc = makeQueryClient();
    await render(
      <QueryClientProvider client={qc}>
        <TrackerTabScreen />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Could not load daily logs')).toBeTruthy();
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(screen.getByText('Rolled Oats')).toBeTruthy();
      expect(screen.getByLabelText('Remaining calories')).toHaveTextContent('1850');
      expect(screen.getByLabelText('Calories eaten')).toHaveTextContent('300 kcal');
    });
  });

  it('optimistically deletes a food log and rolls back if delete fails', async () => {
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

    jest.spyOn(trackerService, 'fetchDailyTrackerData').mockResolvedValue({
      foodLogs: [
        {
          id: 'log-1',
          user_id: 'user-1',
          food_id: 'food-1',
          recipe_id: null,
          logged_at: todayIso,
          meal_type: 'lunch',
          quantity: 1,
          name: 'Paneer Tikka',
          kcal: 450,
          protein: 24,
          carbs: 10,
          fat: 34,
          serving: '150 g',
          created_at: '2026-12-03T12:00:00Z',
          updated_at: '2026-12-03T12:00:00Z',
          deleted_at: null,
        },
      ],
      waterLogs: [],
      burnedKcal: 0,
      latestWeightLog: null,
    });

    let rejectDelete!: (reason?: unknown) => void;
    jest.spyOn(trackerService, 'softDeleteFoodLog').mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          rejectDelete = reject;
        }),
    );

    const qc = makeQueryClient();
    await render(
      <QueryClientProvider client={qc}>
        <TrackerTabScreen />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Paneer Tikka')).toBeTruthy();
      expect(screen.getByLabelText('Remaining calories')).toHaveTextContent('1550');
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Delete Paneer Tikka' }));

    // Optimistic delete restores 2000 kcal immediately
    await waitFor(() => {
      expect(screen.queryByText('Paneer Tikka')).toBeNull();
      expect(screen.getByLabelText('Remaining calories')).toHaveTextContent('2000');
    });

    // Server error triggers rollback + error banner
    rejectDelete(
      new AppError('Server error', {
        code: 'SERVER_ERROR',
        userMessage: 'Could not delete food log.',
        retryable: true,
      }),
    );

    await waitFor(() => {
      expect(screen.getByText('Could not delete food log.')).toBeTruthy();
      expect(screen.getByText('Paneer Tikka')).toBeTruthy();
    });
  });

  it('logs water and updates weight with goal recomputation', async () => {
    const setProfile = jest.fn();
    mockUseAuth.mockReturnValue({
      isConfigured: true,
      isLoading: false,
      session: null,
      user: { id: 'user-1', email: 'a@b.com' } as never,
      profile: baseProfile,
      profileError: null,
      refreshProfile: jest.fn(async () => {}),
      setProfile,
      signOut: jest.fn(async () => {}),
    });

    const waterLogs: Array<{
      id: string;
      user_id: string;
      logged_at: string;
      amount_ml: number;
      created_at: string;
      updated_at: string;
      deleted_at: null;
    }> = [];

    jest.spyOn(trackerService, 'fetchDailyTrackerData').mockImplementation(async () => ({
      foodLogs: [],
      waterLogs: [...waterLogs],
      burnedKcal: 0,
      latestWeightLog: null,
    }));

    jest.spyOn(trackerService, 'createWaterLog').mockImplementation(async (input) => {
      const created = {
        id: input.id,
        user_id: input.user_id,
        logged_at: input.logged_at,
        amount_ml: input.amount_ml,
        created_at: '2026-12-03T10:00:00Z',
        updated_at: '2026-12-03T10:00:00Z',
        deleted_at: null,
      };
      waterLogs.push(created);
      return created;
    });

    const weightSpy = jest.spyOn(trackerService, 'updateWeightAndRecomputeGoal').mockResolvedValue({
      weightLog: {
        id: 'wt-1',
        user_id: 'user-1',
        logged_at: todayIso,
        weight_kg: 78.5,
        created_at: '2026-12-03T10:00:00Z',
        updated_at: '2026-12-03T10:00:00Z',
        deleted_at: null,
      },
      updatedProfile: { ...baseProfile, daily_kcal_goal: 2150 },
    });

    const qc = makeQueryClient();
    await render(
      <QueryClientProvider client={qc}>
        <TrackerTabScreen />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByLabelText('Water total')).toHaveTextContent('0 ml / 2000 ml (0 glasses)');
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Add one glass of water' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Water total')).toHaveTextContent('250 ml / 2000 ml (1 glass)');
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Update Weight' }));
    await fireEvent.changeText(screen.getByLabelText('New weight in kg'), '78.5');
    await fireEvent.press(screen.getByRole('button', { name: 'Save Weight' }));

    await waitFor(() => {
      expect(weightSpy).toHaveBeenCalledWith(
        expect.objectContaining({ weightKg: 78.5, userId: 'user-1' }),
      );
      expect(setProfile).toHaveBeenCalledWith(expect.objectContaining({ daily_kcal_goal: 2150 }));
    });
  });

  it('searches foods with debounce, scales serving, and logs optimistically', async () => {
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

    const searchSpy = jest.spyOn(trackerService, 'searchFoods').mockResolvedValue([
      {
        id: 'food-paneer',
        name: 'Fresh Paneer',
        normalized_name: 'fresh paneer',
        source: 'ifct',
        source_id: 'IFCT01',
        barcode: null,
        kcal_per_100g: 265,
        protein_per_100g: 18.3,
        carbs_per_100g: 1.2,
        fat_per_100g: 20.8,
        default_serving_g: 100,
        serving_label: '100 g',
        is_outlier: false,
      },
    ]);

    const createSpy = jest.spyOn(trackerService, 'createFoodLog').mockResolvedValue({
      id: 'log-99',
      user_id: 'user-1',
      food_id: 'food-paneer',
      recipe_id: null,
      logged_at: todayIso,
      meal_type: 'breakfast',
      quantity: 2,
      name: 'Fresh Paneer',
      kcal: 530,
      protein: 36.6,
      carbs: 2.4,
      fat: 41.6,
      serving: '100 g',
      created_at: '2026-12-03T10:00:00Z',
      updated_at: '2026-12-03T10:00:00Z',
      deleted_at: null,
    });

    const qc = makeQueryClient();
    await render(
      <QueryClientProvider client={qc}>
        <FoodSearchScreen />
      </QueryClientProvider>,
    );

    await fireEvent.changeText(screen.getByLabelText('Search foods'), 'paneer');

    await waitFor(
      () => {
        expect(searchSpy).toHaveBeenCalledWith('paneer');
        expect(screen.getByText('Fresh Paneer')).toBeTruthy();
      },
      { timeout: 3000 },
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Select Fresh Paneer' }));
    await fireEvent.changeText(screen.getByLabelText('Serving quantity'), '2');
    expect(screen.getByText('530 kcal')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Log to Breakfast' }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          food_id: 'food-paneer',
          meal_type: 'breakfast',
          quantity: 2,
          kcal: 530,
        }),
      );
      expect(mockBack).toHaveBeenCalledTimes(1);
    });
  });
});
