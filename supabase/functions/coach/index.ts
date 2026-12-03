// FitnessTrek Phase 10: AI Coach Edge Function
// Accepts a 14-day nutrition, macro, weight, and workout summary (or computes it server-side),
// caches once per day per user, enforces per-user daily rate limits, logs token usage,
// enforces non-medical disclaimer & safe >= 1200 kcal/day guardrails, and falls back deterministically.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const MIN_SAFE_KCAL = 1200;
const DAILY_RATE_LIMIT = 5;
const DISCLAIMER_TEXT =
  'For general wellness information only — not medical or clinical nutrition advice.';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface FourteenDaySummary {
  daysLogged: number;
  dailyKcalGoal: number;
  avgEatenKcal: number;
  avgProteinG: number;
  avgCarbsG: number;
  avgFatG: number;
  avgBurnedKcal: number;
  workoutCount: number;
  startWeightKg: number | null;
  latestWeightKg: number | null;
  goalWeightKg: number | null;
}

interface CoachTip {
  title: string;
  action: string;
  metricRef: string;
}

interface CoachPayload {
  tips: CoachTip[];
  disclaimer: string;
  source: 'llm' | 'fallback';
  cached: boolean;
  generatedAt: string;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function containsUnsafeLowCalorieTarget(text: string): boolean {
  const matches = text.matchAll(/\b(\d{3,4})\s*(?:kcal|calories?|cal)\b/gi);
  for (const m of matches) {
    const val = Number(m[1]);
    if (Number.isFinite(val) && val > 250 && val < MIN_SAFE_KCAL) {
      return true;
    }
  }
  return false;
}

function buildDeterministicTips(summary: FourteenDaySummary): CoachTip[] {
  const tips: CoachTip[] = [];
  const safeGoal = Math.max(MIN_SAFE_KCAL, Math.round(summary.dailyKcalGoal || 1800));
  const targetProtein = Math.round((safeGoal * 0.25) / 4);

  if (summary.daysLogged === 0) {
    tips.push({
      title: 'Start with consistent daily logs',
      action: `Log breakfast, lunch, and water for the next 3 days around your ${safeGoal} kcal budget to establish a baseline.`,
      metricRef: 'logging_consistency',
    });
  } else if (summary.avgEatenKcal > safeGoal + 200) {
    tips.push({
      title: 'Trim evening calorie surplus',
      action: `Your 14-day intake averages ${Math.round(summary.avgEatenKcal)} kcal vs your ${safeGoal} kcal goal. Swap one dense snack for fruit or yogurt.`,
      metricRef: 'avg_eaten_kcal',
    });
  } else if (summary.avgEatenKcal > 0 && summary.avgEatenKcal < MIN_SAFE_KCAL) {
    tips.push({
      title: 'Fuel enough daily energy',
      action: `Your 14-day average intake (${Math.round(summary.avgEatenKcal)} kcal) is low. Aim closer to ${safeGoal} kcal to support recovery and nutrition.`,
      metricRef: 'minimum_energy_safety',
    });
  } else {
    tips.push({
      title: 'Calorie pacing looks steady',
      action: `You averaged ${Math.round(summary.avgEatenKcal)} kcal/day across ${summary.daysLogged} logged days. Keep spacing meals evenly around ${safeGoal} kcal.`,
      metricRef: 'avg_eaten_kcal',
    });
  }

  if (summary.avgProteinG < Math.max(55, Math.round(targetProtein * 0.75))) {
    tips.push({
      title: 'Boost per-meal protein',
      action: `14-day protein averages ${Math.round(summary.avgProteinG)}g/day (target ~${targetProtein}g). Add eggs, lentils, paneer, tofu, or Greek yogurt to one meal.`,
      metricRef: 'avg_protein_g',
    });
  } else {
    tips.push({
      title: 'Maintain strong protein coverage',
      action: `You averaged ${Math.round(summary.avgProteinG)}g protein/day. Pair protein intake with fiber-rich vegetables for steady satiety.`,
      metricRef: 'avg_protein_g',
    });
  }

  if (summary.workoutCount < 4) {
    tips.push({
      title: 'Add short movement blocks',
      action: `You logged ${summary.workoutCount} workouts over 14 days (${Math.round(summary.avgBurnedKcal)} kcal burned/day). Add two 25-minute brisk walks this week.`,
      metricRef: 'workout_frequency',
    });
  } else {
    tips.push({
      title: 'Keep recovery aligned with workouts',
      action: `Great cadence with ${summary.workoutCount} sessions in 14 days. Keep hydration consistent after higher-burn days.`,
      metricRef: 'workout_frequency',
    });
  }

  return tips.slice(0, 3);
}

function validateAndSanitizeTips(
  rawCandidate: unknown,
  fallbackSummary: FourteenDaySummary,
): { tips: CoachTip[]; validFromLlm: boolean } {
  const fallback = buildDeterministicTips(fallbackSummary);
  if (!Array.isArray(rawCandidate) || rawCandidate.length === 0) {
    return { tips: fallback, validFromLlm: false };
  }

  const sanitized: CoachTip[] = [];
  for (const item of rawCandidate) {
    if (typeof item !== 'object' || item === null) continue;
    const rec = item as Record<string, unknown>;
    const title = typeof rec['title'] === 'string' ? rec['title'].trim().slice(0, 80) : '';
    const action = typeof rec['action'] === 'string' ? rec['action'].trim().slice(0, 220) : '';
    const metricRef =
      typeof rec['metricRef'] === 'string' ? rec['metricRef'].trim().slice(0, 48) : 'general';

    if (!title || !action) continue;
    if (containsUnsafeLowCalorieTarget(title) || containsUnsafeLowCalorieTarget(action)) {
      continue;
    }
    sanitized.push({ title, action, metricRef });
    if (sanitized.length === 3) break;
  }

  if (sanitized.length < 3) {
    for (const fb of fallback) {
      if (sanitized.length >= 3) break;
      if (!sanitized.some((s) => s.title === fb.title)) {
        sanitized.push(fb);
      }
    }
    return { tips: sanitized.slice(0, 3), validFromLlm: false };
  }

  return { tips: sanitized, validFromLlm: true };
}

async function computeFourteenDaySummary(
  callerClient: ReturnType<typeof createClient>,
  userId: string,
  endDateIso: string,
  bodySummary?: Partial<FourteenDaySummary>,
): Promise<FourteenDaySummary> {
  const endDate = new Date(`${endDateIso}T00:00:00Z`);
  const startDate = new Date(endDate.getTime() - 13 * 86_400_000).toISOString().slice(0, 10);

  const [profileRes, foodRes, workoutRes, weightRes] = await Promise.all([
    callerClient
      .from('profiles')
      .select('daily_kcal_goal,start_weight_kg,goal_weight_kg')
      .eq('id', userId)
      .maybeSingle(),
    callerClient
      .from('food_logs')
      .select('logged_at,kcal,protein,carbs,fat')
      .eq('user_id', userId)
      .is('deleted_at', null)
      .gte('logged_at', startDate)
      .lte('logged_at', endDateIso),
    callerClient
      .from('workout_logs')
      .select('logged_at,burned_kcal')
      .eq('user_id', userId)
      .is('deleted_at', null)
      .gte('logged_at', startDate)
      .lte('logged_at', endDateIso),
    callerClient
      .from('weight_logs')
      .select('logged_at,weight_kg')
      .eq('user_id', userId)
      .is('deleted_at', null)
      .order('logged_at', { ascending: true }),
  ]);

  const foods = (foodRes.data ?? []) as Array<{
    logged_at: string;
    kcal: number;
    protein: number;
    carbs: number;
    fat: number;
  }>;
  const workouts = (workoutRes.data ?? []) as Array<{ logged_at: string; burned_kcal: number }>;
  const weights = (weightRes.data ?? []) as Array<{ logged_at: string; weight_kg: number }>;

  const loggedDays = new Set<string>();
  let totalKcal = 0;
  let totalProtein = 0;
  let totalCarbs = 0;
  let totalFat = 0;
  for (const f of foods) {
    loggedDays.add(f.logged_at);
    totalKcal += Number(f.kcal || 0);
    totalProtein += Number(f.protein || 0);
    totalCarbs += Number(f.carbs || 0);
    totalFat += Number(f.fat || 0);
  }

  let totalBurned = 0;
  for (const w of workouts) {
    totalBurned += Number(w.burned_kcal || 0);
  }

  const dayDivisor = Math.max(1, loggedDays.size);
  const profileRow = profileRes.data as {
    daily_kcal_goal?: number;
    start_weight_kg?: number;
    goal_weight_kg?: number;
  } | null;

  return {
    daysLogged: bodySummary?.daysLogged ?? loggedDays.size,
    dailyKcalGoal: Math.max(
      MIN_SAFE_KCAL,
      Number(bodySummary?.dailyKcalGoal ?? profileRow?.daily_kcal_goal ?? 2000),
    ),
    avgEatenKcal: Number((bodySummary?.avgEatenKcal ?? totalKcal / dayDivisor).toFixed(1)),
    avgProteinG: Number((bodySummary?.avgProteinG ?? totalProtein / dayDivisor).toFixed(1)),
    avgCarbsG: Number((bodySummary?.avgCarbsG ?? totalCarbs / dayDivisor).toFixed(1)),
    avgFatG: Number((bodySummary?.avgFatG ?? totalFat / dayDivisor).toFixed(1)),
    avgBurnedKcal: Number((bodySummary?.avgBurnedKcal ?? totalBurned / 14).toFixed(1)),
    workoutCount: bodySummary?.workoutCount ?? workouts.length,
    startWeightKg:
      weights[0]?.weight_kg ?? profileRow?.start_weight_kg ?? bodySummary?.startWeightKg ?? null,
    latestWeightKg:
      weights[weights.length - 1]?.weight_kg ??
      profileRow?.start_weight_kg ??
      bodySummary?.latestWeightKg ??
      null,
    goalWeightKg: profileRow?.goal_weight_kg ?? bodySummary?.goalWeightKg ?? null,
  };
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

  let body: { dateIso?: string; forceRefresh?: boolean; summary?: Partial<FourteenDaySummary> } =
    {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = {};
  }

  const todayIso =
    typeof body.dateIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dateIso)
      ? body.dateIso
      : new Date().toISOString().slice(0, 10);

  // 1. Check daily cache & per-user rate limit in coach_logs
  const { data: existingCache } = await callerClient
    .from('coach_logs')
    .select('*')
    .eq('user_id', user.id)
    .eq('coach_date', todayIso)
    .is('deleted_at', null)
    .maybeSingle();

  if (existingCache) {
    const reqCount = Number((existingCache as { request_count?: number }).request_count ?? 1);
    const cachedPayload = (existingCache as { payload?: CoachPayload }).payload;

    if (!body.forceRefresh && cachedPayload && Array.isArray(cachedPayload.tips)) {
      return jsonResponse({
        ...cachedPayload,
        disclaimer: DISCLAIMER_TEXT,
        cached: true,
      });
    }

    if (reqCount >= DAILY_RATE_LIMIT) {
      if (cachedPayload) {
        return jsonResponse({
          ...cachedPayload,
          disclaimer: DISCLAIMER_TEXT,
          cached: true,
          rateLimited: true,
        });
      }
      return jsonResponse(
        { error: `Daily coach limit (${DAILY_RATE_LIMIT}/day) reached. Try again tomorrow.` },
        429,
      );
    }
  }

  const summary = await computeFourteenDaySummary(callerClient, user.id, todayIso, body.summary);

  let tips: CoachTip[] = buildDeterministicTips(summary);
  let source: 'llm' | 'fallback' = 'fallback';
  let modelName = 'fallback-rules-v1';
  let promptTokens = 0;
  let completionTokens = 0;
  let totalTokens = 0;

  const llmEndpoint = (Deno.env.get('COACH_LLM_ENDPOINT') ?? '').trim();
  const llmApiKey = (Deno.env.get('COACH_LLM_API_KEY') ?? '').trim();

  if (llmEndpoint) {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      if (llmApiKey) {
        headers['Authorization'] = llmApiKey.startsWith('Bearer ')
          ? llmApiKey
          : `Bearer ${llmApiKey}`;
      }

      const systemPrompt =
        'You are a supportive nutrition and fitness habit coach. Return ONLY valid JSON matching {"tips":[{"title":"string","action":"string","metricRef":"string"}]}. ' +
        'Return exactly 3 short actionable tips based strictly on the 14-day summary. NEVER suggest calorie targets below 1200 kcal/day and never give medical diagnoses.';

      const llmRes = await fetch(llmEndpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: Deno.env.get('COACH_LLM_MODEL') ?? 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: JSON.stringify(summary) },
          ],
          temperature: 0.3,
          max_tokens: 350,
        }),
        signal: AbortSignal.timeout(12000),
      });

      if (llmRes.ok) {
        const llmJson = (await llmRes.json()) as Record<string, unknown>;
        const usage = llmJson['usage'] as Record<string, unknown> | undefined;
        promptTokens = Number(usage?.['prompt_tokens'] ?? 0) || 0;
        completionTokens = Number(usage?.['completion_tokens'] ?? 0) || 0;
        totalTokens = Number(usage?.['total_tokens'] ?? promptTokens + completionTokens) || 0;
        if (typeof llmJson['model'] === 'string') {
          modelName = llmJson['model'];
        }

        let parsedBody: unknown = llmJson['tips'];
        if (!parsedBody && Array.isArray(llmJson['choices'])) {
          const msg = (llmJson['choices'][0] as { message?: { content?: string } } | undefined)
            ?.message?.content;
          if (typeof msg === 'string') {
            const parsed = JSON.parse(msg) as { tips?: unknown };
            parsedBody = parsed.tips;
          }
        }

        const validated = validateAndSanitizeTips(parsedBody, summary);
        tips = validated.tips;
        source = validated.validFromLlm ? 'llm' : 'fallback';
      }
    } catch {
      // Graceful degradation to schema-validated deterministic coach tips
      source = 'fallback';
      modelName = 'fallback-rules-v1';
    }
  }

  const finalPayload: CoachPayload = {
    tips,
    disclaimer: DISCLAIMER_TEXT,
    source,
    cached: false,
    generatedAt: new Date().toISOString(),
    usage: {
      promptTokens,
      completionTokens,
      totalTokens,
    },
  };

  const nextCount = existingCache
    ? Number((existingCache as { request_count?: number }).request_count ?? 1) + 1
    : 1;

  await callerClient.from('coach_logs').upsert(
    {
      user_id: user.id,
      coach_date: todayIso,
      request_count: nextCount,
      model: modelName,
      source,
      prompt_tokens: promptTokens,
      completion_tokens: completionTokens,
      total_tokens: totalTokens,
      payload: finalPayload,
    },
    { onConflict: 'user_id,coach_date' },
  );

  return jsonResponse(finalPayload as unknown as Record<string, unknown>);
});
