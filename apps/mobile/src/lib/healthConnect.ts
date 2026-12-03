import { logger } from '@fitnesstrek/shared';
import { Platform } from 'react-native';
import type * as HealthConnectTypes from 'react-native-health-connect';
import { isHealthConnectFeatureEnabled } from './featureFlags';

export type HealthConnectSyncStatus =
  'success' | 'disabled' | 'unavailable' | 'permission_denied' | 'error';

export interface HealthConnectStepReadResult {
  status: HealthConnectSyncStatus;
  steps: number | null;
  message: string;
}

type HealthConnectModule = typeof HealthConnectTypes;

function loadHealthConnectModule(): HealthConnectModule | null {
  try {
    // Dynamic require keeps Expo Go, Web, and non-dev builds from crashing on missing native module.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-health-connect') as HealthConnectModule | undefined;
    if (!mod || typeof mod.getSdkStatus !== 'function') {
      return null;
    }
    return mod;
  } catch (error) {
    logger.warn('Health Connect native module is not available in this build', {
      reason: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

export function getDayUtcRangeFromIso(dateIso: string): { startTime: string; endTime: string } {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso);
  if (!parts) {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    return { startTime: start.toISOString(), endTime: end.toISOString() };
  }

  const year = Number(parts[1]);
  const month = Number(parts[2]) - 1;
  const day = Number(parts[3]);
  const start = new Date(year, month, day, 0, 0, 0, 0);
  const end = new Date(year, month, day, 23, 59, 59, 999);
  return { startTime: start.toISOString(), endTime: end.toISOString() };
}

export async function syncStepsFromHealthConnect(
  dateIso: string,
): Promise<HealthConnectStepReadResult> {
  if (!isHealthConnectFeatureEnabled()) {
    return {
      status: 'disabled',
      steps: null,
      message: 'Health Connect sync is behind a feature flag. Use manual step entry below.',
    };
  }

  if (Platform.OS !== 'android') {
    return {
      status: 'unavailable',
      steps: null,
      message: 'Health Connect is Android-only. Enter your daily steps manually below.',
    };
  }

  const hc = loadHealthConnectModule();
  if (!hc) {
    return {
      status: 'unavailable',
      steps: null,
      message:
        'Health Connect requires an Android dev build. Enter your daily steps manually below.',
    };
  }

  try {
    const sdkStatus = await hc.getSdkStatus();
    if (sdkStatus !== hc.SdkAvailabilityStatus.SDK_AVAILABLE) {
      const updateNeeded =
        sdkStatus === hc.SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED;
      return {
        status: 'unavailable',
        steps: null,
        message: updateNeeded
          ? 'Health Connect needs an update on this phone. Enter steps manually below.'
          : 'Health Connect is unavailable on this device. Enter steps manually below.',
      };
    }

    const initialized = await hc.initialize();
    if (!initialized) {
      return {
        status: 'unavailable',
        steps: null,
        message: 'Could not initialize Health Connect. Enter steps manually below.',
      };
    }

    const existingPermissions = await hc.getGrantedPermissions();
    let hasStepsPermission = existingPermissions.some(
      (perm) =>
        'recordType' in perm &&
        perm.recordType === 'Steps' &&
        'accessType' in perm &&
        perm.accessType === 'read',
    );

    if (!hasStepsPermission) {
      const granted = await hc.requestPermission([{ accessType: 'read', recordType: 'Steps' }]);
      hasStepsPermission = granted.some(
        (perm) =>
          'recordType' in perm &&
          perm.recordType === 'Steps' &&
          'accessType' in perm &&
          perm.accessType === 'read',
      );
    }

    if (!hasStepsPermission) {
      return {
        status: 'permission_denied',
        steps: null,
        message:
          'Steps permission was denied. Your workouts still work normally, and you can enter steps manually below.',
      };
    }

    const { startTime, endTime } = getDayUtcRangeFromIso(dateIso);
    const aggregated = await hc.aggregateRecord({
      recordType: 'Steps',
      timeRangeFilter: {
        operator: 'between',
        startTime,
        endTime,
      },
    });

    const totalSteps = Math.max(0, Math.round(Number(aggregated.COUNT_TOTAL ?? 0)));
    return {
      status: 'success',
      steps: totalSteps,
      message: `Synced ${totalSteps.toLocaleString()} steps from Health Connect.`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/permission|denied|security|cancel/i.test(message)) {
      logger.warn('Health Connect steps permission denied', { message });
      return {
        status: 'permission_denied',
        steps: null,
        message: 'Health Connect permission denied. Enter steps manually below.',
      };
    }

    logger.error('Failed to sync steps from Health Connect', error);
    return {
      status: 'error',
      steps: null,
      message: 'Could not sync Health Connect steps. Enter steps manually below.',
    };
  }
}

export function openHealthConnectSettingsSafely(): boolean {
  if (!isHealthConnectFeatureEnabled() || Platform.OS !== 'android') {
    return false;
  }
  const hc = loadHealthConnectModule();
  if (!hc) {
    return false;
  }
  try {
    hc.openHealthConnectSettings();
    return true;
  } catch (error) {
    logger.warn('Could not open Health Connect settings', {
      reason: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}
