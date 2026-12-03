# Changelog

All notable changes to FitnessTrek will be documented in this file.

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
