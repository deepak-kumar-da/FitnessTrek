-- FitnessTrek Phase 1: Initial Schema
-- Creates all core catalog and user-owned tables with soft deletes and updated_at triggers.

create extension if not exists pgcrypto;

-- Auto-update updated_at timestamp on every UPDATE
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. User profiles (1:1 with auth.users)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  gender text not null check (gender in ('male', 'female', 'other')),
  height_cm numeric(5, 2) not null check (height_cm > 50 and height_cm < 300),
  birth_year integer not null check (birth_year >= 1900 and birth_year <= 2100),
  start_weight_kg numeric(5, 2) not null check (start_weight_kg > 20 and start_weight_kg < 500),
  goal_weight_kg numeric(5, 2) not null check (goal_weight_kg > 20 and goal_weight_kg < 500),
  target_date date not null,
  activity_level text not null check (activity_level in ('sedentary', 'light', 'moderate', 'active', 'very_active')),
  units text not null default 'metric' check (units in ('metric', 'imperial')),
  daily_kcal_goal integer not null check (daily_kcal_goal >= 1200 and daily_kcal_goal <= 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 2. Food catalog (read-only for authenticated users)
create table public.foods (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  normalized_name text not null,
  source text not null,
  source_id text not null,
  barcode text,
  kcal_per_100g numeric(8, 2) not null check (kcal_per_100g >= 0),
  protein_per_100g numeric(8, 2) not null default 0 check (protein_per_100g >= 0),
  carbs_per_100g numeric(8, 2) not null default 0 check (carbs_per_100g >= 0),
  fat_per_100g numeric(8, 2) not null default 0 check (fat_per_100g >= 0),
  default_serving_g numeric(8, 2) not null default 100 check (default_serving_g > 0),
  serving_label text not null default '100 g',
  is_outlier boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source, source_id)
);

create trigger set_foods_updated_at
  before update on public.foods
  for each row execute function public.set_updated_at();

-- 3. Recipe catalog (read-only for authenticated users)
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  normalized_name text not null,
  source text not null,
  source_id text not null,
  minutes integer check (minutes is null or minutes >= 0),
  servings integer not null default 1 check (servings > 0),
  steps jsonb not null default '[]'::jsonb,
  kcal_per_serving numeric(8, 2) not null check (kcal_per_serving >= 0),
  protein_per_serving numeric(8, 2) not null default 0 check (protein_per_serving >= 0),
  carbs_per_serving numeric(8, 2) not null default 0 check (carbs_per_serving >= 0),
  fat_per_serving numeric(8, 2) not null default 0 check (fat_per_serving >= 0),
  diet_tags text[] not null default '{}',
  allergens text[] not null default '{}',
  meal_types text[] not null default '{}',
  thumb_path text,
  full_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source, source_id)
);

create trigger set_recipes_updated_at
  before update on public.recipes
  for each row execute function public.set_updated_at();

-- 4. Recipe ingredients (read-only for authenticated users)
create table public.recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  food_id uuid references public.foods(id) on delete set null,
  name text not null,
  quantity numeric(10, 3),
  unit text,
  grams numeric(10, 2),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger set_recipe_ingredients_updated_at
  before update on public.recipe_ingredients
  for each row execute function public.set_updated_at();

-- 5. Food logs (user-owned, snapshots food/recipe values at log time)
create table public.food_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  food_id uuid references public.foods(id) on delete set null,
  recipe_id uuid references public.recipes(id) on delete set null,
  logged_at date not null default current_date,
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'dinner', 'snacks')),
  quantity numeric(8, 3) not null default 1 check (quantity > 0),
  name text not null,
  kcal numeric(8, 2) not null check (kcal >= 0),
  protein numeric(8, 2) not null default 0 check (protein >= 0),
  carbs numeric(8, 2) not null default 0 check (carbs >= 0),
  fat numeric(8, 2) not null default 0 check (fat >= 0),
  serving text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create trigger set_food_logs_updated_at
  before update on public.food_logs
  for each row execute function public.set_updated_at();

-- 6. Water logs (user-owned)
create table public.water_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  logged_at date not null default current_date,
  amount_ml integer not null check (amount_ml > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create trigger set_water_logs_updated_at
  before update on public.water_logs
  for each row execute function public.set_updated_at();

-- 7. Weight logs (user-owned)
create table public.weight_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  logged_at date not null default current_date,
  weight_kg numeric(5, 2) not null check (weight_kg > 20 and weight_kg < 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create trigger set_weight_logs_updated_at
  before update on public.weight_logs
  for each row execute function public.set_updated_at();

-- 8. Workout catalog (read-only for authenticated users)
create table public.workout_catalog (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  category text not null,
  met numeric(5, 2) not null check (met > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger set_workout_catalog_updated_at
  before update on public.workout_catalog
  for each row execute function public.set_updated_at();

-- 9. Workout logs (user-owned)
create table public.workout_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  workout_catalog_id uuid references public.workout_catalog(id) on delete set null,
  name text not null,
  category text not null,
  met numeric(5, 2) not null check (met >= 0),
  duration_minutes integer not null check (duration_minutes >= 0),
  burned_kcal numeric(8, 2) not null check (burned_kcal >= 0),
  steps integer check (steps is null or steps >= 0),
  logged_at date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create trigger set_workout_logs_updated_at
  before update on public.workout_logs
  for each row execute function public.set_updated_at();

-- 10. Favorites (user-owned)
create table public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (user_id, recipe_id)
);

create trigger set_favorites_updated_at
  before update on public.favorites
  for each row execute function public.set_updated_at();

-- 11. Client app logs (user-owned)
create table public.app_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  level text not null check (level in ('info', 'warn', 'error')),
  screen text not null,
  message text not null,
  context jsonb not null default '{}'::jsonb,
  app_version text not null,
  device text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create trigger set_app_logs_updated_at
  before update on public.app_logs
  for each row execute function public.set_updated_at();
