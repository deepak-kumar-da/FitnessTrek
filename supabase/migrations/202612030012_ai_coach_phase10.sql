-- FitnessTrek Phase 10: AI Coach daily cache, per-user rate limit, and token usage logging

create table if not exists public.coach_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  coach_date date not null default current_date,
  request_count integer not null default 1 check (request_count >= 1),
  model text not null default 'fallback-rules',
  source text not null default 'fallback' check (source in ('llm', 'fallback')),
  prompt_tokens integer not null default 0 check (prompt_tokens >= 0),
  completion_tokens integer not null default 0 check (completion_tokens >= 0),
  total_tokens integer not null default 0 check (total_tokens >= 0),
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (user_id, coach_date)
);

create trigger set_coach_logs_updated_at
  before update on public.coach_logs
  for each row execute function public.set_updated_at();

create index if not exists idx_coach_logs_user_date
  on public.coach_logs (user_id, coach_date desc)
  where deleted_at is null;

alter table public.coach_logs enable row level security;

create policy "coach_logs_select_own"
  on public.coach_logs for select to authenticated
  using (auth.uid() = user_id);

create policy "coach_logs_insert_own"
  on public.coach_logs for insert to authenticated
  with check (auth.uid() = user_id);

create policy "coach_logs_update_own"
  on public.coach_logs for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "coach_logs_delete_own"
  on public.coach_logs for delete to authenticated
  using (auth.uid() = user_id);

-- Update delete_my_data() so coach_logs are purged cleanly on account deletion
create or replace function public.delete_my_data()
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  delete from public.food_logs where user_id = v_uid;
  delete from public.water_logs where user_id = v_uid;
  delete from public.weight_logs where user_id = v_uid;
  delete from public.workout_logs where user_id = v_uid;
  delete from public.custom_workouts where user_id = v_uid;
  delete from public.favorites where user_id = v_uid;
  delete from public.scan_logs where user_id = v_uid;
  delete from public.coach_logs where user_id = v_uid;
  delete from public.app_logs where user_id = v_uid;
  delete from public.profiles where id = v_uid;
end;
$$;

grant execute on function public.delete_my_data() to authenticated;
