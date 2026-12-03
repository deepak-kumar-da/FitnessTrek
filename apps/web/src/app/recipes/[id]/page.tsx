import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import { RecipeDetailClient } from '@/components/RecipeDetailClient';
import { fetchRecipeByIdPublic, getWebRecipeImageUrl } from '@/lib/webService';

interface RecipePageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: RecipePageProps): Promise<Metadata> {
  const { id } = await params;
  const recipe = await fetchRecipeByIdPublic(id);

  if (!recipe) {
    return {
      title: 'Recipe Details',
      description:
        'Explore calorie-verified FitnessTrek recipes with scalable ingredients and macro breakdowns.',
    };
  }

  const description = `${recipe.name}: ${Math.round(recipe.kcal_per_serving)} kcal, ${Math.round(
    recipe.protein_per_serving,
  )}g protein, ${Math.round(recipe.carbs_per_serving)}g carbs, ${Math.round(
    recipe.fat_per_serving,
  )}g fat per serving.`;
  const imageUrl = getWebRecipeImageUrl(recipe, true);

  return {
    title: `${recipe.name} — Recipe & Nutrition`,
    description,
    openGraph: {
      title: `${recipe.name} | FitnessTrek`,
      description,
      type: 'article',
      ...(imageUrl ? { images: [{ url: imageUrl, alt: recipe.name }] } : {}),
    },
    twitter: {
      card: imageUrl ? 'summary_large_image' : 'summary',
      title: `${recipe.name} | FitnessTrek`,
      description,
    },
  };
}

async function RecipePageContent({ params }: RecipePageProps) {
  const { id } = await params;
  const recipe = await fetchRecipeByIdPublic(id);
  const imageUrl = recipe ? getWebRecipeImageUrl(recipe, true) : null;

  const jsonLd = recipe
    ? {
        '@context': 'https://schema.org',
        '@type': 'Recipe',
        name: recipe.name,
        ...(imageUrl ? { image: [imageUrl] } : {}),
        recipeYield: `${recipe.servings} servings`,
        nutrition: {
          '@type': 'NutritionInformation',
          calories: `${Math.round(recipe.kcal_per_serving)} calories`,
          proteinContent: `${Math.round(recipe.protein_per_serving)} g`,
          carbohydrateContent: `${Math.round(recipe.carbs_per_serving)} g`,
          fatContent: `${Math.round(recipe.fat_per_serving)} g`,
        },
        recipeIngredient: recipe.ingredients.map((i) => i.name),
        recipeInstructions: recipe.steps.map((text, idx) => ({
          '@type': 'HowToStep',
          position: idx + 1,
          text,
        })),
      }
    : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      <RecipeDetailClient recipeId={id} initialRecipe={recipe} />
    </>
  );
}

export default function RecipeDetailPage({ params }: RecipePageProps) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-4xl px-4 py-12 text-slate-300">
          Loading recipe...
        </main>
      }
    >
      <RecipePageContent params={params} />
    </Suspense>
  );
}
