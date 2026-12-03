# Changelog

All notable changes to FitnessTrek will be documented in this file.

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
