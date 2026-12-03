# FitnessTrek — Repository State

**Current Phase:** Phase 10 — AI Coach & Data Science Features (Completed)

## What Exists

- **Supabase Schema, RLS, Aggregation & Edge Functions (`supabase/`):**
  - `supabase/migrations/202612030001_initial_schema.sql`: Core 11 tables with soft deletes and `updated_at` triggers.
  - `supabase/migrations/202612030002_rls_policies.sql`: Strict per-user RLS on user-owned tables and read-only catalog policies.
  - `supabase/migrations/202612030003_recipe_ingredients_unique.sql`: `(recipe_id, sort_order)` unique constraint + basic catalog indexes.
  - `supabase/migrations/202612030004_tracker_indexes.sql`: Enables `pg_trgm`, adds GIN trigram indexes on `foods(normalized_name)` and `foods(name)`, and partial date-range indexes on `food_logs`, `water_logs`, `weight_logs`, and `workout_logs` (`where deleted_at is null`).
  - `supabase/migrations/202612030005_workout_phase4.sql`: Adds `is_popular` + trigram search index to `workout_catalog`, plus user-owned `custom_workouts` table with RLS policies.
  - `supabase/migrations/202612030006_recipes_phase5.sql`: Adds trigram/GIN/macro/calorie indexes on `recipes` & `favorites` and configures the `recipe-images` Storage bucket.
  - `supabase/migrations/202612030007_progress_and_account.sql`: Adds `v_daily_progress_summary`, `get_progress_series(p_granularity, p_end_date)`, `get_progress_overview(p_end_date)`, and `delete_my_data()` SQL functions executed server-side via Postgres RPC.
  - `supabase/migrations/202612030008_hardening_lww_and_logs.sql`: Enforces `updated_at` last-write-wins updates in `set_updated_at()` and defines 7-day SQL error views (`v_top_errors_7d`, `v_top_errors_by_screen_7d`).
  - `supabase/migrations/202612030009_fix_progress_rpc_ambiguity.sql`: Recreates `get_progress_series(text, date)` and `get_progress_overview(date)` with `#variable_conflict use_column`, distinct CTE aliases, and qualified column references to eliminate Postgres `42702` column ambiguity.
  - `supabase/migrations/202612030010_camera_phase8.sql`: Adds `profiles.scan_training_consent`, `scan_logs` table with per-user RLS, `idx_foods_barcode`, private `scans` Storage bucket policies, and `scan_logs` cleanup in `delete_my_data()`.
  - `supabase/migrations/202612030011_public_recipes_rls.sql`: Allows anonymous read-only `SELECT` on `recipes` and `recipe_ingredients` for SEO recipe metadata without service keys.
  - `supabase/migrations/202612030012_ai_coach_phase10.sql`: Adds `coach_logs` table (daily cache, per-user rate limit, token usage tracking, RLS) and updates `delete_my_data()`.
  - `supabase/functions/coach/index.ts`: Verified-JWT AI Coach Edge Function summarizing 14-day nutrition/workouts/weight, returning schema-validated 3-tip JSON with non-medical disclaimer, `>= 1200 kcal/day` safety filter, daily cache/rate-limit, token logging, and offline fallback.
  - `supabase/functions/lookup-barcode/index.ts`: Barcode Edge Function querying `foods`, falling back to Open Food Facts v2, and caching valid items into `foods`.
  - `supabase/functions/recognize-food/index.ts`: Food recognition Edge Function calling `FOOD_RECOGNITION_ENDPOINT` (plus optional `FOOD_LABEL_OCR_ENDPOINT`) and matching top-3 dishes against `foods`.
  - `supabase/functions/delete-account/index.ts`: Verified-JWT Edge Function using service-role server-side to remove user Storage files, user database rows, and `auth.users` account.
  - `supabase/seed_workout_catalog.sql`: Idempotent SQL seed of 104 MET Compendium activities.
  - `scripts/test-rls.mjs`: Two-user RLS verification script.
  - `scripts/test-progress-rpcs.mjs`: Live Supabase verification script exercising `get_progress_series`, `get_progress_overview`, `set_updated_at` LWW, and `delete_my_data` against sample rows.
- **Shared Package (`packages/shared`):**
  - `src/types.ts`, `src/calorieMath.ts`, `src/validators.ts`, `src/logger.ts`, `src/errors.ts`, `src/sync.ts`: Mifflin-St Jeor BMR, TDEE, daily calorie goal (`>= 1200 kcal/day`), macro split, meal calorie shares, food/recipe scaling, BMI & CSV helpers, typed error classes (`NetworkError`, `AuthError`, `ValidationError`, `ServerError`), `retryWithBackoff`, `resolveLastWriteWins` / `mergeRecordsLww`, and Sentry/client-log logger hooks.
- **Mobile (`apps/mobile` — Expo SDK 58 / Expo Router):**
  - Auth & Onboarding: Supabase client (`expo-secure-store`), `AuthProvider`, Email & Google OAuth sign-in, 3-step onboarding wizard, Settings screen.
  - Offline Persistence, Sync Queue & Observability (`src/providers/QueryProvider.tsx`, `src/lib/{networkStatus.ts,offlineQueue.ts,appLogQueue.ts,sentry.ts,supabaseErrors.ts}`, `src/components/SyncStatusPill.tsx`):
    - AsyncStorage-persisted TanStack Query cache (`PersistQueryClientProvider`), NetInfo reconnect detection, idempotent (`onConflict: 'id'`) `updated_at` LWW mutation replay queue, header `SyncStatusPill` (`Synced` / `Syncing` / `Offline` / `Sync Error`), batched `app_logs` uploader, and Sentry release/dist + `getSentryExpoConfig` source map wiring (`docs/TESTING.md`).
  - Tracker (`src/app/(tabs)/tracker.tsx`, `src/app/food-search.tsx`, `src/components/tracker/*`, `src/hooks/useTracker.ts`, `src/lib/trackerService.ts`):
    - Week date strip (`WeekDateStrip`), remaining-calories SVG ring + macro bars (`CalorieBudgetCard`), Breakfast/Lunch/Dinner/Snacks sections (`MealSectionCard`) with 25/30/30/15% targets, swipe-to-delete + tap-to-edit (`EditFoodLogModal`).
    - Debounced food search (`food-search.tsx`) with serving/quantity picker and live nutrition preview.
    - Water card (`WaterCard` in `ml` or `fl oz` by profile units) and Weight card (`WeightCard` with `Update Weight` saving `weight_logs` and recomputing `profiles.daily_kcal_goal`).
    - TanStack Query optimistic updates with rollback on failure, loading skeletons, empty states, and Retry error cards.
  - Workouts & Steps (`src/app/(tabs)/workout.tsx`, `src/components/workout/*`, `src/hooks/useWorkouts.ts`, `src/lib/workoutService.ts`, `src/lib/healthConnect.ts`, `src/lib/featureFlags.ts`):
    - Workout tab with `Popular`, `History`, and `My Workouts` views, category chips, and debounced search across the MET catalog.
    - `LogWorkoutModal` calculating `MET x weight_kg x hours` with instant optimistic updates and rollback synced into Tracker's `burnedKcal` and `remainingKcal`.
    - `CustomWorkoutModal` to save and log custom workouts (`custom_workouts`).
    - `StepsCard` integrating `react-native-health-connect` behind `EXPO_PUBLIC_ENABLE_HEALTH_CONNECT` for Android dev builds, graceful handling when permission is denied or native module unavailable, and manual step entry fallback.
  - Recipes (`src/app/(tabs)/recipes.tsx`, `src/app/recipe/[id].tsx`, `src/components/recipes/*`, `src/hooks/useRecipes.ts`, `src/lib/recipeService.ts`):
    - Recipes tab with debounced search, diet preference / meal type / energy range filters, `High Protein`, `New This Week`, and `Favorites` sections, and 20/page infinite scroll pagination.
    - Recipe detail screen with `expo-image` disk caching and missing-image placeholders, cook time, kcal/macros, diet tags, allergens, servings stepper scaling ingredients, preparation steps, favorite toggle, and `LogRecipeModal` logging into Tracker (`food_logs`).
  - Progress & Settings (`src/app/(tabs)/progress.tsx`, `src/app/settings.tsx`, `src/components/progress/*`, `src/components/settings/*`, `src/lib/{progressService.ts,notifications.ts,accountService.ts}`):
    - SQL-aggregated Progress charts (`WeightTrendChart`, stacked-macro `CalorieMacrosChart`, `MetricBarChart` for Burned kcal & Steps, `WaterIntakeChart`) with Daily / Weekly / Monthly switching, `BmiCard`, `StreakCard`, and quick `GoalEditorCard`.
    - Settings reminders (`expo-notifications` daily schedules for meals, water, weight), RFC-4180 CSV export (`expo-file-system` / `expo-sharing`), `Scan Training Consent` toggle, and permanent two-step `DELETE` account removal via Edge Function `delete-account`.
  - Camera Scanner (`src/app/scan.tsx`, `src/app/(tabs)/_layout.tsx`, `src/components/scan/*`, `src/lib/scanService.ts`):
    - Center Camera button in tab bar opening `scan.tsx` with `Food`, `Barcode`, and `Food label` modes, graceful permission-denied handling, Open Food Facts barcode lookup with local/DB caching + manual fallback, explicit dish/portion confirmation (never auto-logging), and consent-gated `scan_logs` capture.
- **ML Pipeline (`ml/`):**
  - `ml/train_food_classifier.ipynb`, `ml/evaluate_model.py`, `ml/evaluation_report.md`, and `ml/requirements.txt` for Food-101 / consented `scan_logs` fine-tuning and Top-1 / Top-3 / confusion-matrix evaluation.
  - `ml/weight_prediction.ipynb`, `ml/weight_prediction.py`, and `ml/weight_prediction_report.md` for OLS net-calorie weight-change regression with held-out evaluation and physiological fallback.
  - `ml/recipe_recommender.ipynb`, `ml/recipe_recommender.py`, and `ml/recommender_report.md` for content-based macro-cosine + diet-tag recipe recommendations with Precision@5 evaluation.
- **Food & Recipe ETL, Workout Seed & Image Uploader (`data/`):**
  - Normalizers, idempotent Supabase PostgREST loader, MET compendium workout seeder (`data/seed_workouts.py`), recipe image resizer/uploader (`200 px` thumb & `800 px` full to Supabase Storage in `data/upload_recipe_images.py`), verification report generator, and `pytest` suite.
- **Web (`apps/web` — Next.js 16.5 App Router):**
  - Landing (`/`), Login (`/login`), Dashboard (`/dashboard` calorie budget ring, macro bars, quick log, SVG progress charts), View/Edit Logs (`/logs`), Recipe Browser (`/recipes`), SEO Recipe Detail (`/recipes/[id]` with `generateMetadata`, OpenGraph, and JSON-LD `Recipe` schema), Settings (`/settings`), CSV Export (`/export`), error/not-found pages, `@sentry/nextjs` wiring, and Vitest suite (`apps/web/src/app/__tests__/`). Uses only public `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` under Supabase RLS (never `SUPABASE_SERVICE_ROLE_KEY`).

## Verification Commands

```bash
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
# Python ETL & SQL migration tests:
data/.venv/Scripts/pytest.exe data/tests -v
# Live Supabase Progress RPC verification (after applying migration 0009):
node --env-file=data/.env --env-file=apps/mobile/.env scripts/test-progress-rpcs.mjs
```
