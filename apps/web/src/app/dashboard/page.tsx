'use client';

import {
  MEAL_LABELS,
  MEAL_TYPES,
  formatIsoDateLocal,
  predictGoalWeightDate,
  recommendRecipesForRemaining,
  scaleFoodNutrition,
  type CoachResponse,
  type FoodItem,
  type MealType,
  type ProgressGranularity,
  type ProgressOverview,
  type ProgressSeriesPoint,
  type Recipe,
} from '@fitnesstrek/shared';
import Link from 'next/link';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthGuardNotice } from '@/components/AuthGuardNotice';
import {
  WebCalorieBudgetRing,
  WebMacroBars,
  WebProgressCharts,
} from '@/components/BudgetRingAndCharts';
import { useWebAuth } from '@/components/WebAuthProvider';
import {
  createWebFoodLog,
  createWebWaterLog,
  fetchWebCoachAdvice,
  fetchWebDailyLogs,
  fetchWebProgressOverview,
  fetchWebProgressSeries,
  fetchWebRecipes,
  searchWebFoods,
  type WebDailyLogsData,
} from '@/lib/webService';

const GRANULARITIES: readonly { value: ProgressGranularity; label: string }[] = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
];

export default function DashboardPage() {
  const { isLoading, user, profile } = useWebAuth();
  const [todayIso, setTodayIso] = useState('');

  const [dailyData, setDailyData] = useState<WebDailyLogsData | null>(null);
  const [overview, setOverview] = useState<ProgressOverview | null>(null);
  const [series, setSeries] = useState<ProgressSeriesPoint[]>([]);
  const [coach, setCoach] = useState<CoachResponse | null>(null);
  const [recipesCatalog, setRecipesCatalog] = useState<Recipe[]>([]);
  const [granularity, setGranularity] = useState<ProgressGranularity>('daily');
  const [loadingDash, setLoadingDash] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Quick food log state on dashboard
  const [foodQuery, setFoodQuery] = useState('');
  const [foodResults, setFoodResults] = useState<FoodItem[]>([]);
  const [quickMeal, setQuickMeal] = useState<MealType>('lunch');
  const [savingAction, setSavingAction] = useState(false);

  const [refreshTick, setRefreshTick] = useState(0);

  const loadDashboard = useCallback(async () => {
    if (!user || !profile) {
      return;
    }
    const targetIso = todayIso || formatIsoDateLocal();
    setLoadingDash(true);
    setErrorMsg(null);
    try {
      const [daily, ov, sr] = await Promise.all([
        fetchWebDailyLogs(user.id, targetIso, profile.daily_kcal_goal),
        fetchWebProgressOverview(profile, targetIso),
        fetchWebProgressSeries(granularity, targetIso),
      ]);
      setTodayIso(targetIso);
      setDailyData(daily);
      setOverview(ov);
      setSeries(sr);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Failed to load dashboard.');
    } finally {
      setLoadingDash(false);
    }
  }, [granularity, profile, todayIso, user]);

  useEffect(() => {
    if (!user || !profile) {
      return;
    }
    const targetIso = todayIso || formatIsoDateLocal();
    let active = true;
    Promise.all([
      fetchWebDailyLogs(user.id, targetIso, profile.daily_kcal_goal),
      fetchWebProgressOverview(profile, targetIso),
      fetchWebProgressSeries(granularity, targetIso),
      fetchWebRecipes({}),
    ])
      .then(([daily, ov, sr, catalogRecipes]) => {
        if (!active) return;
        setTodayIso(targetIso);
        setDailyData(daily);
        setOverview(ov);
        setSeries(sr);
        setRecipesCatalog(catalogRecipes);
        setErrorMsg(null);
        void fetchWebCoachAdvice({
          dateIso: targetIso,
          dailyKcalGoal: profile.daily_kcal_goal,
          series: sr,
        }).then((advice) => {
          if (active) setCoach(advice);
        });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMsg(error instanceof Error ? error.message : 'Failed to load dashboard.');
      })
      .finally(() => {
        if (active) setLoadingDash(false);
      });
    return () => {
      active = false;
    };
  }, [granularity, profile, refreshTick, todayIso, user]);

  void refreshTick;

  const weightForecast = useMemo(() => {
    if (!profile) return null;
    return predictGoalWeightDate({
      currentWeightKg: overview?.latestWeightKg ?? profile.start_weight_kg,
      goalWeightKg: profile.goal_weight_kg,
      dailyKcalGoal: profile.daily_kcal_goal,
      series,
      referenceDateIso: todayIso || undefined,
    });
  }, [overview?.latestWeightKg, profile, series, todayIso]);

  const recommendedRecipes = useMemo(() => {
    if (!dailyData || recipesCatalog.length === 0) return [];
    return recommendRecipesForRemaining({
      recipes: recipesCatalog,
      remainingKcal: Math.max(200, dailyData.summary.remainingKcal),
      macroTargets: dailyData.summary.macroTargets,
      actualMacros: {
        carbsG: dailyData.summary.carbsG,
        proteinG: dailyData.summary.proteinG,
        fatG: dailyData.summary.fatG,
      },
      topK: 3,
    });
  }, [dailyData, recipesCatalog]);

  const handleSearchFoods = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    setErrorMsg(null);
    try {
      const matches = await searchWebFoods(foodQuery);
      setFoodResults(matches);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Could not search foods.');
    }
  };

  const handleQuickAddFood = async (food: FoodItem): Promise<void> => {
    if (!user) return;
    setSavingAction(true);
    setErrorMsg(null);
    try {
      const scaled = scaleFoodNutrition({
        kcalPer100g: food.kcal_per_100g,
        proteinPer100g: food.protein_per_100g,
        carbsPer100g: food.carbs_per_100g,
        fatPer100g: food.fat_per_100g,
        servingG: food.default_serving_g || 100,
        quantity: 1,
      });
      await createWebFoodLog({
        id: crypto.randomUUID(),
        user_id: user.id,
        food_id: food.id,
        logged_at: todayIso || formatIsoDateLocal(),
        meal_type: quickMeal,
        quantity: 1,
        name: food.name,
        kcal: scaled.kcal,
        protein: scaled.protein,
        carbs: scaled.carbs,
        fat: scaled.fat,
        serving: food.serving_label || `${Math.round(food.default_serving_g || 100)} g`,
      });
      setFoodResults([]);
      setFoodQuery('');
      await loadDashboard();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Could not log food.');
    } finally {
      setSavingAction(false);
    }
  };

  const handleQuickWater = async (): Promise<void> => {
    if (!user) return;
    setSavingAction(true);
    setErrorMsg(null);
    try {
      await createWebWaterLog(user.id, todayIso || formatIsoDateLocal(), 250);
      await loadDashboard();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Could not add water.');
    } finally {
      setSavingAction(false);
    }
  };

  if (isLoading) {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-12 text-slate-300">
        Loading dashboard...
      </main>
    );
  }

  if (!user) {
    return <AuthGuardNotice title="Sign in to view your Dashboard" />;
  }

  if (!profile) {
    return (
      <AuthGuardNotice
        title="Complete your profile setup"
        description="Save your height, weight, goal, and activity level in Settings to unlock calorie budgets and charts."
        ctaHref="/settings"
        ctaLabel="Open Settings"
      />
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-50 sm:text-3xl">
            Today&apos;s Dashboard
          </h1>
          <p className="text-sm text-slate-400">Date: {todayIso}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setLoadingDash(true);
              setRefreshTick((t) => t + 1);
            }}
            disabled={loadingDash}
            className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            {loadingDash ? 'Refreshing...' : 'Refresh'}
          </button>
          <button
            type="button"
            onClick={() => void handleQuickWater()}
            disabled={savingAction}
            className="rounded-xl bg-sky-500/20 px-3.5 py-2 text-xs font-bold text-sky-300 hover:bg-sky-500/30"
          >
            +250 ml Water
          </button>
          <Link
            href="/logs"
            className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
          >
            View / Edit Logs
          </Link>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-200"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="rounded-lg bg-red-500 px-3 py-1 text-xs font-bold text-white"
          >
            Retry
          </button>
        </div>
      )}

      {dailyData && (
        <section
          aria-labelledby="budget-heading"
          className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-6"
        >
          <h2 id="budget-heading" className="text-lg font-bold text-slate-100">
            Daily Calorie &amp; Macro Budget
          </h2>
          <WebCalorieBudgetRing summary={dailyData.summary} />
          <WebMacroBars summary={dailyData.summary} />
        </section>
      )}

      {overview && (
        <section className="grid gap-4 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
            <p className="text-xs text-slate-400">BMI</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-100">{overview.bmi.toFixed(1)}</p>
            <p className="text-xs font-semibold text-emerald-400">{overview.bmiCategory}</p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
            <p className="text-xs text-slate-400">Latest Weight</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-100">
              {overview.latestWeightKg.toFixed(1)} kg
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
            <p className="text-xs text-slate-400">Current Streak</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-400">
              {overview.currentStreakDays} days
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
            <p className="text-xs text-slate-400">Water Today</p>
            <p className="mt-1 text-2xl font-extrabold text-sky-400">
              {dailyData?.summary.waterMl ?? 0} ml
            </p>
          </div>
        </section>
      )}

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-100">Quick Log Food</h2>
            <select
              aria-label="Select meal for quick log"
              value={quickMeal}
              onChange={(e) => setQuickMeal(e.target.value as MealType)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-semibold text-slate-200"
            >
              {MEAL_TYPES.map((m) => (
                <option key={m} value={m}>
                  {MEAL_LABELS[m]}
                </option>
              ))}
            </select>
          </div>

          <form onSubmit={(e) => void handleSearchFoods(e)} className="flex gap-2">
            <input
              type="text"
              value={foodQuery}
              onChange={(e) => setFoodQuery(e.target.value)}
              placeholder="Search foods catalog (e.g., oatmeal, banana)..."
              aria-label="Search foods to quick log"
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100"
            />
            <button
              type="submit"
              className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-emerald-400"
            >
              Search
            </button>
          </form>

          {foodResults.length > 0 && (
            <ul className="max-h-56 space-y-2 overflow-y-auto">
              {foodResults.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-100">{item.name}</p>
                    <p className="text-xs text-slate-400">
                      {Math.round(item.kcal_per_100g)} kcal / 100g ({item.serving_label})
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={savingAction}
                    onClick={() => void handleQuickAddFood(item)}
                    className="rounded-lg bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300 hover:bg-emerald-500/30"
                  >
                    + Log
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-100">Today&apos;s Meals</h2>
            <Link href="/logs" className="text-xs font-semibold text-emerald-400 hover:underline">
              Edit all logs →
            </Link>
          </div>
          {!dailyData || dailyData.foodLogs.length === 0 ? (
            <p className="text-sm text-slate-400">
              No food logged today yet. Items logged on your phone appear here on refresh.
            </p>
          ) : (
            <ul className="space-y-2">
              {dailyData.foodLogs.slice(0, 6).map((log) => (
                <li
                  key={log.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-100">{log.name}</p>
                    <p className="text-xs text-slate-400">
                      {MEAL_LABELS[log.meal_type]} · {log.serving}
                    </p>
                  </div>
                  <span className="font-bold text-emerald-400">{Math.round(log.kcal)} kcal</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-100">Progress Charts</h2>
          <div className="flex gap-1 rounded-xl border border-slate-800 bg-slate-900 p-1">
            {GRANULARITIES.map((g) => (
              <button
                key={g.value}
                type="button"
                onClick={() => setGranularity(g.value)}
                className={`rounded-lg px-3 py-1 text-xs font-bold ${
                  granularity === g.value
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>
        <WebProgressCharts points={series} />
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-100">AI Wellness Coach</h2>
              <p className="text-xs text-emerald-400">
                {coach?.source === 'llm'
                  ? coach.cached
                    ? 'Cached daily insights'
                    : 'Personalized LLM coach'
                  : 'Safe offline/rule coach'}
              </p>
            </div>
            {weightForecast && (
              <div className="text-right">
                <p className="text-[11px] text-slate-400">Estimated Goal Date</p>
                <p className="text-sm font-extrabold text-sky-400">
                  {weightForecast.estimatedDateIso ?? 'Need 3+ logs'}
                </p>
              </div>
            )}
          </div>

          {coach && (
            <ul className="space-y-2">
              {coach.tips.map((tip, idx) => (
                <li
                  key={`${tip.title}-${idx}`}
                  className="rounded-xl border border-slate-800 bg-slate-950 p-3 text-sm"
                >
                  <p className="font-bold text-slate-100">
                    {idx + 1}. {tip.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-300">{tip.action}</p>
                </li>
              ))}
            </ul>
          )}

          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-200">
            {coach?.disclaimer ??
              'For general wellness information only — not medical or clinical nutrition advice.'}
          </p>
        </div>

        <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-100">Recommended Recipes For Today</h2>
            <Link
              href="/recipes"
              className="text-xs font-semibold text-emerald-400 hover:underline"
            >
              Browse all →
            </Link>
          </div>
          {recommendedRecipes.length === 0 ? (
            <p className="text-sm text-slate-400">
              Recipe recommendations appear once catalog recipes are loaded.
            </p>
          ) : (
            <ul className="space-y-2">
              {recommendedRecipes.map((rec) => (
                <li key={rec.recipe.id}>
                  <Link
                    href={`/recipes/${rec.recipe.id}`}
                    className="block rounded-xl border border-slate-800 bg-slate-950 p-3 transition hover:border-emerald-500/50"
                  >
                    <p className="text-sm font-bold text-slate-100">{rec.recipe.name}</p>
                    <p className="text-xs text-emerald-400">{rec.fitReason}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </main>
  );
}
