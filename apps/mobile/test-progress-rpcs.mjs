/**
 * Live Supabase SQL function & RPC verification script against sample rows.
 *
 * Verifies:
 *   - public.get_progress_series('daily' | 'weekly' | 'monthly', p_end_date)
 *   - public.get_progress_overview(p_end_date)
 *   - public.set_updated_at() LWW trigger behavior
 *   - public.delete_my_data()
 *
 * Requires environment variables:
 *   SUPABASE_URL
 *   SUPABASE_ANON_KEY
 *   SUPABASE_SERVICE_ROLE_KEY
 *
 * Usage:
 *   node scripts/test-progress-rpcs.mjs
 *   node --env-file=data/.env --env-file=apps/mobile/.env scripts/test-progress-rpcs.mjs
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const supabaseModulePath = require.resolve('@supabase/supabase-js/dist/index.cjs', {
  paths: [
    __dirname,
    path.resolve(__dirname, '..'),
    path.resolve(__dirname, '../apps/mobile'),
    path.resolve(__dirname, '../apps/web'),
  ],
});
const { createClient } = require(supabaseModulePath);

const url = process.env['SUPABASE_URL'] ?? process.env['EXPO_PUBLIC_SUPABASE_URL'];
const anonKey = process.env['SUPABASE_ANON_KEY'] ?? process.env['EXPO_PUBLIC_SUPABASE_ANON_KEY'];
const serviceKey = process.env['SUPABASE_SERVICE_ROLE_KEY'];

if (!url || !anonKey || !serviceKey) {
  console.error(
    'Missing SUPABASE_URL, SUPABASE_ANON_KEY (or EXPO_PUBLIC_SUPABASE_ANON_KEY), or SUPABASE_SERVICE_ROLE_KEY.',
  );
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const suffix = crypto.randomUUID().slice(0, 8);
const email = `rpc-test-${suffix}@fitnesstrek.test`;
const password = `RpcTest!${suffix}99`;

let userId = null;

try {
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (created.error || !created.data.user) {
    throw new Error(`Create user failed: ${created.error?.message ?? 'unknown'}`);
  }
  userId = created.data.user.id;

  const client = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error || !signIn.data.session) {
    throw new Error(`Sign-in failed: ${signIn.error?.message ?? 'no session'}`);
  }

  // Seed profile
  const { error: profileErr } = await client.from('profiles').insert({
    id: userId,
    gender: 'male',
    height_cm: 180,
    birth_year: 1996,
    start_weight_kg: 82,
    goal_weight_kg: 76,
    target_date: '2027-06-01',
    activity_level: 'moderate',
    units: 'metric',
    daily_kcal_goal: 2200,
  });
  assert.ifError(profileErr);

  // Seed food_logs (plus one soft-deleted row that must be ignored by RPCs)
  const foodId1 = crypto.randomUUID();
  const { error: foodErr } = await client.from('food_logs').insert([
    {
      id: foodId1,
      user_id: userId,
      logged_at: '2026-12-01',
      meal_type: 'breakfast',
      quantity: 1,
      name: 'Oatmeal',
      kcal: 350,
      protein: 12,
      carbs: 60,
      fat: 7,
      serving: '1 bowl',
      updated_at: '2026-12-03T10:00:00.000Z',
      deleted_at: null,
    },
    {
      id: crypto.randomUUID(),
      user_id: userId,
      logged_at: '2026-12-02',
      meal_type: 'lunch',
      quantity: 1,
      name: 'Chicken Bowl',
      kcal: 650,
      protein: 45,
      carbs: 65,
      fat: 20,
      serving: '1 bowl',
      updated_at: '2026-12-03T10:00:00.000Z',
      deleted_at: null,
    },
    {
      id: crypto.randomUUID(),
      user_id: userId,
      logged_at: '2026-12-03',
      meal_type: 'dinner',
      quantity: 1,
      name: 'Salmon & Rice',
      kcal: 700,
      protein: 42,
      carbs: 70,
      fat: 24,
      serving: '1 plate',
      updated_at: '2026-12-03T10:00:00.000Z',
      deleted_at: null,
    },
    {
      id: crypto.randomUUID(),
      user_id: userId,
      logged_at: '2026-12-03',
      meal_type: 'snacks',
      quantity: 1,
      name: 'Deleted Snack',
      kcal: 999,
      protein: 10,
      carbs: 90,
      fat: 30,
      serving: '1 bag',
      updated_at: '2026-12-03T11:00:00.000Z',
      deleted_at: '2026-12-03T11:00:00.000Z',
    },
  ]);
  assert.ifError(foodErr);

  // Verify set_updated_at() LWW rejects stale update silently
  const { error: staleErr } = await client
    .from('food_logs')
    .update({ kcal: 111, updated_at: '2026-12-01T00:00:00.000Z' })
    .eq('id', foodId1);
  assert.ifError(staleErr);
  const { data: afterStale, error: readFoodErr } = await client
    .from('food_logs')
    .select('kcal')
    .eq('id', foodId1)
    .single();
  assert.ifError(readFoodErr);
  assert.equal(Number(afterStale.kcal), 350, 'Stale LWW update must not overwrite newer row');

  // Seed workout_logs (including steps & soft-deleted row)
  const { error: workoutErr } = await client.from('workout_logs').insert([
    {
      id: crypto.randomUUID(),
      user_id: userId,
      logged_at: '2026-12-01',
      name: 'Morning Run',
      category: 'cardio',
      met: 8.0,
      duration_minutes: 30,
      burned_kcal: 280,
      steps: 4500,
      deleted_at: null,
    },
    {
      id: crypto.randomUUID(),
      user_id: userId,
      logged_at: '2026-12-03',
      name: 'Strength Training',
      category: 'strength',
      met: 5.0,
      duration_minutes: 45,
      burned_kcal: 320,
      steps: 2500,
      deleted_at: null,
    },
    {
      id: crypto.randomUUID(),
      user_id: userId,
      logged_at: '2026-12-03',
      name: 'Deleted Workout',
      category: 'cardio',
      met: 8.0,
      duration_minutes: 60,
      burned_kcal: 999,
      steps: 9999,
      deleted_at: '2026-12-03T12:00:00.000Z',
    },
  ]);
  assert.ifError(workoutErr);

  // Seed water_logs
  const { error: waterErr } = await client.from('water_logs').insert([
    {
      id: crypto.randomUUID(),
      user_id: userId,
      logged_at: '2026-12-02',
      amount_ml: 1500,
    },
    {
      id: crypto.randomUUID(),
      user_id: userId,
      logged_at: '2026-12-03',
      amount_ml: 1250,
    },
    {
      id: crypto.randomUUID(),
      user_id: userId,
      logged_at: '2026-12-03',
      amount_ml: 5000,
      deleted_at: '2026-12-03T12:00:00.000Z',
    },
  ]);
  assert.ifError(waterErr);

  // Seed weight_logs
  const { error: weightErr } = await client.from('weight_logs').insert([
    {
      id: crypto.randomUUID(),
      user_id: userId,
      logged_at: '2026-12-01',
      weight_kg: 81.2,
    },
    {
      id: crypto.randomUUID(),
      user_id: userId,
      logged_at: '2026-12-03',
      weight_kg: 80.2,
    },
    {
      id: crypto.randomUUID(),
      user_id: userId,
      logged_at: '2026-12-03',
      weight_kg: 80.4,
    },
    {
      id: crypto.randomUUID(),
      user_id: userId,
      logged_at: '2026-12-03',
      weight_kg: 55.0,
      deleted_at: '2026-12-03T12:00:00.000Z',
    },
  ]);
  assert.ifError(weightErr);

  // 1. Test get_progress_series('daily')
  const { data: daily, error: dailyErr } = await client.rpc('get_progress_series', {
    p_granularity: 'daily',
    p_end_date: '2026-12-03',
  });
  assert.ifError(dailyErr);
  assert.equal(daily.length, 14, 'Daily series should return 14 day buckets');

  const day01 = daily.find((row) => row.bucket_date === '2026-12-01');
  const day02 = daily.find((row) => row.bucket_date === '2026-12-02');
  const day03 = daily.find((row) => row.bucket_date === '2026-12-03');
  assert.ok(day01 && day02 && day03);
  assert.equal(Number(day01.eaten_kcal), 350);
  assert.equal(Number(day01.burned_kcal), 280);
  assert.equal(Number(day01.steps), 4500);
  assert.equal(Number(day01.avg_weight_kg), 81.2);
  assert.equal(Number(day02.water_ml), 1500);
  assert.equal(Number(day03.eaten_kcal), 700);
  assert.equal(Number(day03.burned_kcal), 320);
  assert.equal(Number(day03.steps), 2500);
  assert.equal(Number(day03.water_ml), 1250);
  assert.equal(Number(day03.avg_weight_kg), 80.3);

  // 2. Test get_progress_series('weekly')
  const { data: weekly, error: weeklyErr } = await client.rpc('get_progress_series', {
    p_granularity: 'weekly',
    p_end_date: '2026-12-03',
  });
  assert.ifError(weeklyErr);
  assert.equal(weekly.length, 12, 'Weekly series should return 12 week buckets');
  const currentWeek = weekly[weekly.length - 1];
  assert.equal(Number(currentWeek.eaten_kcal), 1700);
  assert.equal(Number(currentWeek.burned_kcal), 600);
  assert.equal(Number(currentWeek.steps), 7000);
  assert.equal(Number(currentWeek.water_ml), 2750);

  // 3. Test get_progress_series('monthly')
  const { data: monthly, error: monthlyErr } = await client.rpc('get_progress_series', {
    p_granularity: 'monthly',
    p_end_date: '2026-12-03',
  });
  assert.ifError(monthlyErr);
  assert.equal(monthly.length, 12, 'Monthly series should return 12 month buckets');
  const decMonth = monthly.find((row) => row.bucket_date === '2026-12-01');
  assert.ok(decMonth);
  assert.equal(Number(decMonth.eaten_kcal), 1700);
  assert.equal(Number(decMonth.burned_kcal), 600);

  // 4. Test get_progress_overview
  const { data: overviewRows, error: overviewErr } = await client.rpc('get_progress_overview', {
    p_end_date: '2026-12-03',
  });
  assert.ifError(overviewErr);
  assert.equal(overviewRows.length, 1);
  const overview = overviewRows[0];
  assert.equal(Number(overview.current_streak_days), 3);
  assert.equal(Number(overview.longest_streak_days), 3);
  assert.equal(Number(overview.total_logged_days), 3);
  assert.ok(
    Number(overview.latest_weight_kg) === 80.2 || Number(overview.latest_weight_kg) === 80.4,
    'Latest weight must come from non-deleted 2026-12-03 row',
  );

  // 5. Test delete_my_data()
  const { error: deleteErr } = await client.rpc('delete_my_data');
  assert.ifError(deleteErr);

  const { count: remainingFoods, error: countErr } = await client
    .from('food_logs')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);
  assert.ifError(countErr);
  assert.equal(remainingFoods, 0, 'delete_my_data must delete all user food_logs');

  console.log(
    'Progress RPC verification passed: get_progress_series, get_progress_overview, set_updated_at LWW, and delete_my_data all succeeded.',
  );
} finally {
  if (userId) {
    await admin.auth.admin.deleteUser(userId);
  }
}
