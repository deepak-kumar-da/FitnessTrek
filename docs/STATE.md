# FitnessTrek — Repository State

**Current Phase:** Phase 3 — Tracker Screen (Completed)

## What Exists

- **Supabase Schema, RLS & Indexes (`supabase/`):**
  - `supabase/migrations/202612030001_initial_schema.sql`: Core 11 tables with soft deletes and `updated_at` triggers.
  - `supabase/migrations/202612030002_rls_policies.sql`: Strict per-user RLS on user-owned tables and read-only catalog policies.
  - `supabase/migrations/202612030003_recipe_ingredients_unique.sql`: `(recipe_id, sort_order)` unique constraint + basic catalog indexes.
  - `supabase/migrations/202612030004_tracker_indexes.sql`: Enables `pg_trgm`, adds GIN trigram indexes on `foods(normalized_name)` and `foods(name)`, and partial date-range indexes on `food_logs`, `water_logs`, `weight_logs`, and `workout_logs` (`where deleted_at is null`).
  - `scripts/test-rls.mjs`: Two-user RLS verification script.
- **Shared Package (`packages/shared`):**
  - `src/types.ts`, `src/calorieMath.ts`, `src/validators.ts`, `src/logger.ts`, `src/errors.ts`: Mifflin-St Jeor BMR, TDEE, daily calorie goal (`>= 1200 kcal/day`, below-BMR warning), macro split, meal calorie shares (`25/30/30/15%`), food scaling, daily tracker summary, week-strip helpers, and unit conversions, with Vitest unit tests.
- **Mobile (`apps/mobile` — Expo SDK 58 / Expo Router):**
  - Auth & Onboarding: Supabase client (`expo-secure-store`), `AuthProvider`, Email & Google OAuth sign-in, 3-step onboarding wizard, Settings screen.
  - Tracker (`src/app/(tabs)/tracker.tsx`, `src/app/food-search.tsx`, `src/components/tracker/*`, `src/hooks/useTracker.ts`, `src/lib/trackerService.ts`):
    - Week date strip (`WeekDateStrip`), remaining-calories SVG ring + macro bars (`CalorieBudgetCard`), Breakfast/Lunch/Dinner/Snacks sections (`MealSectionCard`) with 25/30/30/15% targets, swipe-to-delete + tap-to-edit (`EditFoodLogModal`).
    - Debounced food search (`food-search.tsx`) with serving/quantity picker and live nutrition preview.
    - Water card (`WaterCard` in `ml` or `fl oz` by profile units) and Weight card (`WeightCard` with `Update Weight` saving `weight_logs` and recomputing `profiles.daily_kcal_goal`).
    - TanStack Query optimistic updates with rollback on failure, loading skeletons, empty states, and Retry error cards.
- **Food & Recipe Python ETL (`data/`):**
  - Normalizers, idempotent Supabase PostgREST loader, verification report generator, and `pytest` suite.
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
