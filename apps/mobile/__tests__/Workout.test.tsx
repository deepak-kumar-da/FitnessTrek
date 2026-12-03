import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Platform } from 'react-native';
import { AppError, formatIsoDateLocal } from '@fitnesstrek/shared';
import * as HealthConnect from 'react-native-health-connect';
import TrackerTabScreen from '../src/app/(tabs)/tracker';
import WorkoutTabScreen from '../src/app/(tabs)/workout';
import * as trackerService from '../src/lib/trackerService';
import * as workoutService from '../src/lib/workoutService';
import type { AuthContextValue } from '../src/providers/AuthProvider';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({}),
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

describe('Phase 4 Workouts & Health Connect', () => {
  jest.setTimeout(15000);

  const originalPlatformOs = Platform.OS;
  const originalFlag = process.env.EXPO_PUBLIC_ENABLE_HEALTH_CONNECT;

  beforeEach(() => {
    mockPush.mockReset();
    process.env.EXPO_PUBLIC_ENABLE_HEALTH_CONNECT = 'false';
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalPlatformOs, configurable: true });
    process.env.EXPO_PUBLIC_ENABLE_HEALTH_CONNECT = originalFlag;
    for (const client of activeClients.splice(0)) {
      client.clear();
    }
    jest.restoreAllMocks();
    mockUseAuth.mockReset();
  });

  it('logging 30 min of running computes MET x weight x hours and updates Tracker remaining kcal', async () => {
    mockSignedInUser();

    let serverBurnedKcal = 0;
    const serverDashboard: workoutService.WorkoutDashboardData = {
      dayLogs: [],
      historyLogs: [],
      customWorkouts: [],
      latestWeightKg: 80,
    };

    jest.spyOn(trackerService, 'fetchDailyTrackerData').mockImplementation(async () => ({
      foodLogs: [
        {
          id: 'food-1',
          user_id: 'user-1',
          food_id: 'f-1',
          recipe_id: null,
          logged_at: todayIso,
          meal_type: 'breakfast',
          quantity: 1,
          name: 'Oats Bowl',
          kcal: 300,
          protein: 12,
          carbs: 50,
          fat: 6,
          serving: '80 g',
          created_at: '2026-12-03T08:00:00Z',
          updated_at: '2026-12-03T08:00:00Z',
          deleted_at: null,
        },
      ],
      waterLogs: [],
      burnedKcal: serverBurnedKcal,
      latestWeightLog: null,
    }));

    jest.spyOn(workoutService, 'fetchWorkoutCatalog').mockResolvedValue([
      {
        id: 'cat-run',
        name: 'Running, 6 mph (10 min/mile)',
        category: 'Running',
        met: 9.8,
        is_popular: true,
        created_at: '2026-12-03T00:00:00Z',
        updated_at: '2026-12-03T00:00:00Z',
      },
    ]);

    jest.spyOn(workoutService, 'fetchWorkoutDashboardData').mockImplementation(async () => ({
      ...serverDashboard,
      dayLogs: [...serverDashboard.dayLogs],
      historyLogs: [...serverDashboard.historyLogs],
    }));

    const createLogSpy = jest
      .spyOn(workoutService, 'createWorkoutLog')
      .mockImplementation(async (input) => {
        serverBurnedKcal += input.burned_kcal;
        const created = {
          ...input,
          steps: input.steps ?? null,
          created_at: '2026-12-03T09:00:00Z',
          updated_at: '2026-12-03T09:00:00Z',
          deleted_at: null,
        };
        serverDashboard.dayLogs.unshift(created);
        serverDashboard.historyLogs.unshift(created);
        return created;
      });

    const qc = makeQueryClient();

    await render(
      <QueryClientProvider client={qc}>
        <TrackerTabScreen />
        <WorkoutTabScreen />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      // Initial Tracker: 2000 goal - 300 eaten + 0 burned = 1700 remaining
      expect(screen.getByLabelText('Remaining calories')).toHaveTextContent('1700');
      expect(screen.getByText('Running, 6 mph (10 min/mile)')).toBeTruthy();
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Log Running, 6 mph (10 min/mile)' }));

    await waitFor(() => {
      // 9.8 MET * 80 kg * 0.5 hr = 392 kcal
      expect(screen.getByLabelText('Estimated calories burned')).toHaveTextContent('392 kcal');
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Confirm Log Workout' }));

    await waitFor(() => {
      expect(createLogSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Running, 6 mph (10 min/mile)',
          duration_minutes: 30,
          burned_kcal: 392,
        }),
      );
      expect(screen.getByLabelText('Daily burned calories')).toHaveTextContent('392 kcal');
      // Updated Tracker: 2000 goal - 300 eaten + 392 burned = 2092 remaining
      expect(screen.getByLabelText('Remaining calories')).toHaveTextContent('2092');
    });
  });

  it('recovers from catalog error with Retry and supports custom workout creation', async () => {
    mockSignedInUser();

    const catalogSpy = jest
      .spyOn(workoutService, 'fetchWorkoutCatalog')
      .mockRejectedValueOnce(
        new AppError('Timeout', {
          code: 'NETWORK_ERROR',
          userMessage: 'Connection lost. Check your network and tap Retry.',
          retryable: true,
        }),
      )
      .mockResolvedValue([]);

    const serverCustom: workoutService.WorkoutDashboardData['customWorkouts'] = [];
    jest.spyOn(workoutService, 'fetchWorkoutDashboardData').mockImplementation(async () => ({
      dayLogs: [],
      historyLogs: [],
      customWorkouts: [...serverCustom],
      latestWeightKg: 80,
    }));

    const createCustomSpy = jest
      .spyOn(workoutService, 'createCustomWorkout')
      .mockImplementation(async (input) => {
        const created = {
          ...input,
          created_at: '2026-12-03T10:00:00Z',
          updated_at: '2026-12-03T10:00:00Z',
          deleted_at: null,
        };
        serverCustom.push(created);
        return created;
      });

    const qc = makeQueryClient();
    await render(
      <QueryClientProvider client={qc}>
        <WorkoutTabScreen />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Could not load workout catalog')).toBeTruthy();
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => {
      expect(catalogSpy).toHaveBeenCalledTimes(2);
    });

    await fireEvent.press(screen.getByRole('tab', { name: 'My Workouts' }));
    await fireEvent.press(screen.getByRole('button', { name: 'New Custom Workout' }));

    await fireEvent.changeText(screen.getByLabelText('Custom workout name'), 'Kettlebell Complex');
    await fireEvent.changeText(screen.getByLabelText('Custom workout MET value'), '7.5');
    await fireEvent.press(screen.getByRole('button', { name: 'Save Custom Workout' }));

    await waitFor(() => {
      expect(createCustomSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Kettlebell Complex',
          met: 7.5,
        }),
      );
      expect(screen.getByText('Kettlebell Complex')).toBeTruthy();
    });
  });

  it('handles Health Connect permission denied gracefully and saves manual steps fallback', async () => {
    mockSignedInUser();
    process.env.EXPO_PUBLIC_ENABLE_HEALTH_CONNECT = 'true';
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });

    jest.spyOn(HealthConnect, 'getSdkStatus').mockResolvedValue(3);
    jest.spyOn(HealthConnect, 'initialize').mockResolvedValue(true);
    jest.spyOn(HealthConnect, 'getGrantedPermissions').mockResolvedValue([]);
    jest.spyOn(HealthConnect, 'requestPermission').mockResolvedValue([]);

    jest.spyOn(workoutService, 'fetchWorkoutCatalog').mockResolvedValue([]);
    const serverDayLogs: workoutService.WorkoutDashboardData['dayLogs'] = [];
    jest.spyOn(workoutService, 'fetchWorkoutDashboardData').mockImplementation(async () => ({
      dayLogs: [...serverDayLogs],
      historyLogs: [...serverDayLogs],
      customWorkouts: [],
      latestWeightKg: 70,
    }));

    const saveStepsSpy = jest
      .spyOn(workoutService, 'upsertDailyStepsLog')
      .mockImplementation(async (input) => {
        const saved = {
          id: input.id,
          user_id: input.userId,
          workout_catalog_id: null,
          name: input.name,
          category: 'Steps',
          met: 0,
          duration_minutes: 0,
          burned_kcal: input.burnedKcal,
          steps: input.steps,
          logged_at: input.dateIso,
          created_at: '2026-12-03T11:00:00Z',
          updated_at: '2026-12-03T11:00:00Z',
          deleted_at: null,
        };
        serverDayLogs.splice(0, serverDayLogs.length, saved);
        return saved;
      });

    const qc = makeQueryClient();
    await render(
      <QueryClientProvider client={qc}>
        <WorkoutTabScreen />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Sync Health Connect Steps' })).toBeTruthy();
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Sync Health Connect Steps' }));

    await waitFor(() => {
      expect(screen.getByText(/Steps permission was denied/i)).toBeTruthy();
      expect(screen.getByText('Open Health Connect Settings')).toBeTruthy();
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Enter Steps Manually' }));
    await fireEvent.changeText(screen.getByLabelText('Manual step count input'), '7000');
    await fireEvent.press(screen.getByRole('button', { name: 'Save Manual Steps' }));

    await waitFor(() => {
      // 7000 * 0.04 * (70 / 70) = 280 kcal
      expect(saveStepsSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          steps: 7000,
          burnedKcal: 280,
          name: 'Daily Steps (Manual)',
        }),
      );
      expect(screen.getByLabelText('Daily burned calories')).toHaveTextContent('280 kcal');
    });
  });

  it('rolls back optimistic workout delete when backend fails', async () => {
    mockSignedInUser();

    jest.spyOn(workoutService, 'fetchWorkoutCatalog').mockResolvedValue([]);
    jest.spyOn(workoutService, 'fetchWorkoutDashboardData').mockResolvedValue({
      dayLogs: [
        {
          id: 'wo-existing',
          user_id: 'user-1',
          workout_catalog_id: 'cat-1',
          name: 'Hatha yoga',
          category: 'Yoga & Flexibility',
          met: 2.5,
          duration_minutes: 60,
          burned_kcal: 200,
          steps: null,
          logged_at: todayIso,
          created_at: '2026-12-03T07:00:00Z',
          updated_at: '2026-12-03T07:00:00Z',
          deleted_at: null,
        },
      ],
      historyLogs: [
        {
          id: 'wo-existing',
          user_id: 'user-1',
          workout_catalog_id: 'cat-1',
          name: 'Hatha yoga',
          category: 'Yoga & Flexibility',
          met: 2.5,
          duration_minutes: 60,
          burned_kcal: 200,
          steps: null,
          logged_at: todayIso,
          created_at: '2026-12-03T07:00:00Z',
          updated_at: '2026-12-03T07:00:00Z',
          deleted_at: null,
        },
      ],
      customWorkouts: [],
      latestWeightKg: 80,
    });

    jest.spyOn(workoutService, 'softDeleteWorkoutLog').mockRejectedValueOnce(
      new AppError('Server error', {
        code: 'SERVER_ERROR',
        userMessage: 'Delete failed on server.',
      }),
    );

    const qc = makeQueryClient();
    await render(
      <QueryClientProvider client={qc}>
        <WorkoutTabScreen />
      </QueryClientProvider>,
    );

    await fireEvent.press(screen.getByRole('tab', { name: 'History' }));

    await waitFor(() => {
      expect(screen.getByText('Hatha yoga')).toBeTruthy();
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Delete Hatha yoga' }));

    await waitFor(() => {
      expect(screen.getByText('Delete failed on server.')).toBeTruthy();
      expect(screen.getByText('Hatha yoga')).toBeTruthy();
    });
  });
});
