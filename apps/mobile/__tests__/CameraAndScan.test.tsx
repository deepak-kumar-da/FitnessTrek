import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as CameraModule from 'expo-camera';
import React from 'react';
import { DataAndAccountCard } from '../src/components/settings/DataAndAccountCard';
import ScanScreen from '../src/app/scan';
import * as scanService from '../src/lib/scanService';
import * as trackerService from '../src/lib/trackerService';
import type { AuthContextValue } from '../src/providers/AuthProvider';

const mockBack = jest.fn();
const mockPush = jest.fn();
const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: mockPush, replace: mockReplace }),
  useLocalSearchParams: () => ({ date: '2026-12-03', meal: 'lunch' }),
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
  height_cm: 178,
  birth_year: 1997,
  start_weight_kg: 76,
  goal_weight_kg: 72,
  target_date: '2027-06-01',
  activity_level: 'moderate' as const,
  units: 'metric' as const,
  daily_kcal_goal: 2200,
  scan_training_consent: false,
  created_at: '2026-12-03T00:00:00Z',
  updated_at: '2026-12-03T00:00:00Z',
  deleted_at: null,
};

describe('Phase 8 Camera, Barcode, Food Recognition, and Scan Consent', () => {
  jest.setTimeout(15000);

  afterEach(() => {
    for (const c of activeClients.splice(0)) {
      c.clear();
    }
    jest.restoreAllMocks();
    mockBack.mockReset();
    mockPush.mockReset();
    mockReplace.mockReset();
    mockUseAuth.mockReset();
  });

  it('handles denied camera permission gracefully with Open Settings, Library, and Manual fallbacks', async () => {
    (CameraModule.useCameraPermissions as jest.Mock).mockReturnValueOnce([
      { granted: false, canAskAgain: false, status: 'denied' },
      jest.fn(async () => ({ granted: false, canAskAgain: false, status: 'denied' })),
    ]);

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

    const qc = makeClient();
    await render(
      <QueryClientProvider client={qc}>
        <ScanScreen />
      </QueryClientProvider>,
    );

    expect(screen.getByText('Camera Access Needed')).toBeTruthy();
    expect(screen.getByLabelText('Open Device Settings')).toBeTruthy();
    expect(screen.getByLabelText('Choose Photo from Library')).toBeTruthy();
    expect(screen.getByLabelText('Enter Barcode or Food Manually')).toBeTruthy();
  });

  it('looks up barcode without auto-logging and logs only after explicit Confirm', async () => {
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

    const lookupSpy = jest.spyOn(scanService, 'lookupFoodByBarcode').mockResolvedValue({
      found: true,
      source: 'openfoodfacts',
      cached: true,
      barcode: '737628064502',
      food: {
        id: 'food-barcode-1',
        name: 'Rice Noodles',
        normalized_name: 'rice noodles',
        source: 'openfoodfacts',
        source_id: '737628064502',
        barcode: '737628064502',
        kcal_per_100g: 360,
        protein_per_100g: 7,
        carbs_per_100g: 80,
        fat_per_100g: 1,
        default_serving_g: 50,
        serving_label: '50 g',
        is_outlier: false,
      },
    });

    const addLogSpy = jest.spyOn(trackerService, 'createFoodLog').mockResolvedValue({
      id: 'log-1',
      user_id: 'user-1',
      food_id: 'food-barcode-1',
      recipe_id: null,
      logged_at: '2026-12-03',
      meal_type: 'lunch',
      quantity: 1,
      name: 'Rice Noodles',
      kcal: 180,
      protein: 3.5,
      carbs: 40,
      fat: 0.5,
      serving: '50 g',
      created_at: '2026-12-03T00:00:00Z',
      updated_at: '2026-12-03T00:00:00Z',
      deleted_at: null,
    });

    const qc = makeClient();
    await render(
      <QueryClientProvider client={qc}>
        <ScanScreen />
      </QueryClientProvider>,
    );

    await fireEvent.press(screen.getByLabelText('Barcode mode'));
    await fireEvent.changeText(screen.getByLabelText('Enter barcode manually'), '737628064502');
    await fireEvent.press(screen.getByLabelText('Lookup barcode'));

    await waitFor(() => {
      expect(screen.getByText('Rice Noodles')).toBeTruthy();
      expect(screen.getByText('Open Food Facts (Cached)')).toBeTruthy();
    });

    expect(lookupSpy).toHaveBeenCalledWith('737628064502');
    expect(addLogSpy).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText('Confirm and log barcode food'));

    await waitFor(() => {
      expect(addLogSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Rice Noodles',
          kcal: 180,
          serving: '50 g',
        }),
      );
    });
  });

  it('displays top 3 recognized dishes with confidence and respects scan_training_consent gating', async () => {
    mockUseAuth.mockReturnValue({
      isConfigured: true,
      isLoading: false,
      session: null,
      user: { id: 'user-1', email: 'a@b.com' } as never,
      profile: { ...baseProfile, scan_training_consent: true },
      profileError: null,
      refreshProfile: jest.fn(async () => {}),
      setProfile: jest.fn(),
      signOut: jest.fn(async () => {}),
    });

    const recognizeSpy = jest.spyOn(scanService, 'recognizeFoodFromPhoto').mockResolvedValue({
      predictions: [
        {
          label: 'pizza',
          confidence: 0.84,
          foods: [
            {
              id: 'food-pizza-1',
              name: 'Cheese Pizza',
              normalized_name: 'cheese pizza',
              source: 'usda',
              source_id: 'pizza-1',
              barcode: null,
              kcal_per_100g: 266,
              protein_per_100g: 11,
              carbs_per_100g: 33,
              fat_per_100g: 10,
              default_serving_g: 150,
              serving_label: '1 slice',
              is_outlier: false,
            },
          ],
        },
        { label: 'focaccia', confidence: 0.1, foods: [] },
        { label: 'lasagna', confidence: 0.06, foods: [] },
      ],
    });

    const addLogSpy = jest.spyOn(trackerService, 'createFoodLog').mockResolvedValue({
      id: 'log-2',
      user_id: 'user-1',
      food_id: 'food-pizza-1',
      recipe_id: null,
      logged_at: '2026-12-03',
      meal_type: 'lunch',
      quantity: 1,
      name: 'Cheese Pizza',
      kcal: 399,
      protein: 16.5,
      carbs: 49.5,
      fat: 15,
      serving: '150 g',
      created_at: '2026-12-03T00:00:00Z',
      updated_at: '2026-12-03T00:00:00Z',
      deleted_at: null,
    });

    const saveScanSpy = jest
      .spyOn(scanService, 'saveConsentedScanLog')
      .mockResolvedValue('user-1/mock.jpg');

    const qc = makeClient();
    await render(
      <QueryClientProvider client={qc}>
        <ScanScreen />
      </QueryClientProvider>,
    );

    await fireEvent.press(screen.getByLabelText('Capture Food Photo'));

    await waitFor(() => {
      expect(screen.getByText('pizza')).toBeTruthy();
      expect(screen.getByText('84%')).toBeTruthy();
      expect(screen.getByText('Cheese Pizza')).toBeTruthy();
    });

    expect(recognizeSpy).toHaveBeenCalled();
    expect(addLogSpy).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText('Confirm dish and log food'));

    await waitFor(() => {
      expect(addLogSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          food_id: 'food-pizza-1',
          name: 'Cheese Pizza',
          kcal: 399,
        }),
      );
      expect(saveScanSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-1',
          predictedLabel: 'pizza',
          confirmedLabel: 'Cheese Pizza',
          confidence: 0.84,
        }),
      );
    });
  });

  it('updates scan_training_consent when toggled in Settings DataAndAccountCard', async () => {
    const consentSpy = jest.spyOn(scanService, 'updateScanTrainingConsent').mockResolvedValue(true);
    const onProfileUpdated = jest.fn();
    const qc = makeClient();

    await render(
      <QueryClientProvider client={qc}>
        <DataAndAccountCard
          userId="user-1"
          profile={baseProfile}
          onAccountDeleted={jest.fn(async () => {})}
          onProfileUpdated={onProfileUpdated}
        />
      </QueryClientProvider>,
    );

    const toggle = screen.getByLabelText('Scan training consent toggle');
    await fireEvent(toggle, 'valueChange', true);

    await waitFor(() => {
      expect(consentSpy).toHaveBeenCalledWith('user-1', true);
      expect(onProfileUpdated).toHaveBeenCalledWith(
        expect.objectContaining({ scan_training_consent: true }),
      );
    });
  });
});
