// FitnessTrek Phase 6: Edge Function to delete a user's storage files, database rows, and auth account.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const USER_STORAGE_BUCKETS = ['avatars', 'scans', 'recipe-images'];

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

  const authHeader = req.headers.get('Authorization') ?? '';
  const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();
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

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    // 1. Remove user-scoped files across storage buckets if any exist.
    for (const bucket of USER_STORAGE_BUCKETS) {
      const { data: listed } = await adminClient.storage.from(bucket).list(user.id, {
        limit: 1000,
      });
      if (listed && listed.length > 0) {
        const paths = listed.map((item) => `${user.id}/${item.name}`);
        await adminClient.storage.from(bucket).remove(paths);
      }
    }

    // 2. Delete user-owned rows across all tables.
    const userTables = [
      'food_logs',
      'water_logs',
      'weight_logs',
      'workout_logs',
      'custom_workouts',
      'favorites',
      'scan_logs',
      'coach_logs',
      'app_logs',
    ];
    for (const table of userTables) {
      const { error } = await adminClient.from(table).delete().eq('user_id', user.id);
      if (error) {
        return jsonResponse({ error: `Failed deleting ${table}: ${error.message}` }, 500);
      }
    }

    const { error: profileError } = await adminClient.from('profiles').delete().eq('id', user.id);
    if (profileError) {
      return jsonResponse({ error: `Failed deleting profile: ${profileError.message}` }, 500);
    }

    // 3. Delete Supabase Auth account permanently.
    const { error: deleteUserError } = await adminClient.auth.admin.deleteUser(user.id);
    if (deleteUserError) {
      return jsonResponse(
        { error: `Failed deleting auth account: ${deleteUserError.message}` },
        500,
      );
    }

    return jsonResponse({ deleted: true, userId: user.id }, 200);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected server failure.';
    return jsonResponse({ error: message }, 500);
  }
});
