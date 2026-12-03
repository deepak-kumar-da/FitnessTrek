// FitnessTrek Phase 8: Food photo (and optional nutrition label OCR) Edge Function.
// Calls the configured hosted model endpoint, returns top-3 dish predictions with confidence,
// and attaches matching nutrition candidates from `public.foods`. Never auto-logs.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface NormalizedPrediction {
  label: string;
  confidence: number;
  foods: Record<string, unknown>[];
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function formatDishLabel(rawLabel: string): string {
  return rawLabel.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function clampConfidence(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) {
    return 0;
  }
  const normalized = num > 1 && num <= 100 ? num / 100 : num;
  return Math.max(0, Math.min(1, Math.round(normalized * 10000) / 10000));
}

function extractRawPredictions(payload: unknown): { label: string; confidence: number }[] {
  let list: unknown[] = [];

  if (Array.isArray(payload)) {
    list = payload;
  } else if (typeof payload === 'object' && payload !== null) {
    const record = payload as Record<string, unknown>;
    const candidate = record['predictions'] ?? record['results'] ?? record['dishes'] ?? [];
    if (Array.isArray(candidate)) {
      list = candidate;
    }
  }

  const parsed: { label: string; confidence: number }[] = [];
  for (const item of list) {
    if (typeof item !== 'object' || item === null) {
      continue;
    }
    const row = item as Record<string, unknown>;
    const rawLabel = row['label'] ?? row['name'] ?? row['dish'] ?? row['class'];
    if (typeof rawLabel !== 'string' || rawLabel.trim().length === 0) {
      continue;
    }
    const score = row['confidence'] ?? row['score'] ?? row['probability'] ?? row['prob'] ?? 0;
    parsed.push({
      label: formatDishLabel(rawLabel),
      confidence: clampConfidence(score),
    });
  }

  return parsed.sort((a, b) => b.confidence - a.confidence).slice(0, 3);
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  if (!supabaseUrl || !anonKey) {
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

  let body: {
    imageBase64?: unknown;
    mimeType?: unknown;
    mode?: unknown;
    imagePath?: unknown;
  } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
  }

  const mode = body.mode === 'label' ? 'label' : 'food';
  const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
  const mimeType =
    typeof body.mimeType === 'string' && body.mimeType.trim().length > 0
      ? body.mimeType.trim()
      : 'image/jpeg';

  if (!imageBase64) {
    return jsonResponse({ error: 'Missing imageBase64 payload.' }, 400);
  }

  const endpoint =
    mode === 'label'
      ? (Deno.env.get('FOOD_LABEL_OCR_ENDPOINT') ?? '').trim()
      : (Deno.env.get('FOOD_RECOGNITION_ENDPOINT') ?? '').trim();

  if (!endpoint) {
    return jsonResponse(
      {
        error:
          mode === 'label'
            ? 'Food label OCR endpoint is not configured. Enter nutrition values manually below.'
            : 'Food image recognition model endpoint is not configured yet. Search and select a dish manually.',
        code: 'MODEL_UNCONFIGURED',
      },
      503,
    );
  }

  const apiKey = (
    Deno.env.get(mode === 'label' ? 'FOOD_LABEL_OCR_API_KEY' : 'FOOD_RECOGNITION_API_KEY') ??
    Deno.env.get('FOOD_RECOGNITION_API_KEY') ??
    ''
  ).trim();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (apiKey) {
    headers['Authorization'] = apiKey.startsWith('Bearer ') ? apiKey : `Bearer ${apiKey}`;
  }

  let modelResponse: Response;
  try {
    modelResponse = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        image_base64: imageBase64,
        mime_type: mimeType,
        mode,
        top_k: 3,
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Model endpoint request timed out.';
    return jsonResponse({ error: `Could not reach image model: ${message}` }, 502);
  }

  if (!modelResponse.ok) {
    const detail = await modelResponse.text().catch(() => '');
    return jsonResponse(
      {
        error: `Image model returned status ${modelResponse.status}${detail ? `: ${detail.slice(0, 140)}` : ''}`,
      },
      502,
    );
  }

  const modelPayload = (await modelResponse.json()) as Record<string, unknown>;

  if (mode === 'label') {
    return jsonResponse({
      mode: 'label',
      extracted: modelPayload['extracted'] ?? modelPayload,
    });
  }

  const top3 = extractRawPredictions(modelPayload);
  if (top3.length === 0) {
    return jsonResponse({ mode: 'food', predictions: [] });
  }

  // Enrich top-3 dish predictions with matching foods rows from public.foods
  const enriched: NormalizedPrediction[] = await Promise.all(
    top3.map(async (pred) => {
      const term = pred.label.toLowerCase();
      const { data: foods } = await callerClient
        .from('foods')
        .select('*')
        .ilike('normalized_name', `%${term}%`)
        .order('is_outlier', { ascending: true })
        .limit(3);

      return {
        label: pred.label,
        confidence: pred.confidence,
        foods: (foods ?? []) as Record<string, unknown>[],
      };
    }),
  );

  return jsonResponse({
    mode: 'food',
    predictions: enriched,
  });
});
