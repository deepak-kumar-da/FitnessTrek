# Changelog

All notable changes to FitnessTrek will be documented in this file.

## [0.2.0] - Phase 1: Database, Auth, and Onboarding

### Added

- Added numbered Supabase migrations `202612030001_initial_schema.sql` and `202612030002_rls_policies.sql` covering `profiles`, `foods`, `recipes`, `recipe_ingredients`, `food_logs` (with nutrition snapshots), `water_logs`, `weight_logs`, `workout_catalog`, `workout_logs`, `favorites`, and `app_logs`, auto `updated_at` triggers, soft-delete `deleted_at`, and strict RLS policies.
- Added two-user RLS verification script `scripts/test-rls.mjs`.
- Implemented Mifflin-St Jeor BMR, TDEE, daily calorie goal (1200 kcal/day floor + below-BMR warning), macro split, unit conversions, domain types, and validators in `@fitnesstrek/shared` with Vitest unit tests.
- Added Supabase client with chunked `expo-secure-store` session persistence, `AuthProvider`, Email & Google OAuth sign-in screen, 3-step onboarding wizard with live calorie budget preview, 4-tab shell (`Tracker`, `Workout`, `Recipes`, `Progress`), and Settings screen (edit profile, metric/imperial units, sign out) in `apps/mobile`.
- Added Jest tests for mobile sign-in, onboarding wizard, and settings flows.

## [0.1.0] - Phase 0: Foundations

### Added

- Initialized `pnpm` workspace monorepo with `apps/mobile` (Expo SDK 58, Expo Router), `apps/web` (Next.js 16.5 App Router), and `packages/shared`.
- Added strict TypeScript baseline (`tsconfig.base.json`), ESLint (`@typescript-eslint/no-explicit-any: error`), Prettier formatting, Vitest (`packages/shared`, `apps/web`), and Jest (`apps/mobile`).
- Implemented `@fitnesstrek/shared` `logger` (`info`, `warn`, `error`) and `AppError`, routing to console in development and Sentry in production.
- Integrated `@sentry/react-native` in `apps/mobile` with a global `ErrorBoundary` and a deliberate test crash trigger.
- Integrated `@sentry/nextjs` in `apps/web` with `not-found.tsx`, `error.tsx`, `global-error.tsx`, and a deliberate test crash trigger.
- Added `.env.example` files for `apps/mobile` and `apps/web`.
- Added GitHub Actions CI workflow (`.github/workflows/ci.yml`) running typecheck, lint, format check, and tests.
- Added `docs/PLAYBOOK.md` and `docs/STATE.md`.
