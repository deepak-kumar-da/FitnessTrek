# Changelog

All notable changes to FitnessTrek will be documented in this file.

## [0.11.0] - Phase 10: AI Coach & Data Science Features

### Added

- Added migration `202612030012_ai_coach_phase10.sql` (`coach_logs` table with daily per-user cache, rate limiting, token usage logging, RLS policies, and `delete_my_data()` cleanup; updated `delete-account/index.ts`).
- Added Edge Function `supabase/functions/coach/index.ts` returning schema-validated 3-tip JSON over a 14-day nutrition/macro/weight/workout summary, enforcing per-user daily rate limit (5/day) + once-per-day caching, `>= 1200 kcal/day` safety filtering, visible non-medical disclaimer, token usage logging, and deterministic rule-based fallback.
- Added `predictGoalWeightDate`, `recommendRecipesForRemaining`, `buildFallbackCoachResponse`, and `normalizeCoachResponse` in `@fitnesstrek/shared` with Vitest tests.
- Added `/ml` training/evaluation notebooks and reports: `ml/weight_prediction.ipynb` + `ml/weight_prediction.py` + `ml/weight_prediction_report.md` (OLS MAE 0.134 kg/week, R^2 0.799 vs 0.386 zero baseline) and `ml/recipe_recommender.ipynb` + `ml/recipe_recommender.py` + `ml/recommender_report.md` (Precision@5 0.733, Macro Cosine@5 0.959 vs 0.467 random baseline), covered by `data/tests/test_phase10_ml.py`.
- Integrated AI Coach card + Estimated Goal Weight Date card in Mobile Progress (`apps/mobile/src/app/(tabs)/progress.tsx`), content-based recipe recommendations shelf in Mobile Recipes (`apps/mobile/src/app/(tabs)/recipes.tsx`), and Coach / Goal Forecast / Recommended Recipes panels in Web Dashboard (`apps/web/src/app/dashboard/page.tsx`) with Jest & Vitest tests.

## [0.10.0] - Phase 9: Next.js Website

### Added

- Added migration `202612030011_public_recipes_rls.sql` granting anonymous read-only `SELECT` on public `recipes` and `recipe_ingredients` catalogs so SEO recipe pages render server-side metadata without using any service-role key.
- Built responsive Next.js App Router pages in `apps/web`: Landing (`/`), Login (`/login` email/password + Google OAuth), Dashboard (`/dashboard` calorie budget ring, macro bars, quick log, SVG trend charts), View/Edit Logs (`/logs` date-scoped food, water, weight, and MET workout CRUD), Recipe Browser (`/recipes`) with SEO-friendly `/recipes/[id]` pages (`generateMetadata` + OpenGraph + Twitter + Recipe JSON-LD), Settings (`/settings` calorie goal + scan consent), and CSV Data Export (`/export` via `@fitnesstrek/shared`).
- Added web Vitest coverage (`apps/web/src/app/__tests__/web-pages.test.tsx`) verifying SEO recipe metadata, zero `SUPABASE_SERVICE_ROLE_KEY` usage, responsive navigation, dashboard rendering, and CSV export.

## [0.9.0] - Phase 8: Camera (Barcode & Food Photo)

### Added

- Added migration `202612030010_camera_phase8.sql` adding `profiles.scan_training_consent`, `scan_logs` table with per-user RLS, `idx_foods_barcode`, private `scans` Storage bucket policies, and `delete_my_data()` cleanup; updated `supabase/functions/delete-account/index.ts` to purge `scan_logs`.
- Added Supabase Edge Functions `supabase/functions/lookup-barcode/index.ts` (checks `foods` by barcode, falls back to Open Food Facts v2, caches products back into `foods`) and `supabase/functions/recognize-food/index.ts` (calls `FOOD_RECOGNITION_ENDPOINT` / optional `FOOD_LABEL_OCR_ENDPOINT` and enriches top-3 dish predictions with `foods` nutrition).
- Added Phase 8 types, barcode validators, and manual food builder helpers to `@fitnesstrek/shared` (`types.ts`, `validators.ts`, `calorieMath.ts`, `validators.test.ts`).
- Installed `expo-camera` and `expo-image-picker`, added center Camera button in `(tabs)/_layout.tsx`, modal `scan.tsx` screen (`Food`, `Barcode`, `Food label` modes), graceful permission-denied fallback (`CameraPermissionCard`), `BarcodeResultSheet`, `FoodPredictionsSheet`, `LabelScanSheet`, offline/local barcode caching in `scanService.ts`, Settings `Scan Training Consent` toggle in `DataAndAccountCard.tsx`, and Jest tests (`CameraAndScan.test.tsx`).
- Added ML transfer-learning training notebook (`ml/train_food_classifier.ipynb`), evaluation harness (`ml/evaluate_model.py`), `ml/evaluation_report.md` template, `ml/requirements.txt`, and pytest coverage (`data/tests/test_ml_eval.py`).

## [0.8.1] - Phase 6 Progress RPC Bugfix

### Fixed

- Added migration `202612030009_fix_progress_rpc_ambiguity.sql` recreating `get_progress_series(text, date)` and `get_progress_overview(date)` with `#variable_conflict use_column`, distinct internal CTE column aliases, and full table-alias qualification to eliminate Postgres `42702` (`column reference "burned_kcal" is ambiguous`) errors without modifying historical migrations.
- Added static SQL function regression tests (`data/tests/test_sql_migrations.py`) and live Supabase sample-row RPC verification script (`scripts/test-progress-rpcs.mjs`).

## [0.8.0] - Phase 7: Offline, Sync, Errors, and Logs

### Added

- Added migration `202612030008_hardening_lww_and_logs.sql` enforcing `updated_at` last-write-wins updates in `set_updated_at()` and creating `v_top_errors_7d` and `v_top_errors_by_screen_7d` SQL views on `app_logs`.
- Added typed error classes (`NetworkError`, `AuthError`, `ValidationError`, `ServerError`), `retryWithBackoff`, `resolveLastWriteWins`, `mergeRecordsLww`, and logger hooks in `@fitnesstrek/shared` (`errors.ts`, `sync.ts`, `logger.ts`, `errors.test.ts`).
- Added persistent TanStack Query cache (`@tanstack/react-query-persist-client`, `AsyncStorage`), `NetInfo`-backed connectivity monitoring (`networkStatus.ts`), idempotent offline mutation queue (`offlineQueue.ts`), and header `SyncStatusPill` (`Synced` / `Syncing` / `Offline` / `Sync Error`).
- Added batched `app_logs` telemetry uploader (`appLogQueue.ts`) and Sentry release/dist + `getSentryExpoConfig` source map wiring (`metro.config.js`, `app.json`, `sentry.ts`).
- Added manual and QA scenarios in `docs/TESTING.md` and offline queue / LWW / telemetry Jest tests in `apps/mobile/__tests__/OfflineAndSync.test.tsx`.

## [0.7.0] - Phase 6: Progress and Settings

### Added

- Added migration `202612030007_progress_and_account.sql` with `v_daily_progress_summary`, SQL aggregation RPCs (`get_progress_series`, `get_progress_overview`), and `delete_my_data()`, plus Edge Function `supabase/functions/delete-account/index.ts`.
- Added BMI helpers (`calculateBmi`, `calculateHealthyWeightRangeKg`), `ProgressGranularity` / `ProgressSeriesPoint` / `ProgressOverview` / `ReminderScheduleItem` types, and RFC-4180 CSV exporter (`buildUserDataExportCsv`) to `@fitnesstrek/shared` with Vitest tests.
- Built Progress tab (`apps/mobile/src/app/(tabs)/progress.tsx`), `progressService.ts`, `useProgress.ts`, `BmiCard`, `StreakCard`, `GoalEditorCard`, and SVG `ProgressCharts.tsx` (Weight line chart, Stacked Macros Calorie Intake, Calories Burned, Steps, and Water with Daily/Weekly/Monthly switching).
- Extended Settings (`apps/mobile/src/app/settings.tsx`) with `RemindersCard` (`expo-notifications` daily meal/water/weight reminders), `DataAndAccountCard` (`expo-file-system` / `expo-sharing` CSV export and two-step `DELETE` account deletion), and Jest tests in `ProgressAndSettingsPhase6.test.tsx`.

## [0.6.0] - Phase 5: Recipes

### Added

- Added migration `202612030006_recipes_phase5.sql` with GIN trigram, `diet_tags`, `meal_types`, protein, calorie, and `favorites` indexes plus `recipe-images` Storage bucket configuration.
- Added Pillow dependency to `data/requirements.txt` and built `data/fitnesstrek_etl/image_uploader.py` + `data/upload_recipe_images.py` to resize recipe photos into `200 px` thumb and `800 px` full JPEGs, upload to Supabase Storage, and store relative paths only in `recipes`, verified by `data/tests/test_upload_images.py`.
- Added `Recipe`, `RecipeIngredient`, `RecipeWithIngredients`, `Favorite`, `RecipeFilterOptions`, `RECIPE_PAGE_SIZE`, ingredient/nutrition scaling helpers, and `buildRecipeImageUrl` to `@fitnesstrek/shared` with Vitest unit tests.
- Built `recipeService.ts`, `useRecipes.ts` (`useInfiniteQuery` 20/page pagination, optimistic favorites toggle, Tracker-synced `useLogRecipeMutation`), `RecipeImage.tsx` (`expo-image` disk cache + missing-image placeholder), `RecipeFilterBar.tsx`, `RecipeCard.tsx`, `LogRecipeModal.tsx`, `(tabs)/recipes.tsx`, `recipe/[id].tsx`, and Jest tests (`apps/mobile/__tests__/Recipes.test.tsx`).

## [0.5.0] - Phase 4: Workouts

### Added

- Added migration `202612030005_workout_phase4.sql` with `workout_catalog.is_popular`, `idx_workout_catalog_name_trgm`, and user-owned `custom_workouts` table with RLS policies.
- Seeded 104 public MET Compendium activities across 12 categories via `supabase/seed_workout_catalog.sql`, `data/fitnesstrek_etl/workout_catalog.py`, and idempotent `data/seed_workouts.py` with `pytest` tests (`data/tests/test_seed_workouts.py`).
- Added `WorkoutCatalogItem`, `CustomWorkout`, `WorkoutLogCreateInput`, `DailyWorkoutSummary`, `WORKOUT_CATEGORIES`, `calculateWorkoutBurnKcal` (`MET * weight_kg * hours`), `estimateStepsBurnKcal`, and `summarizeDailyWorkouts` to `@fitnesstrek/shared` with Vitest unit tests.
- Integrated `react-native-health-connect` behind `EXPO_PUBLIC_ENABLE_HEALTH_CONNECT` in `apps/mobile/src/lib/{featureFlags.ts,healthConnect.ts}`, configured Android permissions/plugin in `app.json`, and provided manual step entry fallback that stays functional when Health Connect permission is denied or unavailable.
- Built Workout tab (`apps/mobile/src/app/(tabs)/workout.tsx`), `workoutService.ts`, `useWorkouts.ts` (optimistic updates + syncing Tracker `burnedKcal` and `remainingKcal`), `LogWorkoutModal`, `CustomWorkoutModal`, `StepsCard`, `WorkoutSkeletons`, and Jest tests (`apps/mobile/__tests__/Workout.test.tsx`).

## [0.4.0] - Phase 3: Tracker Screen

### Added

- Added migration `202612030004_tracker_indexes.sql` enabling `pg_trgm` with GIN trigram search indexes on `foods` and partial date-range indexes on `food_logs`, `water_logs`, `weight_logs`, and `workout_logs`.
- Added tracker domain types, `25/30/30/15%` meal budget shares, food nutrition scaling, daily tracker summary, and week-date helpers to `@fitnesstrek/shared` with Vitest tests.
- Added TanStack Query (`QueryProvider`, `useTracker.ts`, `useDebouncedValue.ts`) and `trackerService.ts` with optimistic updates, rollback on failure, and weight-based daily calorie goal recomputation.
- Built Tracker UI (`WeekDateStrip`, SVG ring `CalorieBudgetCard`, swipeable `MealSectionCard`, `EditFoodLogModal`, `WaterCard`, `WeightCard`, loading skeletons, empty states, Retry error cards) and debounced `food-search.tsx` modal in `apps/mobile`.
- Added Jest tests in `apps/mobile/__tests__/Tracker.test.tsx`.

## [0.3.0] - Phase 2: Food and Recipe Data Pipeline

### Added

- Added migration `202612030003_recipe_ingredients_unique.sql`, Python ETL pipeline in `data/`, dataset `README.md`, `pytest` suite, and CI `python-etl` job.

## [0.2.0] - Phase 1: Database, Auth, and Onboarding

### Added

- Added migrations `202612030001_initial_schema.sql` and `202612030002_rls_policies.sql`, `scripts/test-rls.mjs`, `@fitnesstrek/shared` calorie math/validators, and mobile Auth, Onboarding, 4-tab layout, and Settings.

## [0.1.0] - Phase 0: Foundations

### Added

- Initialized `pnpm` workspace monorepo, strict TypeScript/ESLint/Prettier, Sentry + shared logger, error boundaries, and GitHub Actions CI.
