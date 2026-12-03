# FitnessTrek — Repository State

**Current Phase:** Phase 1 — Database, Auth, and Onboarding (Completed)

## What Exists

- **Supabase Schema & Security (`supabase/`):**
  - `supabase/config.toml`: Local Supabase CLI configuration (`fitnesstrek://auth/callback` redirect URL).
  - `supabase/migrations/202612030001_initial_schema.sql`: Creates all 11 tables (`profiles`, `foods`, `recipes`, `recipe_ingredients`, `food_logs` with nutrition snapshots, `water_logs`, `weight_logs`, `workout_catalog`, `workout_logs`, `favorites`, `app_logs`) with soft-delete `deleted_at` columns and `set_updated_at()` triggers.
  - `supabase/migrations/202612030002_rls_policies.sql`: Enables Row Level Security on every table. User-owned tables allow `SELECT`/`INSERT`/`UPDATE`/`DELETE` only where `auth.uid() = user_id` (`auth.uid() = id` on `profiles`); catalog tables (`foods`, `recipes`, `recipe_ingredients`, `workout_catalog`) are read-only for authenticated users.
  - `scripts/test-rls.mjs`: Two-user RLS verification script confirming User A cannot read, insert, or modify User B's rows or write to catalog tables.
- **Shared Package (`packages/shared`):**
  - `src/types.ts`, `src/validators.ts`, `src/calorieMath.ts`: Strict TypeScript domain types, email/password/profile validators, Mifflin-St Jeor BMR, TDEE, daily calorie goal from goal weight & target date (clamped at `>= 1200 kcal/day` with `belowBmrWarning`), carb/protein/fat split (`45/25/30%`), and metric/imperial unit conversions.
  - Vitest unit tests in `src/logger.test.ts`, `src/calorieMath.test.ts`, and `src/validators.test.ts` (11 tests).
- **Mobile (`apps/mobile` — Expo SDK 58 / Expo Router):**
  - `src/lib/supabase.ts`: Supabase client using chunked `expo-secure-store` session persistence on native and `localStorage` on web.
  - `src/lib/profileService.ts` & `src/providers/AuthProvider.tsx`: Email sign-in/sign-up, Google OAuth (`expo-auth-session` + `expo-web-browser`), profile fetch/upsert, initial `weight_logs` recording, and sign-out with `AppError` + `logger.error()`.
  - Screens: `(auth)/sign-in.tsx`, `(onboarding)/index.tsx` (3-step wizard with live `ProfileBudgetPreview`), `(tabs)/_layout.tsx` (`Tracker`, `Workout`, `Recipes`, `Progress`), and `settings.tsx` (edit profile, metric/imperial unit conversion, sign out, Sentry test trigger).
  - Jest tests in `__tests__/ErrorBoundary.test.tsx` and `__tests__/OnboardingAndSettings.test.tsx` (5 tests).
- **Web (`apps/web` — Next.js 16.5 App Router):**
  - Phase 0 foundational pages (`page.tsx`, `not-found.tsx`, `error.tsx`, `global-error.tsx`), `@sentry/nextjs` wiring, and 3 Vitest tests.

## Prerequisites

- Node.js >= 22 (tested locally on Node `v26.13.1`) and `pnpm` (`12.25.1`)
- A Supabase project (cloud or local Supabase CLI + Docker) with Email and Google Auth providers configured.

## Setup

1. Install dependencies from the repository root:

   ```bash
   pnpm install
   ```

2. Configure environment variables in `apps/mobile/.env` and `apps/web/.env.local` using each app's `.env.example`:

   - `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`
   - `EXPO_PUBLIC_SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN`

3. Apply migrations to your Supabase database (`supabase db push` or `supabase migration up` / SQL Editor in order `0001` then `0002`).

## Running the Apps

- **Mobile (Expo):** `pnpm dev:mobile`
- **Web (Next.js):** `pnpm dev:web`

## Verification Commands

```bash
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
```

To run the two-user RLS check against a live Supabase project (with migrations applied):

```bash
SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/test-rls.mjs
```
