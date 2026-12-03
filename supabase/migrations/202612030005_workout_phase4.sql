-- FitnessTrek Phase 4: Workout catalog indexes, popular flag, and custom workouts table

alter table public.workout_catalog
  add column if not exists is_popular boolean not null default false;

create index if not exists idx_workout_catalog_name_trgm
  on public.workout_catalog using gin (name gin_trgm_ops);

create index if not exists idx_workout_catalog_popular_name
  on public.workout_catalog (is_popular desc, name asc);

-- User-owned custom workouts ("My Workouts")
create table if not exists public.custom_workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  category text not null,
  met numeric(5, 2) not null check (met > 0 and met <= 30),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create trigger set_custom_workouts_updated_at
  before update on public.custom_workouts
  for each row execute function public.set_updated_at();

create index if not exists idx_custom_workouts_user_active
  on public.custom_workouts (user_id, name)
  where deleted_at is null;

alter table public.custom_workouts enable row level security;

create policy "custom_workouts_select_own"
  on public.custom_workouts for select to authenticated
  using (auth.uid() = user_id);

create policy "custom_workouts_insert_own"
  on public.custom_workouts for insert to authenticated
  with check (auth.uid() = user_id);

create policy "custom_workouts_update_own"
  on public.custom_workouts for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "custom_workouts_delete_own"
  on public.custom_workouts for delete to authenticated
  using (auth.uid() = user_id);
