import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { calculateDailyCalorieGoal } from '@fitnesstrek/shared';
import SignInScreen from '../src/app/(auth)/sign-in';
import OnboardingWizardScreen from '../src/app/(onboarding)/index';
import SettingsScreen from '../src/app/settings';
import * as profileService from '../src/lib/profileService';
import type { AuthContextValue } from '../src/providers/AuthProvider';

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), replace: jest.fn() }),
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

const mockUseAuth = jest.fn<AuthContextValue, []>();

jest.mock('../src/providers/AuthProvider', () => ({
  useAuth: () => mockUseAuth(),
}));

const mockProfile = {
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

describe('Phase 1 mobile screens', () => {
  jest.setTimeout(15000);

  afterEach(() => {
    jest.restoreAllMocks();
    mockUseAuth.mockReset();
  });

  it('validates sign-in form and calls email or Google auth', async () => {
    mockUseAuth.mockReturnValue({
      isConfigured: true,
      isLoading: false,
      session: null,
      user: null,
      profile: null,
      profileError: null,
      refreshProfile: jest.fn(async () => {}),
      setProfile: jest.fn(),
      signOut: jest.fn(async () => {}),
    });

    const signInSpy = jest.spyOn(profileService, 'signInWithEmail').mockResolvedValue(null);
    const googleSpy = jest.spyOn(profileService, 'signInWithGoogleOAuth').mockResolvedValue(null);

    await render(<SignInScreen />);

    await fireEvent.changeText(screen.getByLabelText('Email'), 'athlete@fitnesstrek.app');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'strongpass');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in with email' }));

    await waitFor(() => {
      expect(signInSpy).toHaveBeenCalledWith('athlete@fitnesstrek.app', 'strongpass');
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Continue with Google' }));
    await waitFor(() => {
      expect(googleSpy).toHaveBeenCalledTimes(1);
    });
  });

  it('walks through the onboarding wizard and saves computed profile', async () => {
    const setProfile = jest.fn();
    mockUseAuth.mockReturnValue({
      isConfigured: true,
      isLoading: false,
      session: null,
      user: { id: 'user-1', email: 'athlete@fitnesstrek.app' } as never,
      profile: null,
      profileError: null,
      refreshProfile: jest.fn(async () => {}),
      setProfile,
      signOut: jest.fn(async () => {}),
    });

    const upsertSpy = jest.spyOn(profileService, 'upsertProfile').mockResolvedValue(mockProfile);
    const weightLogSpy = jest.spyOn(profileService, 'recordInitialWeightLog').mockResolvedValue();

    await render(<OnboardingWizardScreen />);

    expect(screen.getByText('Step 1 of 3')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Birth year'), '1996');
    await fireEvent.changeText(screen.getByLabelText('Height'), '180');
    await fireEvent.press(screen.getByText('Continue'));

    expect(screen.getByText('Step 2 of 3')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Current weight'), '80');
    await fireEvent.changeText(screen.getByLabelText('Goal weight'), '75');
    await fireEvent.changeText(screen.getByLabelText('Target date'), '2027-06-01');
    await fireEvent.press(screen.getByText('Continue'));

    expect(screen.getByText('Step 3 of 3')).toBeTruthy();
    const expectedGoal = calculateDailyCalorieGoal({
      gender: 'male',
      weightKg: 80,
      goalWeightKg: 75,
      heightCm: 180,
      birthYear: 1996,
      targetDate: '2027-06-01',
      activityLevel: 'moderate',
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Finish onboarding' }));

    await waitFor(() => {
      expect(upsertSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'user-1',
          height_cm: 180,
          birth_year: 1996,
          start_weight_kg: 80,
          goal_weight_kg: 75,
          daily_kcal_goal: expectedGoal.dailyKcalGoal,
        }),
      );
      expect(weightLogSpy).toHaveBeenCalledTimes(1);
      expect(setProfile).toHaveBeenCalledWith(mockProfile);
    });
  });

  it('allows updating profile, switching units, and signing out in Settings', async () => {
    const setProfile = jest.fn();
    const signOut = jest.fn(async () => {});
    mockUseAuth.mockReturnValue({
      isConfigured: true,
      isLoading: false,
      session: null,
      user: { id: 'user-1', email: 'athlete@fitnesstrek.app' } as never,
      profile: mockProfile,
      profileError: null,
      refreshProfile: jest.fn(async () => {}),
      setProfile,
      signOut,
    });

    const upsertSpy = jest.spyOn(profileService, 'upsertProfile').mockResolvedValue({
      ...mockProfile,
      units: 'imperial',
    });

    await render(<SettingsScreen />);

    await fireEvent.press(screen.getByText('Imperial (lb / in)'));
    await fireEvent.press(screen.getByRole('button', { name: 'Save profile changes' }));

    await waitFor(() => {
      expect(upsertSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'user-1',
          units: 'imperial',
        }),
      );
      expect(setProfile).toHaveBeenCalled();
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => {
      expect(signOut).toHaveBeenCalledTimes(1);
    });
  });
});
