'use client';

import {
  MEAL_LABELS,
  MEAL_TYPES,
  calculateWorkoutBurnKcal,
  formatIsoDateLocal,
  scaleFoodNutrition,
  shiftIsoDate,
  type FoodItem,
  type FoodLog,
  type MealType,
  type WorkoutCatalogItem,
} from '@fitnesstrek/shared';
import React, { useCallback, useEffect, useState } from 'react';
import { AuthGuardNotice } from '@/components/AuthGuardNotice';
import { useWebAuth } from '@/components/WebAuthProvider';
import {
  createWebFoodLog,
  createWebWaterLog,
  createWebWeightLog,
  createWebWorkoutLog,
  fetchWebDailyLogs,
  fetchWebWorkoutCatalog,
  searchWebFoods,
  softDeleteWebRow,
  updateWebFoodLog,
  type WebDailyLogsData,
} from '@/lib/webService';

export default function LogsPage() {
  const { isLoading, user, profile } = useWebAuth();
  const [dateIso, setDateIso] = useState('');
  const [daily, setDaily] = useState<WebDailyLogsData | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Food search & add
  const [foodQuery, setFoodQuery] = useState('');
  const [foodResults, setFoodResults] = useState<FoodItem[]>([]);
  const [selectedMeal, setSelectedMeal] = useState<MealType>('lunch');

  // Inline Food Log Edit
  const [editingFood, setEditingFood] = useState<FoodLog | null>(null);
  const [editQty, setEditQty] = useState('1');
  const [editMeal, setEditMeal] = useState<MealType>('lunch');

  // Water & Weight inputs
  const [waterMlText, setWaterMlText] = useState('250');
  const [weightKgText, setWeightKgText] = useState('');

  // Workout catalog
  const [workouts, setWorkouts] = useState<WorkoutCatalogItem[]>([]);
  const [selectedWorkoutId, setSelectedWorkoutId] = useState('');
  const [workoutMinsText, setWorkoutMinsText] = useState('30');

  const loadAll = useCallback(async () => {
    if (!user || !profile) return;
    const targetIso = dateIso || formatIsoDateLocal();
    setLoading(true);
    setErrorMsg(null);
    try {
      const [logsData, catalog] = await Promise.all([
        fetchWebDailyLogs(user.id, targetIso, profile.daily_kcal_goal),
        fetchWebWorkoutCatalog(),
      ]);
      setDateIso(targetIso);
      setDaily(logsData);
      setWorkouts(catalog);
      if (!selectedWorkoutId && catalog[0]) {
        setSelectedWorkoutId(catalog[0].id);
      }
      if (!weightKgText && logsData.latestWeightKg) {
        setWeightKgText(String(logsData.latestWeightKg));
      }
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Could not load logs.');
    } finally {
      setLoading(false);
    }
  }, [dateIso, profile, selectedWorkoutId, user, weightKgText]);

  useEffect(() => {
    if (!user || !profile) return;
    const targetIso = dateIso || formatIsoDateLocal();
    let active = true;
    Promise.all([
      fetchWebDailyLogs(user.id, targetIso, profile.daily_kcal_goal),
      fetchWebWorkoutCatalog(),
    ])
      .then(([logsData, catalog]) => {
        if (!active) return;
        setDateIso(targetIso);
        setDaily(logsData);
        setWorkouts(catalog);
        setSelectedWorkoutId((prev) => prev || catalog[0]?.id || '');
        setWeightKgText(
          (prev) => prev || (logsData.latestWeightKg ? String(logsData.latestWeightKg) : ''),
        );
        setErrorMsg(null);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMsg(error instanceof Error ? error.message : 'Could not load logs.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [dateIso, profile, user]);

  const handleFoodSearch = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);
    try {
      setFoodResults(await searchWebFoods(foodQuery));
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Food search failed.');
    }
  };

  const handleAddFood = async (food: FoodItem) => {
    if (!user) return;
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
        logged_at: dateIso || formatIsoDateLocal(),
        meal_type: selectedMeal,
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
      await loadAll();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Could not add food log.');
    }
  };

  const handleSaveFoodEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !editingFood) return;
    const qty = Number(editQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      setErrorMsg('Quantity must be greater than 0.');
      return;
    }
    const factor = qty / Math.max(editingFood.quantity || 1, 0.01);
    setErrorMsg(null);
    try {
      await updateWebFoodLog(editingFood.id, user.id, {
        meal_type: editMeal,
        quantity: qty,
        kcal: Math.round(editingFood.kcal * factor),
        protein: Number((editingFood.protein * factor).toFixed(1)),
        carbs: Number((editingFood.carbs * factor).toFixed(1)),
        fat: Number((editingFood.fat * factor).toFixed(1)),
        serving: editingFood.serving,
      });
      setEditingFood(null);
      await loadAll();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Could not update food log.');
    }
  };

  const handleDeleteRow = async (
    table: 'food_logs' | 'water_logs' | 'weight_logs' | 'workout_logs',
    id: string,
  ) => {
    if (!user) return;
    setErrorMsg(null);
    try {
      await softDeleteWebRow(table, id, user.id);
      await loadAll();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Could not delete entry.');
    }
  };

  const handleAddWater = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user) return;
    const ml = Number(waterMlText);
    if (!Number.isFinite(ml) || ml <= 0) {
      setErrorMsg('Enter positive water amount in ml.');
      return;
    }
    try {
      await createWebWaterLog(user.id, dateIso || formatIsoDateLocal(), Math.round(ml));
      await loadAll();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Could not log water.');
    }
  };

  const handleAddWeight = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user) return;
    const kg = Number(weightKgText);
    if (!Number.isFinite(kg) || kg <= 20 || kg >= 500) {
      setErrorMsg('Weight must be between 21 and 499 kg.');
      return;
    }
    try {
      await createWebWeightLog(user.id, dateIso || formatIsoDateLocal(), Number(kg.toFixed(2)));
      await loadAll();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Could not log weight.');
    }
  };

  const handleAddWorkout = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !profile) return;
    const item = workouts.find((w) => w.id === selectedWorkoutId);
    const mins = Number(workoutMinsText);
    if (!item || !Number.isFinite(mins) || mins <= 0) {
      setErrorMsg('Select a workout and duration in minutes.');
      return;
    }
    const weightKg = daily?.latestWeightKg ?? profile.start_weight_kg ?? 70;
    const burned = calculateWorkoutBurnKcal({
      met: item.met,
      weightKg,
      durationMinutes: mins,
    });
    try {
      await createWebWorkoutLog({
        id: crypto.randomUUID(),
        user_id: user.id,
        workout_catalog_id: item.id,
        name: item.name,
        category: item.category,
        met: item.met,
        duration_minutes: Math.round(mins),
        burned_kcal: burned,
        steps: null,
        logged_at: dateIso || formatIsoDateLocal(),
      });
      await loadAll();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Could not log workout.');
    }
  };

  if (isLoading) {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-12 text-slate-300">Loading logs...</main>
    );
  }
  if (!user) {
    return <AuthGuardNotice title="Sign in to view and edit logs" />;
  }
  if (!profile) {
    return (
      <AuthGuardNotice
        title="Profile setup required"
        description="Save your profile in Settings first."
        ctaHref="/settings"
        ctaLabel="Open Settings"
      />
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-50">View &amp; Edit Logs</h1>
          <p className="text-sm text-slate-400">
            Changes sync immediately with the mobile app under your Supabase account.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDateIso((d) => shiftIsoDate(d || formatIsoDateLocal(), -1))}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-800"
          >
            ← Prev
          </button>
          <input
            type="date"
            aria-label="Log date"
            value={dateIso}
            onChange={(e) => setDateIso(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-100"
          />
          <button
            type="button"
            onClick={() => setDateIso((d) => shiftIsoDate(d || formatIsoDateLocal(), 1))}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-800"
          >
            Next →
          </button>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-bold text-emerald-300"
          >
            {loading ? 'Loading...' : 'Refresh'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <p
          role="alert"
          className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-200"
        >
          {errorMsg}
        </p>
      )}

      {editingFood && (
        <form
          onSubmit={(e) => void handleSaveFoodEdit(e)}
          className="space-y-3 rounded-2xl border border-emerald-500/50 bg-slate-900 p-5"
        >
          <h2 className="text-base font-bold text-emerald-300">Editing: {editingFood.name}</h2>
          <div className="flex flex-wrap gap-3">
            <div>
              <label htmlFor="edit-food-meal" className="block text-xs text-slate-400">
                Meal
              </label>
              <select
                id="edit-food-meal"
                value={editMeal}
                onChange={(e) => setEditMeal(e.target.value as MealType)}
                className="mt-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-slate-100"
              >
                {MEAL_TYPES.map((m) => (
                  <option key={m} value={m}>
                    {MEAL_LABELS[m]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="edit-food-qty" className="block text-xs text-slate-400">
                Quantity
              </label>
              <input
                id="edit-food-qty"
                type="number"
                step="0.25"
                min="0.25"
                value={editQty}
                onChange={(e) => setEditQty(e.target.value)}
                className="mt-1 w-28 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-slate-100"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              className="rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-bold text-slate-950"
            >
              Save Changes
            </button>
            <button
              type="button"
              onClick={() => setEditingFood(null)}
              className="rounded-lg border border-slate-700 px-4 py-1.5 text-xs font-semibold text-slate-300"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-100">Food Logs</h2>
            <select
              aria-label="Meal for new food"
              value={selectedMeal}
              onChange={(e) => setSelectedMeal(e.target.value as MealType)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-semibold text-slate-200"
            >
              {MEAL_TYPES.map((m) => (
                <option key={m} value={m}>
                  {MEAL_LABELS[m]}
                </option>
              ))}
            </select>
          </div>

          <form onSubmit={(e) => void handleFoodSearch(e)} className="flex gap-2">
            <input
              type="text"
              value={foodQuery}
              onChange={(e) => setFoodQuery(e.target.value)}
              placeholder="Search foods to add..."
              aria-label="Search foods catalog"
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
            />
            <button
              type="submit"
              className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-bold text-slate-950"
            >
              Search
            </button>
          </form>

          {foodResults.length > 0 && (
            <ul className="max-h-48 space-y-2 overflow-y-auto">
              {foodResults.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm"
                >
                  <span>
                    {item.name} ({Math.round(item.kcal_per_100g)} kcal/100g)
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleAddFood(item)}
                    className="rounded-lg bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300"
                  >
                    + Add
                  </button>
                </li>
              ))}
            </ul>
          )}

          <ul className="space-y-2">
            {(daily?.foodLogs ?? []).map((log) => (
              <li
                key={log.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm"
              >
                <div>
                  <p className="font-semibold text-slate-100">{log.name}</p>
                  <p className="text-xs text-slate-400">
                    {MEAL_LABELS[log.meal_type]} · qty {log.quantity} · {Math.round(log.kcal)} kcal
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingFood(log);
                      setEditMeal(log.meal_type);
                      setEditQty(String(log.quantity));
                    }}
                    className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-200"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteRow('food_logs', log.id)}
                    className="rounded-lg border border-red-500/40 px-2.5 py-1 text-xs font-semibold text-red-300"
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
            {(daily?.foodLogs ?? []).length === 0 && (
              <p className="text-sm text-slate-400">No food entries on {dateIso}.</p>
            )}
          </ul>
        </section>

        <div className="space-y-6">
          <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-6">
            <h2 className="text-lg font-bold text-slate-100">Water &amp; Weight Logs</h2>
            <form onSubmit={(e) => void handleAddWater(e)} className="flex gap-2">
              <input
                type="number"
                min="1"
                value={waterMlText}
                onChange={(e) => setWaterMlText(e.target.value)}
                aria-label="Water ml"
                className="w-32 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              />
              <button
                type="submit"
                className="rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950"
              >
                + Log Water (ml)
              </button>
            </form>
            <ul className="space-y-1.5">
              {(daily?.waterLogs ?? []).map((w) => (
                <li
                  key={w.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs"
                >
                  <span>{w.amount_ml} ml</span>
                  <button
                    type="button"
                    onClick={() => void handleDeleteRow('water_logs', w.id)}
                    className="text-red-300 hover:underline"
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>

            <form onSubmit={(e) => void handleAddWeight(e)} className="flex gap-2 pt-2">
              <input
                type="number"
                step="0.1"
                value={weightKgText}
                onChange={(e) => setWeightKgText(e.target.value)}
                placeholder="kg"
                aria-label="Weight in kg"
                className="w-32 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              />
              <button
                type="submit"
                className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950"
              >
                + Log Weight (kg)
              </button>
            </form>
            <ul className="space-y-1.5">
              {(daily?.weightLogs ?? []).map((wt) => (
                <li
                  key={wt.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs"
                >
                  <span>{wt.weight_kg} kg</span>
                  <button
                    type="button"
                    onClick={() => void handleDeleteRow('weight_logs', wt.id)}
                    className="text-red-300 hover:underline"
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-6">
            <h2 className="text-lg font-bold text-slate-100">Workout Logs</h2>
            <form onSubmit={(e) => void handleAddWorkout(e)} className="flex flex-wrap gap-2">
              <select
                aria-label="Select workout"
                value={selectedWorkoutId}
                onChange={(e) => setSelectedWorkoutId(e.target.value)}
                className="min-w-[180px] flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              >
                {workouts.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.met} MET)
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                value={workoutMinsText}
                onChange={(e) => setWorkoutMinsText(e.target.value)}
                aria-label="Duration minutes"
                className="w-24 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              />
              <button
                type="submit"
                className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950"
              >
                + Log Workout
              </button>
            </form>
            <ul className="space-y-1.5">
              {(daily?.workoutLogs ?? []).map((wo) => (
                <li
                  key={wo.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs"
                >
                  <span>
                    {wo.name} · {wo.duration_minutes} min · {Math.round(wo.burned_kcal)} kcal burned
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDeleteRow('workout_logs', wo.id)}
                    className="text-red-300 hover:underline"
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </main>
  );
}
