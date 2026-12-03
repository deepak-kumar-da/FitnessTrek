import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { AppError } from '@fitnesstrek/shared';
import * as Notifications from 'expo-notifications';
import ProgressTabScreen from '../src/app/(tabs)/progress';
import SettingsScreen from '../src/app/settings';
import * as accountService from '../src/lib/accountService';
import * as profileService from '../src/lib/profileService';
import * as progressService from '../src/lib/progressService';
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
  daily_kcal_goal: 2300,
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

describe('Phase 6 Progress Analytics & Settings', () => {
  jest.setTimeout(15000);

  afterEach(() => {
    for (const client of activeClients.splice(0)) {
      client.clear();
    }
    jest.restoreAllMocks();
    mockUseAuth.mockReset();
  });

  it('renders BMI, streaks, all 5 charts, switches Daily/Weekly, recovers via Retry, and updates goal', async () => {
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

    const dailySeries = [
      {
        bucketDate: '2026-12-02',
        label: '12/02',
        avgWeightKg: 80.5,
        eatenKcal: 1800,
        carbsKcal: 800,
        proteinKcal: 500,
        fatKcal: 500,
        burnedKcal: 200,
        steps: 4000,
        waterMl: 1000,
      },
      {
        bucketDate: '2026-12-03',
        label: '12/03',
        avgWeightKg: 80.0,
        eatenKcal: 1900,
        carbsKcal: 850,
        proteinKcal: 550,
        fatKcal: 500,
        burnedKcal: 220,
        steps: 4500,
        waterMl: 1250,
      },
    ];

    const seriesSpy = jest
      .spyOn(progressService, 'fetchProgressSeries')
      .mockRejectedValueOnce(
        new AppError('RPC timeout', {
          code: 'NETWORK_ERROR',
          userMessage: 'Connection lost. Check your network and tap Retry.',
          retryable: true,
        }),
      )
      .mockResolvedValue(dailySeries);

    jest.spyOn(progressService, 'fetchProgressOverview').mockResolvedValue({
      latestWeightKg: 80,
      currentStreakDays: 5,
      longestStreakDays: 9,
      totalLoggedDays: 22,
      bmi: 24.7,
      bmiCategory: 'Normal',
    });

    const upsertSpy = jest.spyOn(profileService, 'upsertProfile').mockResolvedValue({
      ...baseProfile,
      goal_weight_kg: 72,
      daily_kcal_goal: 2150,
    });

    const qc = makeQueryClient();
    await render(
      <QueryClientProvider client={qc}>
        <ProgressTabScreen />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Could not load progress analytics')).toBeTruthy();
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => {
      expect(screen.getByLabelText('BMI value')).toHaveTextContent('24.7');
      expect(screen.getByText('Normal')).toBeTruthy();
      expect(screen.getByLabelText('Current streak days')).toHaveTextContent('5');
      expect(screen.getByLabelText('Longest streak days')).toHaveTextContent('9');
      expect(screen.getByLabelText('Total logged days')).toHaveTextContent('22');
      expect(screen.getByLabelText('Latest weight chart value')).toHaveTextContent(
        'Latest: 80.0 kg',
      );
      expect(screen.getByLabelText('Average calorie intake')).toHaveTextContent('Avg: 1850 kcal');
      expect(screen.getByLabelText('Total calories burned')).toHaveTextContent('Total: 420 kcal');
      expect(screen.getByLabelText('Total steps')).toHaveTextContent('Total: 8,500 steps');
      expect(screen.getByLabelText('Total water intake')).toHaveTextContent('Total: 2,250 ml');
    });

    await fireEvent.press(screen.getByRole('tab', { name: 'Weekly' }));
    await waitFor(() => {
      expect(seriesSpy).toHaveBeenCalledWith('weekly', expect.any(String));
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Edit Goal' }));
    await fireEvent.changeText(screen.getByLabelText('Edit goal weight'), '72');
    await fireEvent.press(screen.getByRole('button', { name: 'Save Goal Changes' }));

    await waitFor(() => {
      expect(upsertSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          goal_weight_kg: 72,
        }),
      );
      expect(setProfile).toHaveBeenCalled();
    });
  });

  it('schedules reminders, exports CSV, and deletes account after DELETE confirmation', async () => {
    const signOut = jest.fn(async () => {});
    mockUseAuth.mockReturnValue({
      isConfigured: true,
      isLoading: false,
      session: null,
      user: { id: 'user-1', email: 'a@b.com' } as never,
      profile: baseProfile,
      profileError: null,
      refreshProfile: jest.fn(async () => {}),
      setProfile: jest.fn(),
      signOut,
    });

    const scheduleSpy = jest.spyOn(Notifications, 'scheduleNotificationAsync');
    const exportSpy = jest.spyOn(accountService, 'exportUserDataAsCsv').mockResolvedValue({
      filename: 'fitnesstrek-export-2026-12-03.csv',
      rowCount: 12,
      csv: 'record_type,id\n',
    });
    const deleteSpy = jest.spyOn(accountService, 'deleteAccountAndAllData').mockResolvedValue();

    const qc = makeQueryClient();
    await render(
      <QueryClientProvider client={qc}>
        <SettingsScreen />
      </QueryClientProvider>,
    );

    await fireEvent(screen.getByLabelText('Toggle Meal Logging reminder'), 'valueChange', true);

    await waitFor(() => {
      expect(scheduleSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          identifier: 'fitnesstrek-reminder-meals',
          trigger: expect.objectContaining({
            type: 'daily',
            hour: 12,
            minute: 30,
          }),
        }),
      );
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Export my data as CSV' }));
    await waitFor(() => {
      expect(exportSpy).toHaveBeenCalledWith('user-1', baseProfile);
      expect(
        screen.getByText('Prepared fitnesstrek-export-2026-12-03.csv (12 log rows).'),
      ).toBeTruthy();
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Delete account and all data' }));
    await fireEvent.changeText(
      screen.getByLabelText('Type DELETE to confirm account removal'),
      'DELETE',
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Confirm Delete Account' }));

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledTimes(1);
      expect(signOut).toHaveBeenCalledTimes(1);
    });
  });
});
