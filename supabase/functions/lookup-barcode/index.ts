// FitnessTrek Phase 8: Barcode lookup Edge Function checking `foods` cache first,
// then falling back to Open Food Facts v2 and caching valid products back into `foods`.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function normalizeFoodName(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function parseServingGrams(product: Record<string, unknown>): number {
  const servingQuantity = toFiniteNumber(product['serving_quantity']);
  if (servingQuantity !== null && servingQuantity > 0 && servingQuantity <= 5000) {
    return Math.round(servingQuantity * 100) / 100;
  }

  const servingSize = typeof product['serving_size'] === 'string' ? product['serving_size'] : '';
  const unitMatch = /(\d+(?:\.\d+)?)\s*(?:g|ml)\b/i.exec(servingSize);
  if (unitMatch) {
    const parsed = Number(unitMatch[1]);
    if (Number.isFinite(parsed) && parsed > 0 && parsed <= 5000) {
      return Math.round(parsed * 100) / 100;
    }
  }
  return 100;
}

function extractPer100g(
  nutriments: Record<string, unknown>,
  keyBase: string,
  servingGrams: number,
): number {
  const direct = toFiniteNumber(nutriments[`${keyBase}_100g`]);
  if (direct !== null && direct >= 0) {
    return Math.round(direct * 100) / 100;
  }

  const perServing = toFiniteNumber(nutriments[`${keyBase}_serving`]);
  if (perServing !== null && perServing >= 0 && servingGrams > 0) {
    return Math.round(perServing * (100 / servingGrams) * 100) / 100;
  }

  return 0;
}

function extractKcalPer100g(
  nutriments: Record<string, unknown>,
  servingGrams: number,
): number | null {
  const directKcal = toFiniteNumber(nutriments['energy-kcal_100g']);
  if (directKcal !== null && directKcal >= 0) {
    return Math.round(directKcal * 100) / 100;
  }

  const energyKj100g = toFiniteNumber(nutriments['energy_100g']);
  if (energyKj100g !== null && energyKj100g >= 0) {
    return Math.round((energyKj100g / 4.184) * 100) / 100;
  }

  const perServingKcal = toFiniteNumber(nutriments['energy-kcal_serving']);
  if (perServingKcal !== null && perServingKcal >= 0 && servingGrams > 0) {
    return Math.round(perServingKcal * (100 / servingGrams) * 100) / 100;
  }

  return null;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

  if (!supabaseUrl || !serviceRoleKey || !anonKey) {
    return jsonResponse({ error: 'Server environment is misconfigured.' }, 500);
  }

  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!jwt) {
    return jsonResponse({ error: 'Missing Authorization bearer token.' }, 401);
  }

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
  });
  const {
    data: { user },
    error: userError,
  } = await callerClient.auth.getUser(jwt);
  if (userError || !user) {
    return jsonResponse({ error: 'Invalid or expired user session.' }, 401);
  }

  let body: { barcode?: unknown } = {};
  try {
    body = (await req.json()) as { barcode?: unknown };
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
  }

  const barcode = typeof body.barcode === 'string' ? body.barcode.trim() : '';
  if (!/^[0-9A-Za-z-]{4,32}$/.test(barcode)) {
    return jsonResponse({ error: 'Enter a valid barcode (4-32 characters).' }, 400);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // 1. Local Supabase catalog lookup first
  const { data: existingFood, error: lookupError } = await adminClient
    .from('foods')
    .select('*')
    .eq('barcode', barcode)
    .order('is_outlier', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (lookupError) {
    return jsonResponse({ error: `Barcode lookup failed: ${lookupError.message}` }, 500);
  }

  if (existingFood) {
    return jsonResponse({
      found: true,
      source: 'catalog',
      cached: true,
      barcode,
      food: existingFood,
    });
  }

  // 2. Fallback to Open Food Facts v2
  const offUrl =
    `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json` +
    `?fields=code,product_name,product_name_en,brands,serving_size,serving_quantity,nutriments`;

  let offResponse: Response;
  try {
    offResponse = await fetch(offUrl, {
      headers: {
        'User-Agent': 'FitnessTrek/1.0 (contact@fitnesstrek.app)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Open Food Facts request timed out.';
    return jsonResponse({ error: `Could not reach Open Food Facts: ${message}` }, 502);
  }

  if (offResponse.status === 404) {
    return jsonResponse({ found: false, source: 'openfoodfacts', cached: false, barcode });
  }

  if (!offResponse.ok) {
    return jsonResponse({ error: `Open Food Facts returned status ${offResponse.status}.` }, 502);
  }

  const offJson = (await offResponse.json()) as {
    status?: number;
    product?: Record<string, unknown>;
  };

  if (offJson.status !== 1 || !offJson.product) {
    return jsonResponse({ found: false, source: 'openfoodfacts', cached: false, barcode });
  }

  const product = offJson.product;
  const rawName = [product['product_name_en'], product['product_name'], product['brands']]
    .find((v): v is string => typeof v === 'string' && v.trim().length > 0)
    ?.trim();

  if (!rawName) {
    return jsonResponse({ found: false, source: 'openfoodfacts', cached: false, barcode });
  }

  const nutriments =
    typeof product['nutriments'] === 'object' && product['nutriments'] !== null
      ? (product['nutriments'] as Record<string, unknown>)
      : {};

  const defaultServingG = parseServingGrams(product);
  const kcalPer100g = extractKcalPer100g(nutriments, defaultServingG);
  if (kcalPer100g === null) {
    return jsonResponse({ found: false, source: 'openfoodfacts', cached: false, barcode });
  }

  const proteinPer100g = extractPer100g(nutriments, 'proteins', defaultServingG);
  const carbsPer100g = extractPer100g(nutriments, 'carbohydrates', defaultServingG);
  const fatPer100g = extractPer100g(nutriments, 'fat', defaultServingG);
  const servingLabelRaw =
    typeof product['serving_size'] === 'string' && product['serving_size'].trim().length > 0
      ? product['serving_size'].trim()
      : `${Math.round(defaultServingG)} g`;

  const brand =
    typeof product['brands'] === 'string' && product['brands'].trim().length > 0
      ? product['brands'].trim().split(',')[0]?.trim()
      : '';
  const displayName =
    brand && !rawName.toLowerCase().includes(brand.toLowerCase())
      ? `${rawName} (${brand})`
      : rawName;

  const foodPayload = {
    name: displayName.slice(0, 160),
    normalized_name: normalizeFoodName(displayName) || barcode,
    source: 'openfoodfacts',
    source_id: barcode,
    barcode,
    kcal_per_100g: kcalPer100g,
    protein_per_100g: proteinPer100g,
    carbs_per_100g: carbsPer100g,
    fat_per_100g: fatPer100g,
    default_serving_g: defaultServingG,
    serving_label: servingLabelRaw.slice(0, 80),
    is_outlier: kcalPer100g > 900,
  };

  // 3. Cache into public.foods via service role so subsequent scans hit local DB
  const { data: cachedFood, error: upsertError } = await adminClient
    .from('foods')
    .upsert(foodPayload, { onConflict: 'source,source_id' })
    .select('*')
    .single();

  if (upsertError || !cachedFood) {
    return jsonResponse({
      found: true,
      source: 'openfoodfacts',
      cached: false,
      barcode,
      food: { id: null, ...foodPayload },
    });
  }

  return jsonResponse({
    found: true,
    source: 'openfoodfacts',
    cached: true,
    barcode,
    food: cachedFood,
  });
});
