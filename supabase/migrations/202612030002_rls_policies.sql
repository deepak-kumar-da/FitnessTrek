-- FitnessTrek Phase 1: Row Level Security (RLS) Policies
-- User-owned tables restrict SELECT/INSERT/UPDATE/DELETE to the owning user.
-- Catalog tables (foods, recipes, recipe_ingredients, workout_catalog) are read-only for authenticated users.

alter table public.profiles enable row level security;
alter table public.foods enable row level security;
alter table public.recipes enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.food_logs enable row level security;
alter table public.water_logs enable row level security;
alter table public.weight_logs enable row level security;
alter table public.workout_catalog enable row level security;
alter table public.workout_logs enable row level security;
alter table public.favorites enable row level security;
alter table public.app_logs enable row level security;

-- profiles (row id === auth.uid())
create policy "profiles_select_own"
  on public.profiles for select to authenticated
  using (auth.uid() = id);

create policy "profiles_insert_own"
  on public.profiles for insert to authenticated
  with check (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "profiles_delete_own"
  on public.profiles for delete to authenticated
  using (auth.uid() = id);

-- food_logs
create policy "food_logs_select_own"
  on public.food_logs for select to authenticated
  using (auth.uid() = user_id);

create policy "food_logs_insert_own"
  on public.food_logs for insert to authenticated
  with check (auth.uid() = user_id);

create policy "food_logs_update_own"
  on public.food_logs for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "food_logs_delete_own"
  on public.food_logs for delete to authenticated
  using (auth.uid() = user_id);

-- water_logs
create policy "water_logs_select_own"
  on public.water_logs for select to authenticated
  using (auth.uid() = user_id);

create policy "water_logs_insert_own"
  on public.water_logs for insert to authenticated
  with check (auth.uid() = user_id);

create policy "water_logs_update_own"
  on public.water_logs for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "water_logs_delete_own"
  on public.water_logs for delete to authenticated
  using (auth.uid() = user_id);

-- weight_logs
create policy "weight_logs_select_own"
  on public.weight_logs for select to authenticated
  using (auth.uid() = user_id);

create policy "weight_logs_insert_own"
  on public.weight_logs for insert to authenticated
  with check (auth.uid() = user_id);

create policy "weight_logs_update_own"
  on public.weight_logs for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "weight_logs_delete_own"
  on public.weight_logs for delete to authenticated
  using (auth.uid() = user_id);

-- workout_logs
create policy "workout_logs_select_own"
  on public.workout_logs for select to authenticated
  using (auth.uid() = user_id);

create policy "workout_logs_insert_own"
  on public.workout_logs for insert to authenticated
  with check (auth.uid() = user_id);

create policy "workout_logs_update_own"
  on public.workout_logs for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "workout_logs_delete_own"
  on public.workout_logs for delete to authenticated
  using (auth.uid() = user_id);

-- favorites
create policy "favorites_select_own"
  on public.favorites for select to authenticated
  using (auth.uid() = user_id);

create policy "favorites_insert_own"
  on public.favorites for insert to authenticated
  with check (auth.uid() = user_id);

create policy "favorites_update_own"
  on public.favorites for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "favorites_delete_own"
  on public.favorites for delete to authenticated
  using (auth.uid() = user_id);

-- app_logs
create policy "app_logs_select_own"
  on public.app_logs for select to authenticated
  using (auth.uid() = user_id);

create policy "app_logs_insert_own"
  on public.app_logs for insert to authenticated
  with check (auth.uid() = user_id);

create policy "app_logs_update_own"
  on public.app_logs for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "app_logs_delete_own"
  on public.app_logs for delete to authenticated
  using (auth.uid() = user_id);

-- Read-only catalogs for authenticated users
create policy "foods_select_authenticated"
  on public.foods for select to authenticated
  using (true);

create policy "recipes_select_authenticated"
  on public.recipes for select to authenticated
  using (true);

create policy "recipe_ingredients_select_authenticated"
  on public.recipe_ingredients for select to authenticated
  using (true);

create policy "workout_catalog_select_authenticated"
  on public.workout_catalog for select to authenticated
  using (true);
