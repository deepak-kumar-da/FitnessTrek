# FitnessTrek - Antigravity Build Playbook

Expo mobile app + Next.js website + Supabase backend. Calorie, nutrition and workout tracker (workout replaces fasting).

## How to use this file

1. Put this file in the repo as docs/PLAYBOOK.md (the .md copy is included). Agents read Markdown more reliably than PDF.
2. Do NOT ask the agent to run every phase in one go. Long unattended runs drift, errors pile up and you cannot review anything. Run one phase, test it on your phone, then start the next.
3. For each phase, send exactly one message: "Read docs/PLAYBOOK.md fully. Run PHASE N ONLY, then stop and report." The phase prompt below is already inside this file, so that single line is enough.
4. After each phase: run the app, try the 'Done when' checks, try airplane mode, check Sentry. Only then say "Phase N approved, start Phase N+1".
5. If a phase fails, paste the exact error back and ask for a fix inside the same phase. Do not skip ahead.

## Master context (applies to every phase)

**Product:** FitnessTrek (working name - pick your own final name, colours and images; do not copy another app's branding or assets). A calorie, nutrition and workout tracker for Android and iOS plus a website. Users log food, water, weight and workouts, get a daily calorie and macro budget, browse recipes, scan barcodes and food photos, and see progress charts. There is NO fasting feature; a Workout tab replaces it.

**Navigation:** Bottom tabs: Tracker, Workout, Recipes, Progress. A large center camera button opens Food photo, Barcode and Food label scan.

**Stack:** Mobile: Expo (latest stable SDK), TypeScript strict, Expo Router, TanStack Query, Zustand, expo-image, expo-notifications. Web: Next.js App Router. Backend: Supabase (Postgres, Auth with Google + email, Storage, Edge Functions). Monitoring: Sentry. Monorepo with pnpm workspaces.

**Repo layout:** apps/mobile, apps/web, packages/shared (types, calorie math, validators), supabase/migrations, supabase/functions, data/ (Python pipelines), ml/ (notebooks, evaluation), docs/ (PLAYBOOK.md, STATE.md, TESTING.md, CHANGELOG.md).

## Rules for the agent

1. Work on ONE phase at a time. When the phase is finished, STOP and report. Never start the next phase on your own.
2. Before writing code: restate the phase plan in about 10 lines and list the files you will create or change. If a requirement is ambiguous, ask me instead of guessing.
3. TypeScript strict mode. No 'any'. Shared types and calorie math live in packages/shared only.
4. Every network or database call must have error handling: a typed error, a user-visible message, a retry option where it makes sense, and logger.error() which also reports to Sentry.
5. Never put secrets in client code. Use .env files and keep .env.example up to date.
6. Schema changes only through numbered migrations in supabase/migrations. Never edit an old migration.
7. No fake data in production code paths. Seed scripts are allowed and must be clearly named.
8. Every phase ends with: typecheck, lint and tests passing; the app actually run; a list of what you verified and what you could NOT verify; known issues; updates to docs/STATE.md and CHANGELOG.md.
9. Keep files small and named clearly. Add short comments only where the reason is not obvious.

## PHASE 0 - Foundations

**Prompt:**

- Create the pnpm monorepo: apps/mobile (Expo, TypeScript strict, Expo Router), apps/web (Next.js App Router), packages/shared.
- Add ESLint, Prettier, Vitest (shared + web) and Jest (mobile), plus .env.example for each app.
- Integrate Sentry in mobile and web. Create a logger util (info, warn, error): console in development, Sentry in production.
- Add a global error boundary in the mobile app and a not-found/error page in the web app.
- Add a GitHub Actions workflow running typecheck, lint and tests on every push.
- Create docs/STATE.md (what exists, how to run it) and CHANGELOG.md.

**Done when:**

- [ ] Both apps start locally.
- [ ] CI is green.
- [ ] A deliberate test crash appears in Sentry.
- [ ] docs/STATE.md explains how to run everything.

**Then stop and report. Do not start the next phase.**

## PHASE 1 - Database, auth and onboarding

**Prompt:**

- Create Supabase migrations for: profiles (id = auth user id, gender, height_cm, birth_year, start_weight_kg, goal_weight_kg, target_date, activity_level, units, daily_kcal_goal), foods, food_logs, water_logs, weight_logs, workout_catalog, workout_logs, recipes, recipe_ingredients, favorites, app_logs.
- Every user-owned table has: id uuid (client may generate it), user_id, created_at, updated_at (auto trigger), deleted_at (soft delete). food_logs also stores a snapshot of name, kcal, protein, carbs, fat and serving so old logs never change if the food changes.
- Row Level Security on every table: users read and write only their own rows. foods, recipes, workout_catalog are read-only for authenticated users.
- Mobile: Google and email sign-in, then an onboarding wizard (gender, height, current weight, goal weight, target date, birth year, activity level).
- In packages/shared implement BMR (Mifflin-St Jeor), TDEE, daily calorie goal from the goal weight and target date (never below 1200 kcal/day, warn if below BMR) and a carb/protein/fat split, with unit tests.
- Basic Settings screen (edit profile, units, sign out).

**Done when:**

- [ ] Sign up, onboarding, then a profile row exists.
- [ ] RLS test with two users: user A cannot read or change user B's rows.
- [ ] Calculation unit tests pass.
- [ ] Migrations apply cleanly on a fresh database.

**Then stop and report. Do not start the next phase.**

## PHASE 2 - Food and recipe data pipeline (Python)

**Prompt:**

- In /data write Python scripts that load: USDA FoodData Central CSVs, IFCT (Indian Food Composition Tables) CSV that I will provide, an Open Food Facts subset (barcode, name, nutrients per 100 g), and the Food.com recipes dataset.
- Normalize everything into the foods and recipes tables: name, source, source_id, barcode, kcal/protein/carbs/fat per 100 g, default serving in grams and a serving label. Remove duplicates using a normalized name. Flag outliers (for example kcal over 900 per 100 g).
- Recipes: name, minutes, servings, ingredients, steps, nutrition per serving, diet tags. Use an image only when I provide one; otherwise store null and let the app show a placeholder.
- The loader must be idempotent (safe to re-run), insert in batches, and use the Supabase service key from an environment variable.
- Produce a verification report: row counts per source, null counts, outliers, duplicates removed.
- Never commit raw datasets. Add data/README.md with download links and each dataset's license.

**Done when:**

- [ ] foods has at least 10,000 usable rows with sensible values.
- [ ] Re-running the loader creates no duplicates.
- [ ] Verification report is committed.
- [ ] A search query like 'paneer' and 'pasta' returns correct rows.

**Then stop and report. Do not start the next phase.**

## PHASE 3 - Tracker screen

**Prompt:**

- Build the Tracker tab: week date strip; budget card with a remaining-calories ring, eaten, burned, and carb/protein/fat progress bars; meal sections (Breakfast, Lunch, Dinner, Snacks) each with a suggested kcal share (25/30/30/15 percent).
- Add food: debounced search over foods, pick serving and quantity, log to a meal. Edit and delete a log (swipe).
- Water card (glass steps, ml or fl oz by units). Weight card with Update Weight. Updating weight must recompute the goal.
- Use TanStack Query with optimistic updates and rollback on failure. Add loading skeletons, empty states and error states with a Retry button on every list.
- Query indexes: add the database indexes needed for date-range and name searches.

**Done when:**

- [ ] Logging a food updates the ring and macros instantly.
- [ ] Deleting a log restores the numbers.
- [ ] Search feels instant on a real phone.
- [ ] Killing the app and reopening shows the same data.

**Then stop and report. Do not start the next phase.**

## PHASE 4 - Workouts

**Prompt:**

- Seed workout_catalog from the public MET compendium: at least 80 activities with name, category and MET value.
- Workout tab: Popular, History and My Workout lists with search. Choosing a workout asks for duration in minutes and shows calories burned = MET x weight_kg x hours. Support custom workouts.
- Daily burned calories feed the Tracker budget (remaining = goal - eaten + burned).
- Steps: Android Health Connect through a dev build, behind a feature flag. Provide manual step entry as a fallback. Do not break the app when permission is denied.

**Done when:**

- [ ] Logging 30 minutes of running changes the Tracker numbers correctly.
- [ ] Calories burned matches the formula by hand for 3 workouts.
- [ ] App works with Health Connect denied.

**Then stop and report. Do not start the next phase.**

## PHASE 5 - Recipes

**Prompt:**

- Recipes tab: search, filters (diet preference, meal type, energy range), sections like High Protein and New This Week, Favorites.
- Recipe detail: image, time, kcal, macros, allergens, ingredient list with a servings stepper that scales quantities, steps, and a Log button that creates a food_log.
- Images: use expo-image with disk caching and placeholders. Create an image upload script that resizes to thumb (200 px) and full (800 px) and stores both in Supabase Storage. The database stores paths only.
- Paginate recipe lists (infinite scroll, 20 per page).

**Done when:**

- [ ] Scrolling the list stays smooth.
- [ ] Scaling servings from 4 to 2 halves every ingredient.
- [ ] Logging a recipe appears in the Tracker.
- [ ] Missing images show a placeholder, not a crash.

**Then stop and report. Do not start the next phase.**

## PHASE 6 - Progress and settings

**Prompt:**

- Progress tab: charts for Weight, Calorie Intake (stacked macros), Calories Burned, Steps and Water with Daily / Weekly / Monthly switch, BMI card, streak counter, goal editor.
- Settings: units, reminders (expo-notifications for meals, water, weight), account, Export my data as CSV, Delete my account and all data.
- Do aggregation in SQL views or database functions, not by downloading every log to the phone.

**Done when:**

- [ ] Charts match the raw logs for a test user.
- [ ] Reminders fire at the chosen time.
- [ ] Delete account removes the user's rows and files.

**Then stop and report. Do not start the next phase.**

## PHASE 7 - Offline, sync, errors and logs (hardening)

**Prompt:**

- Persist the TanStack Query cache and add an offline mutation queue: writes made offline are stored and replayed when the network returns. Use client-generated UUIDs and idempotent upserts (on conflict id) so replays never duplicate.
- Conflict rule: last-write-wins using updated_at. Show a small sync status indicator (synced, syncing, offline).
- Create typed error classes (NetworkError, AuthError, ValidationError, ServerError), retry with exponential backoff, and friendly messages.
- Client logging: batch logs (level, screen, message, app version, device) to the app_logs table; set up Sentry releases and source maps; create SQL views for top errors in the last 7 days.
- Write docs/TESTING.md with manual scenarios: airplane mode logging, killing the app mid-write, two devices editing the same day, expired session.
- Add tests for the sync queue and conflict handling.

**Done when:**

- [ ] Log 5 foods in airplane mode, reconnect, all 5 appear once.
- [ ] Two devices show the same data after sync.
- [ ] A forced server error shows a friendly message and appears in Sentry and app_logs.

**Then stop and report. Do not start the next phase.**

## PHASE 8 - Camera: barcode and food photo

**Prompt:**

- Center camera button with modes Food, Barcode, Food label.
- Barcode: scan, look up foods by barcode, fall back to the Open Food Facts API, then to manual entry. Cache every lookup.
- Food photo: Supabase Edge Function recognize-food calls my hosted image model (I will give the endpoint) and returns the top 3 dishes with confidence. The user must confirm the dish and the portion before anything is logged. Never auto-log.
- Nutrition for the confirmed dish comes from the foods table.
- Store scan_logs (image path, predicted label, confirmed label) only if the user enabled a consent toggle in Settings; this becomes future training data.
- Food label OCR is a stretch goal; do it last and only if everything else is stable.
- In /ml add the training notebook and an evaluation report (accuracy, top-3 accuracy, confusion matrix, failure examples).

**Done when:**

- [ ] Scanning 5 real packaged items returns correct kcal.
- [ ] Photo recognition works on 10 test meals with an honest accuracy number in /ml.
- [ ] Camera permission denied is handled gracefully.

**Then stop and report. Do not start the next phase.**

## PHASE 9 - Website

**Prompt:**

- Next.js site on the same Supabase backend, using packages/shared for types and calorie math.
- Pages: landing, login, dashboard (today's log, budget ring, charts), view/edit logs, recipe browser with SEO-friendly recipe pages, settings, data export.
- Fully responsive. Same RLS rules; the website never uses the service key.

**Done when:**

- [ ] A food logged on the phone appears on the website after refresh, and the reverse.
- [ ] Lighthouse performance and accessibility scores are reported.
- [ ] Recipe pages have proper titles and meta tags.

**Then stop and report. Do not start the next phase.**

## PHASE 10 - AI coach and data science features

**Prompt:**

- Edge Function coach: input is a summary of the last 14 days (calories, macros, weight, workouts); output is structured JSON with 3 short, actionable tips. Rate-limit per user, cache once per day, log token usage. Add a visible note that this is not medical advice and never suggest very low calorie targets.
- Weight prediction: simple regression of weight change against net calories in /ml, evaluated honestly on held-out data; show an estimated date to reach the goal weight in Progress.
- Recipe recommender: suggest recipes that fit remaining calories and macros using content-based similarity over macros and diet tags; evaluate with a simple offline metric and document it.
- Every ML feature needs a notebook, a metrics table and a fallback when the model is unavailable.

**Done when:**

- [ ] Coach returns valid JSON every time (schema-validated).
- [ ] Prediction and recommender have documented metrics.
- [ ] Features degrade gracefully when the service is down.

**Then stop and report. Do not start the next phase.**

## PHASE 11 - Release and project report

**Prompt:**

- Add smoke tests with Maestro (login, log food, log workout, open recipe). Fix performance issues: list virtualization, image sizes, cold start time.
- Add privacy policy and terms pages, account deletion flow, and app permission explanations.
- Set up EAS Build for an Android AAB/APK and prepare internal testing. App icon, splash screen and store listing text.
- Generate documentation for my AKTU report: architecture diagram, ER diagram from the migrations, data flow diagrams level 0 to 2, technology list, test report, user manual, limitations and future scope.
- Final QA checklist run-through with results recorded in docs/QA.md.

**Done when:**

- [ ] APK installs on a clean phone and the full flow works.
- [ ] docs/ contains every diagram and the test report.
- [ ] Known limitations are written down honestly.

**Then stop and report. Do not start the next phase.**

## Notes

- Dataset licenses: Recipe1M and some Kaggle datasets are for research or non-commercial use. Fine for a college project; check before any commercial release.
- Do not reuse another app's images, icons, text or name. Generate or source your own images.
- For AKTU 'data science' marking, make sure the ML parts (food recognition, weight prediction, recommender) are visible in the report with real metrics, not just the app screens.
- Keep one Supabase project for development and a separate one for production once you release.
