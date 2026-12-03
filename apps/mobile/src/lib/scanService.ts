import {
  AppError,
  ValidationError,
  isValidBarcode,
  logger,
  normalizeBarcodeInput,
  normalizeFoodSearchQuery,
  type BarcodeLookupResult,
  type FoodItem,
  type FoodPrediction,
  type LabelOcrExtracted,
  type Profile,
} from '@fitnesstrek/shared';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { getSupabaseClient } from './supabase';
import { mapSupabaseError } from './supabaseErrors';

const BARCODE_CACHE_PREFIX = 'fitnesstrek.barcode.cache.v1.';

function getBarcodeCacheKey(barcode: string): string {
  return `${BARCODE_CACHE_PREFIX}${barcode}`;
}

async function readCachedBarcode(barcode: string): Promise<FoodItem | null> {
  try {
    const raw = await AsyncStorage.getItem(getBarcodeCacheKey(barcode));
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as FoodItem;
  } catch {
    return null;
  }
}

async function writeCachedBarcode(barcode: string, food: FoodItem): Promise<void> {
  try {
    await AsyncStorage.setItem(getBarcodeCacheKey(barcode), JSON.stringify(food));
  } catch {
    // Non-fatal local cache write failure
  }
}

function decodeBase64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const lookup = new Int16Array(256).fill(-1);
  for (let i = 0; i < alphabet.length; i += 1) {
    lookup[alphabet.charCodeAt(i)] = i;
  }

  let validLen = clean.length;
  while (validLen > 0 && clean[validLen - 1] === '=') {
    validLen -= 1;
  }

  const outLen = Math.floor((validLen * 3) / 4);
  const bytes = new Uint8Array(outLen);
  let outIdx = 0;

  for (let i = 0; i < validLen; i += 4) {
    const c1 = lookup[clean.charCodeAt(i)] ?? 0;
    const c2 = lookup[clean.charCodeAt(i + 1)] ?? 0;
    const c3 = i + 2 < validLen ? (lookup[clean.charCodeAt(i + 2)] ?? 0) : 0;
    const c4 = i + 3 < validLen ? (lookup[clean.charCodeAt(i + 3)] ?? 0) : 0;

    bytes[outIdx++] = (c1 << 2) | (c2 >> 4);
    if (i + 2 < validLen && outIdx < outLen) {
      bytes[outIdx++] = ((c2 & 0x0f) << 4) | (c3 >> 2);
    }
    if (i + 3 < validLen && outIdx < outLen) {
      bytes[outIdx++] = ((c3 & 0x03) << 6) | c4;
    }
  }

  return bytes;
}

export async function lookupFoodByBarcode(rawBarcode: string): Promise<BarcodeLookupResult> {
  const barcode = normalizeBarcodeInput(rawBarcode);
  if (!isValidBarcode(barcode)) {
    throw new ValidationError(`Invalid barcode format: ${rawBarcode}`, {
      userMessage: 'Enter or scan a valid barcode (4-32 letters or digits).',
    });
  }

  const localCached = await readCachedBarcode(barcode);

  try {
    const supabase = getSupabaseClient();

    // 1. Check Supabase `foods` table first by indexed `barcode`.
    const { data: dbFood, error: dbErr } = await supabase
      .from('foods')
      .select('*')
      .eq('barcode', barcode)
      .order('is_outlier', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (dbErr) {
      throw mapSupabaseError('Could not check barcode in catalog.', dbErr);
    }

    if (dbFood) {
      const food = dbFood as FoodItem;
      await writeCachedBarcode(barcode, food);
      return {
        found: true,
        source: 'catalog',
        cached: true,
        barcode,
        food,
      };
    }

    // 2. Fallback to Edge Function `lookup-barcode` (Open Food Facts v2 + server-side caching).
    const { data: fnData, error: fnError } = await supabase.functions.invoke('lookup-barcode', {
      body: { barcode },
    });

    if (fnError) {
      throw mapSupabaseError('Barcode lookup failed. You can enter nutrition manually.', fnError);
    }

    const result = (fnData ?? {}) as {
      found?: boolean;
      source?: 'catalog' | 'openfoodfacts';
      cached?: boolean;
      food?: FoodItem | null;
      error?: string;
    };

    if (result.error) {
      throw new AppError(result.error, {
        code: 'SERVER_ERROR',
        userMessage: result.error,
        retryable: true,
      });
    }

    if (result.found && result.food) {
      await writeCachedBarcode(barcode, result.food);
      return {
        found: true,
        source: result.source ?? 'openfoodfacts',
        cached: Boolean(result.cached),
        barcode,
        food: result.food,
      };
    }

    return {
      found: false,
      source: 'openfoodfacts',
      cached: false,
      barcode,
      food: null,
    };
  } catch (error) {
    if (localCached) {
      logger.info('Serving barcode lookup from offline local cache', { barcode });
      return {
        found: true,
        source: 'local_cache',
        cached: true,
        barcode,
        food: localCached,
      };
    }
    throw mapSupabaseError(
      'Could not look up this barcode. Please retry or enter manually.',
      error,
    );
  }
}

export async function recognizeFoodFromPhoto(params: {
  imageBase64: string;
  mimeType?: string;
  mode?: 'food' | 'label';
}): Promise<{ predictions: FoodPrediction[]; extracted?: LabelOcrExtracted }> {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke('recognize-food', {
      body: {
        imageBase64: params.imageBase64,
        mimeType: params.mimeType ?? 'image/jpeg',
        mode: params.mode ?? 'food',
      },
    });

    if (error) {
      let detail = error instanceof Error ? error.message : 'Could not analyze food photo.';
      const maybeContext = (error as { context?: Response }).context;
      if (maybeContext && typeof maybeContext.json === 'function') {
        try {
          const errBody = (await maybeContext.clone().json()) as { error?: string };
          if (errBody?.error) {
            detail = errBody.error;
          }
        } catch {
          // ignore unreadable error body
        }
      }
      throw new AppError(detail, {
        code: 'SERVER_ERROR',
        userMessage: detail,
        retryable: true,
        cause: error,
      });
    }

    const payload = (data ?? {}) as {
      predictions?: FoodPrediction[];
      extracted?: LabelOcrExtracted;
      error?: string;
    };

    if (payload.error) {
      throw new AppError(payload.error, {
        code: 'SERVER_ERROR',
        userMessage: payload.error,
        retryable: true,
      });
    }

    return {
      predictions: payload.predictions ?? [],
      extracted: payload.extracted,
    };
  } catch (error) {
    throw mapSupabaseError(
      'Could not analyze the photo right now. You can retry or search foods manually.',
      error,
    );
  }
}

export async function searchFoodCandidatesForDish(dishLabel: string): Promise<FoodItem[]> {
  const cleaned = normalizeFoodSearchQuery(dishLabel);
  if (!cleaned) {
    return [];
  }

  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('foods')
      .select('*')
      .ilike('normalized_name', `%${cleaned}%`)
      .order('is_outlier', { ascending: true })
      .order('name', { ascending: true })
      .limit(8);

    if (error) {
      throw mapSupabaseError('Could not search dish nutrition in catalog.', error);
    }

    return (data ?? []) as FoodItem[];
  } catch (error) {
    throw mapSupabaseError('Could not search dish nutrition in catalog.', error);
  }
}

export async function updateScanTrainingConsent(
  userId: string,
  consent: boolean,
): Promise<boolean> {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('profiles')
      .update({ scan_training_consent: consent })
      .eq('id', userId)
      .select('scan_training_consent')
      .single();

    if (error || !data) {
      throw mapSupabaseError(
        'Could not update scan training consent setting.',
        error ?? new Error('Missing consent update response'),
      );
    }

    return Boolean((data as { scan_training_consent?: boolean }).scan_training_consent);
  } catch (error) {
    throw mapSupabaseError('Could not update scan training consent setting.', error);
  }
}

export async function saveConsentedScanLog(params: {
  userId: string;
  profile: Profile | null;
  imageBase64: string | null | undefined;
  predictedLabel: string | null;
  confirmedLabel: string;
  confidence: number | null;
}): Promise<string | null> {
  // Respect user privacy: never upload images or record scan_logs without explicit consent.
  if (!params.profile?.scan_training_consent || !params.userId || !params.imageBase64) {
    return null;
  }

  try {
    const supabase = getSupabaseClient();
    const imagePath = `${params.userId}/${Crypto.randomUUID()}.jpg`;
    const bytes = decodeBase64ToBytes(params.imageBase64);

    const { error: uploadErr } = await supabase.storage.from('scans').upload(imagePath, bytes, {
      contentType: 'image/jpeg',
      upsert: false,
    });

    if (uploadErr) {
      logger.warn('Could not upload consented scan image to storage', {
        error: uploadErr.message,
      });
      return null;
    }

    const { error: insertErr } = await supabase.from('scan_logs').insert({
      id: Crypto.randomUUID(),
      user_id: params.userId,
      image_path: imagePath,
      predicted_label: params.predictedLabel,
      confirmed_label: params.confirmedLabel,
      confidence: params.confidence,
    });

    if (insertErr) {
      logger.warn('Could not insert consented scan_logs row', {
        error: insertErr.message,
      });
      return null;
    }

    return imagePath;
  } catch (error) {
    logger.warn('Consented scan log capture failed gracefully', {
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}
