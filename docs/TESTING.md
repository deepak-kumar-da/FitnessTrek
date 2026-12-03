# FitnessTrek — Offline Sync, Resilience & Error Testing Guide

This document describes manual and automated verification procedures for offline persistence, mutation replay, last-write-wins conflict handling, error reporting, and telemetry logging (`Phase 7`).

---

## Automated Checks

```bash
pnpm format:check
pnpm typecheck
pnpm lint
pnpm test
data/.venv/Scripts/pytest.exe data/tests -v
```

Targeted sync & LWW suites:

- `packages/shared/src/errors.test.ts`: `NetworkError`, `AuthError`, `ValidationError`, `ServerError`, `retryWithBackoff`, `resolveLastWriteWins`, and `mergeRecordsLww`.
- `apps/mobile/__tests__/OfflineAndSync.test.tsx`: 5-food airplane mode queue & idempotent replay (`onConflict: 'id'`), LWW queue coalescing, `AuthError` queue preservation, and `ServerError` -> Sentry + `app_logs` telemetry.

---

## Manual QA Scenarios (Physical Phone / Emulator)

### 1. Airplane Mode Logging (5 Foods -> Reconnect)

1. Sign in cleanly and open the **Tracker** tab while online (`Synced` green badge visible in header).
2. Enable **Airplane Mode** on the phone. Confirm the header status badge switches to **Offline**.
3. Tap **+ Add Food** on Breakfast/Lunch/Dinner and log **5 distinct foods**.
   - **Expected:** Each food updates the remaining-calorie ring and meal totals immediately; the header badge reads **Offline (5)**; no duplicate entries appear.
4. Disable **Airplane Mode** (reconnect Wi-Fi / cellular).
   - **Expected:** Header badge transitions **Syncing (5) -> Synced**. Reload Tracker or query `public.food_logs` in Supabase SQL Editor and verify all **5** rows appear **exactly once** with distinct client UUIDs.

### 2. Killing the App Mid-Write

1. Enable **Airplane Mode** and log 2 foods and 1 glass of water (`Offline (3)` badge).
2. Force-close the app from the OS app switcher immediately (or toggle airplane mode off and force-close right as `Syncing` begins).
3. Reopen FitnessTrek.
   - **Expected:** All cached logs remain visible on **Tracker** via persisted TanStack Query cache (`AsyncStorage`), and pending mutations in `fitnesstrek.offline_queue.v1` flush cleanly on startup without duplicating rows (`upsert(..., { onConflict: 'id' })`).

### 3. Two Devices Editing the Same Day (Last-Write-Wins)

1. Sign in with the same user account on **Device A** and **Device B** showing today's date on **Tracker**.
2. Put **Device A** into Airplane Mode and log/update an entry (`updated_at = T1`, e.g. `10:00`).
3. On **Device B** (online), log or update the same entry (`updated_at = T2`, e.g. `10:05`, newer than `T1`) and also add another item on Device B.
4. Reconnect **Device A** and pull to refresh both devices.
   - **Expected:** `set_updated_at()` trigger ignores stale writes where `new.updated_at < old.updated_at`, client `mergeRecordsLww` resolves conflicts by latest `updated_at`, and both devices converge to the exact same entries (`T2` wins).

### 4. Expired Session During Offline Sync

1. Put the device in **Airplane Mode** and log 2 foods (`Offline (2)`).
2. In Supabase Auth dashboard (or via token expiry), revoke/invalidate the active refresh token/session, then disable Airplane Mode.
   - **Expected:** Replay stops cleanly on `AuthError` (`retryable: false`), keeps the 2 queued items safe in AsyncStorage (no data loss), and surfaces the friendly **Sync Error** indicator (`Your session expired. Please sign in again to sync your data.`).
3. Sign back in as the same user and tap the header pill (or wait for auto-flush).
   - **Expected:** Both queued writes replay cleanly to Supabase and status returns to **Synced**.

### 5. Forced Server Error -> Sentry + `app_logs`

1. Open **Settings -> Diagnostics** and trigger a deliberate test error (or simulate a failing server RPC/RLS rejection while online).
   - **Expected:**
     - UI shows a friendly non-crashing error card/banner with a **Retry** option (never raw stack traces or infinite spinners).
     - Sentry receives the event tagged with `release` (`fitnesstrek@<version>+<build>`) and `dist`.
     - Supabase `public.app_logs` receives a batched entry containing `level`, `screen`, `message`, `app_version`, and `device`.
     - Running `select * from public.v_top_errors_7d;` lists the error count grouped cleanly by screen and release.

### 6. Phase 8 Camera Permissions, Barcodes, & Food Photo Confirmation

1. **Camera Permission Denied:** Deny camera permission when opening the center **Cam** button.
   - **Expected:** `Camera Access Needed` card offers `Allow Camera` / `Open Settings`, `Choose Photo from Library`, and `Enter Barcode / Search Manually` without crashing.
2. **Barcode Lookup (5 Packaged Items):** Scan or type 5 real retail barcodes in **Barcode** mode.
   - **Expected:** Cached `foods` or Open Food Facts v2 returns accurate calories per 100g + serving; nothing logs until tapping **Confirm & Log Food**; unknown barcodes open manual packaged-food entry.
3. **Food Photo Confirmation & Consent Gating:** Capture/pick a meal photo in **Food** mode.
   - **Expected:** Shows top-3 predicted dishes with confidence % and matching `foods` nutrition rows; requires dish & portion confirmation before logging; `scan_logs` / `scans` storage writes occur only when **Scan Training Consent** is enabled in Settings.

### 7. Phase 9 Website Cross-Device Sync, SEO, & Lighthouse

1. **Phone <-> Website Sync:** Sign in with the same account on Expo mobile and `http://localhost:3000/login`. Log a food item on mobile -> refresh `/dashboard` or `/logs` -> verify the item appears immediately; log a food or water entry on `/logs` -> refresh Tracker on mobile -> verify it appears on mobile.
2. **SEO Recipe Metadata:** View HTML source or inspect `<head>` on `/recipes/<id>` -> confirm dynamic `<title>`, `<meta name="description">`, `og:title`, `og:description`, and `application/ld+json` `Recipe` block.
3. **Lighthouse Audit:** Build (`pnpm --filter @fitnesstrek/web build`), start (`pnpm --filter @fitnesstrek/web start`), and run Lighthouse against `/`, `/recipes`, and `/login` to verify Performance & Accessibility scores.

### 8. Phase 10 AI Coach, Goal Forecast, & Recommender

1. **AI Coach Edge Function:** Call `supabase.functions.invoke('coach', ...)` on Mobile Progress or Web Dashboard.
   - **Expected:** Always returns schema-validated JSON with 3 actionable tips, visible non-medical disclaimer, zero `< 1200 kcal/day` recommendations, daily caching (`coach_logs`), per-user rate limiting, and deterministic fallback when offline or unconfigured.
2. **Goal Weight Forecast & Recipe Recommender:**
   - **Expected:** Mobile Progress and Web Dashboard display an estimated goal date (or `Need more weight logs` when sparse), and Recipes recommends budget-matching meals using local content-based macro + diet-tag similarity even offline.
