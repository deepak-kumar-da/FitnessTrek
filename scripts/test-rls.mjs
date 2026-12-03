/**
 * Two-user Row Level Security (RLS) verification script.
 *
 * Requires environment variables:
 *   SUPABASE_URL
 *   SUPABASE_ANON_KEY
 *   SUPABASE_SERVICE_ROLE_KEY
 *
 * Usage:
 *   node scripts/test-rls.mjs
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const url = process.env['SUPABASE_URL'];
const anonKey = process.env['SUPABASE_ANON_KEY'];
const serviceKey = process.env['SUPABASE_SERVICE_ROLE_KEY'];

if (!url || !anonKey || !serviceKey) {
  console.error('Missing SUPABASE_URL, SUPABASE_ANON_KEY, or SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const suffix = crypto.randomUUID().slice(0, 8);
const userAEmail = `rls-a-${suffix}@fitnesstrek.test`;
const userBEmail = `rls-b-${suffix}@fitnesstrek.test`;
const password = `RlsTest!${suffix}99`;

let userAId = null;
let userBId = null;

async function signInAs(email) {
  const client = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session) {
    throw new Error(`Sign-in failed for ${email}: ${error?.message ?? 'no session'}`);
  }
  return client;
}

try {
  const createdA = await admin.auth.admin.createUser({
    email: userAEmail,
    password,
    email_confirm: true,
  });
  if (createdA.error || !createdA.data.user) {
    throw new Error(`Create user A failed: ${createdA.error?.message ?? 'unknown'}`);
  }
  userAId = createdA.data.user.id;

  const createdB = await admin.auth.admin.createUser({
    email: userBEmail,
    password,
    email_confirm: true,
  });
  if (createdB.error || !createdB.data.user) {
    throw new Error(`Create user B failed: ${createdB.error?.message ?? 'unknown'}`);
  }
  userBId = createdB.data.user.id;

  const clientA = await signInAs(userAEmail);
  const clientB = await signInAs(userBEmail);

  // User B inserts their own profile and food log
  const { error: profileBErr } = await clientB.from('profiles').insert({
    id: userBId,
    gender: 'female',
    height_cm: 165,
    birth_year: 1998,
    start_weight_kg: 62,
    goal_weight_kg: 58,
    target_date: '2027-06-01',
    activity_level: 'moderate',
    units: 'metric',
    daily_kcal_goal: 1750,
  });
  assert.ifError(profileBErr);

  const logBId = crypto.randomUUID();
  const { error: foodLogBErr } = await clientB.from('food_logs').insert({
    id: logBId,
    user_id: userBId,
    logged_at: '2026-12-03',
    meal_type: 'lunch',
    quantity: 1,
    name: 'Oats',
    kcal: 300,
    protein: 10,
    carbs: 50,
    fat: 6,
    serving: '1 bowl',
  });
  assert.ifError(foodLogBErr);

  // User A cannot read User B's profile or food log
  const { data: readProfiles, error: readProfilesErr } = await clientA
    .from('profiles')
    .select('*')
    .eq('id', userBId);
  assert.ifError(readProfilesErr);
  assert.equal(readProfiles.length, 0, 'User A must not read User B profile');

  const { data: readLogs, error: readLogsErr } = await clientA
    .from('food_logs')
    .select('*')
    .eq('id', logBId);
  assert.ifError(readLogsErr);
  assert.equal(readLogs.length, 0, 'User A must not read User B food_logs');

  // User A cannot update or delete User B's rows
  const { data: updatedProfiles, error: updateErr } = await clientA
    .from('profiles')
    .update({ daily_kcal_goal: 1200 })
    .eq('id', userBId)
    .select('*');
  assert.ifError(updateErr);
  assert.equal(updatedProfiles.length, 0, 'User A must not update User B profile');

  const { error: spoofInsertErr } = await clientA.from('food_logs').insert({
    id: crypto.randomUUID(),
    user_id: userBId,
    logged_at: '2026-12-03',
    meal_type: 'snacks',
    quantity: 1,
    name: 'Spoofed',
    kcal: 100,
    protein: 1,
    carbs: 10,
    fat: 1,
    serving: '100 g',
  });
  assert.ok(spoofInsertErr, 'User A must not insert rows owned by User B');

  // Catalog tables must be read-only for authenticated users
  const { error: writeFoodErr } = await clientA.from('foods').insert({
    name: 'Unauthorized Food',
    normalized_name: 'unauthorized food',
    source: 'test',
    source_id: suffix,
    kcal_per_100g: 100,
  });
  assert.ok(writeFoodErr, 'Authenticated user must not write to foods catalog');

  console.log('RLS verification passed: User A cannot read, insert, or modify User B rows.');
} finally {
  if (userAId) {
    await admin.auth.admin.deleteUser(userAId);
  }
  if (userBId) {
    await admin.auth.admin.deleteUser(userBId);
  }
}
