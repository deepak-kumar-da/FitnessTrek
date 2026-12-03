-- FitnessTrek Phase 3: Tracker date-range indexes and trigram food search indexes

create extension if not exists pg_trgm;

-- Fast trigram substring search over food names (10,000+ rows)
create index if not exists idx_foods_normalized_name_trgm
  on public.foods using gin (normalized_name gin_trgm_ops);

create index if not exists idx_foods_name_trgm
  on public.foods using gin (name gin_trgm_ops);

create index if not exists idx_foods_outlier_name
  on public.foods (is_outlier, normalized_name);

-- Fast per-user date-range lookups excluding soft-deleted rows
create index if not exists idx_food_logs_user_date
  on public.food_logs (user_id, logged_at)
  where deleted_at is null;

create index if not exists idx_water_logs_user_date
  on public.water_logs (user_id, logged_at)
  where deleted_at is null;

create index if not exists idx_weight_logs_user_date
  on public.weight_logs (user_id, logged_at desc, created_at desc)
  where deleted_at is null;

create index if not exists idx_workout_logs_user_date
  on public.workout_logs (user_id, logged_at)
  where deleted_at is null;
