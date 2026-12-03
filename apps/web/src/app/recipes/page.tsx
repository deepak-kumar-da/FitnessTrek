'use client';

import {
  RECIPE_DIET_FILTERS,
  RECIPE_ENERGY_FILTERS,
  RECIPE_MEAL_FILTERS,
  type Recipe,
  type RecipeEnergyRange,
} from '@fitnesstrek/shared';
import Link from 'next/link';
import React, { useEffect, useState } from 'react';
import { fetchWebRecipes, getWebRecipeImageUrl } from '@/lib/webService';

export default function RecipesBrowserPage() {
  const [query, setQuery] = useState('');
  const [dietTag, setDietTag] = useState<string>('');
  const [mealType, setMealType] = useState<string>('');
  const [energyRange, setEnergyRange] = useState<RecipeEnergyRange>('all');
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchWebRecipes({
      query: query.trim() || undefined,
      dietTag: dietTag || null,
      mealType: mealType || null,
      energyRange,
    })
      .then((items) => {
        if (!active) return;
        setRecipes(items);
        setErrorMsg(null);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMsg(error instanceof Error ? error.message : 'Could not load recipes.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [dietTag, energyRange, mealType, query]);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-50">Healthy Recipe Browser</h1>
        <p className="mt-1 text-sm text-slate-400">
          Search verified nutrition recipes with scalable ingredients and direct SEO recipe links.
        </p>
      </div>

      <section
        aria-label="Recipe filters"
        className="grid gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:grid-cols-4"
      >
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search recipes..."
          aria-label="Search recipes"
          className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100"
        />

        <select
          aria-label="Filter by diet"
          value={dietTag}
          onChange={(e) => setDietTag(e.target.value)}
          className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
        >
          <option value="">All diets</option>
          {RECIPE_DIET_FILTERS.map((tag) => (
            <option key={tag} value={tag}>
              {tag}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by meal type"
          value={mealType}
          onChange={(e) => setMealType(e.target.value)}
          className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
        >
          <option value="">All meals</option>
          {RECIPE_MEAL_FILTERS.map((meal) => (
            <option key={meal} value={meal}>
              {meal}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by calories"
          value={energyRange}
          onChange={(e) => setEnergyRange(e.target.value as RecipeEnergyRange)}
          className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
        >
          {RECIPE_ENERGY_FILTERS.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200"
        >
          {errorMsg}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-400">Loading recipes...</p>
      ) : recipes.length === 0 ? (
        <p className="rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center text-sm text-slate-400">
          No matching recipes found. Adjust filters or search terms.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {recipes.map((recipe) => {
            const imgUrl = getWebRecipeImageUrl(recipe);
            return (
              <Link
                key={recipe.id}
                href={`/recipes/${recipe.id}`}
                className="group flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 transition hover:border-emerald-500/60"
              >
                {imgUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imgUrl}
                    alt={recipe.name}
                    className="h-44 w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-44 w-full items-center justify-center bg-slate-950 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    FitnessTrek Recipe
                  </div>
                )}
                <div className="flex flex-1 flex-col gap-2 p-4">
                  <h2 className="text-base font-bold text-slate-100 group-hover:text-emerald-300">
                    {recipe.name}
                  </h2>
                  <p className="text-xs font-semibold text-emerald-400">
                    {Math.round(recipe.kcal_per_serving)} kcal / serving · P{' '}
                    {Math.round(recipe.protein_per_serving)}g · C{' '}
                    {Math.round(recipe.carbs_per_serving)}g · F {Math.round(recipe.fat_per_serving)}
                    g
                  </p>
                  {recipe.diet_tags.length > 0 && (
                    <div className="mt-auto flex flex-wrap gap-1.5 pt-2">
                      {recipe.diet_tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-medium text-slate-300"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </main>
  );
}
