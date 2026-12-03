import {
  AppError,
  buildUserDataExportCsv,
  logger,
  type FoodLog,
  type Profile,
  type WaterLog,
  type WeightLog,
  type WorkoutLog,
} from '@fitnesstrek/shared';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform, Share } from 'react-native';
import { cancelAllFitnessTrekReminders } from './notifications';
import { getSupabaseClient } from './supabase';
import { mapSupabaseError } from './supabaseErrors';

export interface CsvExportResult {
  filename: string;
  rowCount: number;
  csv: string;
}

export async function exportUserDataAsCsv(
  userId: string,
  profile: Profile | null,
): Promise<CsvExportResult> {
  try {
    const supabase = getSupabaseClient();
    const [foodRes, workoutRes, waterRes, weightRes] = await Promise.all([
      supabase
        .from('food_logs')
        .select('*')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .order('logged_at', { ascending: false }),
      supabase
        .from('workout_logs')
        .select('*')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .order('logged_at', { ascending: false }),
      supabase
        .from('water_logs')
        .select('*')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .order('logged_at', { ascending: false }),
      supabase
        .from('weight_logs')
        .select('*')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .order('logged_at', { ascending: false }),
    ]);

    if (foodRes.error) {
      throw mapSupabaseError('Could not export food logs.', foodRes.error);
    }
    if (workoutRes.error) {
      throw mapSupabaseError('Could not export workout logs.', workoutRes.error);
    }
    if (waterRes.error) {
      throw mapSupabaseError('Could not export water logs.', waterRes.error);
    }
    if (weightRes.error) {
      throw mapSupabaseError('Could not export weight logs.', weightRes.error);
    }

    const foodLogs = (foodRes.data ?? []) as FoodLog[];
    const workoutLogs = (workoutRes.data ?? []) as WorkoutLog[];
    const waterLogs = (waterRes.data ?? []) as WaterLog[];
    const weightLogs = (weightRes.data ?? []) as WeightLog[];

    const csv = buildUserDataExportCsv({
      profile,
      foodLogs,
      workoutLogs,
      waterLogs,
      weightLogs,
    });

    const filename = `fitnesstrek-export-${new Date().toISOString().slice(0, 10)}.csv`;

    if (Platform.OS !== 'web' && (await Sharing.isAvailableAsync())) {
      const exportFile = new File(Paths.cache, filename);
      exportFile.create({ overwrite: true });
      await exportFile.write(csv);
      await Sharing.shareAsync(exportFile.uri, {
        mimeType: 'text/csv',
        dialogTitle: 'Export FitnessTrek Data (CSV)',
      });
    } else {
      await Share.share({
        title: filename,
        message: csv,
      });
    }

    return {
      filename,
      rowCount: foodLogs.length + workoutLogs.length + waterLogs.length + weightLogs.length,
      csv,
    };
  } catch (error) {
    throw mapSupabaseError('Could not export CSV data. Please retry.', error);
  }
}

export async function deleteAccountAndAllData(): Promise<void> {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke('delete-account');

    if (error) {
      throw mapSupabaseError('Could not delete your account. Please retry.', error);
    }

    const bodyError =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error: unknown }).error)
        : null;
    if (bodyError) {
      logger.error('Delete account Edge Function returned error', new Error(bodyError));
      throw new AppError(bodyError, {
        code: 'SERVER_ERROR',
        userMessage: 'Could not delete your account on the server. Please retry.',
        retryable: true,
      });
    }

    await cancelAllFitnessTrekReminders();
  } catch (error) {
    throw mapSupabaseError('Could not delete account and data. Please retry.', error);
  }
}
