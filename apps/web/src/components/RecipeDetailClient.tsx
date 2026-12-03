'use client';

import {
  MEAL_LABELS,
  MEAL_TYPES,
  scaleRecipeIngredients,
  scaleRecipeNutrition,
  type MealType,
  type RecipeWithIngredients,
} from '@fitnesstrek/shared';
import Link from 'next/link';
import React, { useEffect, useMemo, useState } from 'react';
import { useWebAuth } from '@/components/WebAuthProvider';
import {
  fetchRecipeByIdClient,
  getWebRecipeImageUrl,
  logRecipeToWebTracker,
} from '@/lib/webService';

export function RecipeDetailClient({
  recipeId,
  initialRecipe,
}: {
  recipeId: string;
  initialRecipe: RecipeWithIngredients | null;
}) {
  const { user } = useWebAuth();
  const [recipe, setRecipe] = useState<RecipeWithIngredients | null>(initialRecipe);
  const [loading, setLoading] = useState(!initialRecipe);
  const [servingsCount, setServingsCount] = useState(() => initialRecipe?.servings ?? 1);
  const [mealType, setMealType] = useState<MealType>('lunch');
  const [logging, setLogging] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialRecipe) return;
    let active = true;
    void fetchRecipeByIdClient(recipeId)
      .then((loaded) => {
        if (active && loaded) {
          setRecipe(loaded);
          setServingsCount(loaded.servings || 1);
        }
      })
      .catch((err) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Could not load recipe.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialRecipe, recipeId]);

  const scaledNutrition = useMemo(() => {
    if (!recipe) return null;
    return scaleRecipeNutrition(recipe, Math.max(1, servingsCount));
  }, [recipe, servingsCount]);

  const scaledIngredients = useMemo(() => {
    if (!recipe) return [];
    return scaleRecipeIngredients(
      recipe.ingredients,
      Math.max(1, recipe.servings || 1),
      Math.max(1, servingsCount),
    );
  }, [recipe, servingsCount]);

  const handleLogRecipe = async (): Promise<void> => {
    if (!user || !recipe) return;
    setLogging(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await logRecipeToWebTracker({
        userId: user.id,
        recipe,
        servingsCount,
        mealType,
      });
      setStatusMsg(`Logged ${recipe.name} to ${MEAL_LABELS[mealType]}.`);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Could not log recipe.');
    } finally {
      setLogging(false);
    }
  };

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-12 text-slate-300">Loading recipe...</main>
    );
  }

  if (!recipe) {
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-12">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center">
          <h1 className="text-2xl font-bold text-slate-100">Recipe not found</h1>
          <Link
            href="/recipes"
            className="mt-4 inline-block rounded-xl bg-emerald-500 px-4 py-2 text-sm font-bold text-slate-950"
          >
            Back to Recipes
          </Link>
        </div>
      </main>
    );
  }

  const imageUrl = getWebRecipeImageUrl(recipe, true);

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <Link href="/recipes" className="text-sm font-semibold text-emerald-400 hover:underline">
        ← Back to Recipes
      </Link>

      <article className="space-y-6 rounded-3xl border border-slate-800 bg-slate-900 p-6 sm:p-8">
        {imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt={recipe.name} className="h-64 w-full rounded-2xl object-cover" />
        )}

        <header className="space-y-2">
          <h1 className="text-3xl font-extrabold text-slate-50">{recipe.name}</h1>
          <p className="text-sm text-slate-400">
            {recipe.minutes ? `${recipe.minutes} min · ` : ''}Base servings: {recipe.servings}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {recipe.diet_tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-emerald-500/15 px-3 py-0.5 text-xs font-semibold text-emerald-300"
              >
                {tag}
              </span>
            ))}
          </div>
        </header>

        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-950 p-4">
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold text-slate-200">Servings:</span>
            <button
              type="button"
              onClick={() => setServingsCount((s) => Math.max(1, s - 1))}
              aria-label="Decrease servings"
              className="h-8 w-8 rounded-lg border border-slate-700 bg-slate-900 font-bold text-slate-100"
            >
              -
            </button>
            <span className="min-w-[24px] text-center font-bold text-emerald-400">
              {servingsCount}
            </span>
            <button
              type="button"
              onClick={() => setServingsCount((s) => s + 1)}
              aria-label="Increase servings"
              className="h-8 w-8 rounded-lg border border-slate-700 bg-slate-900 font-bold text-slate-100"
            >
              +
            </button>
          </div>

          {scaledNutrition && (
            <p className="text-sm font-bold text-slate-100">
              {scaledNutrition.kcal} kcal · P {scaledNutrition.protein}g · C {scaledNutrition.carbs}
              g · F {scaledNutrition.fat}g
            </p>
          )}
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-100">Ingredients</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-300">
            {scaledIngredients.map((ing) => (
              <li key={ing.id}>{ing.displayText}</li>
            ))}
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-100">Instructions</h2>
          <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-slate-300">
            {recipe.steps.map((step, index) => (
              <li key={index}>{step}</li>
            ))}
          </ol>
        </section>

        <section className="space-y-3 border-t border-slate-800 pt-4">
          {user ? (
            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Meal to log recipe"
                value={mealType}
                onChange={(e) => setMealType(e.target.value as MealType)}
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              >
                {MEAL_TYPES.map((m) => (
                  <option key={m} value={m}>
                    {MEAL_LABELS[m]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={logging}
                onClick={() => void handleLogRecipe()}
                className="rounded-xl bg-emerald-500 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-emerald-400"
              >
                {logging ? 'Logging...' : 'Log Recipe to Tracker'}
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="inline-block rounded-xl bg-emerald-500 px-4 py-2 text-sm font-bold text-slate-950"
            >
              Sign in to log this recipe
            </Link>
          )}

          {statusMsg && <p className="text-xs font-semibold text-emerald-400">{statusMsg}</p>}
          {errorMsg && (
            <p role="alert" className="text-xs font-semibold text-red-300">
              {errorMsg}
            </p>
          )}
        </section>
      </article>
    </main>
  );
}
