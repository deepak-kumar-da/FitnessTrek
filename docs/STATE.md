# FitnessTrek — Repository State

**Current Phase:** Phase 0 — Foundations (Completed)

## What Exists

- **Monorepo (`pnpm` workspaces):**
  - `packages/shared` (`@fitnesstrek/shared`): Strict TypeScript shared package containing `APP_NAME`, `AppError`, and `logger` (`info`, `warn`, `error`) which logs to `console` in development and forwards breadcrumbs/messages/exceptions to a registered Sentry reporter in production. Includes Vitest unit tests (`src/logger.test.ts`).
  - `apps/mobile` (`@fitnesstrek/mobile`): Expo SDK 58 app using Expo Router (`src/app/`), strict TypeScript, `@sentry/react-native` initialization (`src/lib/sentry.ts`), global React `ErrorBoundary` (`src/components/ErrorBoundary.tsx`), home screen with a deliberate test crash button (`src/app/index.tsx`), Jest + `jest-expo` + `@testing-library/react-native` tests (`__tests__/ErrorBoundary.test.tsx`), ESLint (`eslint-config-expo`), and `.env.example`.
  - `apps/web` (`@fitnesstrek/web`): Next.js 16.5 App Router app using Tailwind CSS, strict TypeScript, `@sentry/nextjs` (`sentry.client.config.ts`, `sentry.server.config.ts`, `sentry.edge.config.ts`, `src/instrumentation.ts`, `src/lib/sentry.ts`), `not-found.tsx`, `error.tsx`, `global-error.tsx`, landing page with a deliberate test crash button (`src/app/page.tsx`, `src/components/CrashTestButton.tsx`), Vitest + React Testing Library tests (`src/app/__tests__/error-pages.test.tsx`), ESLint (`eslint-config-next`), and `.env.example`.
- **Tooling & CI:**
  - Root `tsconfig.base.json`, `.prettierrc`, `.prettierignore`, `.npmrc` (`node-linker=hoisted`), and `.github/workflows/ci.yml` running `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, and `pnpm test` on every push and PR to `main`/`master`.

## Prerequisites

- Node.js >= 22 (tested locally on Node `v26.13.1`)
- `pnpm` (`12.25.1`)

## Setup

1. Install dependencies from the repository root:

   ```bash
   pnpm install
   ```

2. Copy `.env.example` to `.env` (or `.env.local` for Next.js) in each app and fill in your Sentry DSN when testing remote error reporting:

   ```bash
   cp apps/mobile/.env.example apps/mobile/.env
   cp apps/web/.env.example apps/web/.env.local
   ```

## Running the Apps

- **Web (Next.js):**

  ```bash
  pnpm dev:web
  ```

  Opens at `http://localhost:3000`. Visit an unknown route (e.g. `/missing`) to view `not-found.tsx`, or click **Trigger Test Error (Sentry)** to exercise `error.tsx` and Sentry reporting.

- **Mobile (Expo):**

  ```bash
  pnpm dev:mobile
  ```

  Runs `expo start` for Expo Go / dev client / Android (`pnpm --filter @fitnesstrek/mobile android`). Tap **Trigger Test Crash (Sentry)** on the home screen to exercise `ErrorBoundary` and Sentry reporting.

## Verification Commands

Run all checks from the repository root:

```bash
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
```

## Notes

- Because `apps/mobile` and `apps/web` currently have blank Sentry DSNs in `.env.example`, remote Sentry delivery is disabled until you configure `EXPO_PUBLIC_SENTRY_DSN` and `NEXT_PUBLIC_SENTRY_DSN` / `SENTRY_DSN` in local `.env` files.
- `pnpm-workspace.yaml` sets `minimumReleaseAge: 0` and approves native build scripts (`@parcel/watcher`, `@sentry/cli`, `esbuild`) for `pnpm` v12 compatibility.
