# FitnessTrek — Repository State

**Current Phase:** Phase 5 — Recipes (Completed)

## What Exists

- **Supabase Schema, RLS & Indexes (`supabase/`):**
  - `supabase/migrations/202612030001_initial_schema.sql`: Core 11 tables with soft deletes and `updated_at` triggers.
  - `supabase/migrations/202612030002_rls_policies.sql`: Strict per-user RLS on user-owned tables and read-only catalog policies.
  - `supabase/migrations/202612030003_recipe_ingredients_unique.sql`: `(recipe_id, sort_order)` unique constraint + basic catalog indexes.
  - `supabase/migrations/202612030004_tracker_indexes.sql`: Enables `pg_trgm`, adds GIN trigram indexes on `foods(normalized_name)` and `foods(name)`, and partial date-range indexes on `food_logs`, `water_logs`, `weight_logs`, and `workout_logs` (`where deleted_at is null`).
  - `supabase/migrations/202612030005_workout_phase4.sql`: Adds `is_popular` + trigram search index to `workout_catalog`, plus user-owned `custom_workouts` table with RLS policies.
  - `supabase/migrations/202612030006_recipes_phase5.sql`: Adds trigram/GIN/macro/calorie indexes on `recipes` & `favorites` and configures the `recipe-images` Storage bucket.
  - `supabase/seed_workout_catalog.sql`: Idempotent SQL seed of 104 MET Compendium activities.
  - `scripts/test-rls.mjs`: Two-user RLS verification script.
- **Shared Package (`packages/shared`):**
  - `src/types.ts`, `src/calorieMath.ts`, `src/validators.ts`, `src/logger.ts`, `src/errors.ts`: Mifflin-St Jeor BMR, TDEE, daily calorie goal (`>= 1200 kcal/day`, below-BMR warning), macro split, meal calorie shares (`25/30/30/15%`), food scaling, daily tracker summary (`remaining = goal - eaten + burned`), workout burn (`MET * weight_kg * hours`), step calorie estimates, daily workout summaries, recipe ingredient/nutrition scaling, Storage image path builder, week-strip helpers, and unit conversions, with Vitest unit tests.
- **Mobile (`apps/mobile` — Expo SDK 58 / Expo Router):**
  - Auth & Onboarding: Supabase client (`expo-secure-store`), `AuthProvider`, Email & Google OAuth sign-in, 3-step onboarding wizard, Settings screen.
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
- **Food & Recipe ETL, Workout Seed & Image Uploader (`data/`):**
  - Normalizers, idempotent Supabase PostgREST loader, MET compendium workout seeder (`data/seed_workouts.py`), recipe image resizer/uploader (`200 px` thumb & `800 px` full to Supabase Storage in `data/upload_recipe_images.py`), verification report generator, and `pytest` suite.
- **Web (`apps/web` — Next.js 16.5 App Router):**
  - Phase 0 foundational pages (`page.tsx`, `not-found.tsx`, `error.tsx`, `global-error.tsx`), `@sentry/nextjs` wiring, and Vitest tests.

## Verification Commands

```bash
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
# Python ETL tests:
data/.venv/Scripts/pytest.exe data/tests -v
```
