import {
  RECIPE_PAGE_SIZE,
  buildRecipeImageUrl,
  normalizeFoodSearchQuery,
  type Recipe,
  type RecipeFilterOptions,
  type RecipeIngredient,
  type RecipeWithIngredients,
} from '@fitnesstrek/shared';
import { getSupabaseClient } from './supabase';
import { mapSupabaseError } from './supabaseErrors';

export interface RecipeSectionsData {
  highProtein: Recipe[];
  newThisWeek: Recipe[];
  favoriteIds: string[];
}

export interface RecipesPageResult {
  items: Recipe[];
  nextOffset: number | null;
}

const RECIPE_DETAIL_COLUMNS =
  'id,name,normalized_name,source,source_id,minutes,servings,steps,kcal_per_serving,protein_per_serving,carbs_per_serving,fat_per_serving,diet_tags,allergens,meal_types,thumb_path,full_path,created_at,updated_at';

// List queries omit heavy TOASTed JSONB/detail fields (steps, allergens, source metadata, full_path).
const RECIPE_LIST_COLUMNS =
  'id,name,normalized_name,minutes,servings,kcal_per_serving,protein_per_serving,carbs_per_serving,fat_per_serving,diet_tags,meal_types,thumb_path,created_at,updated_at';

export function resolveRecipeImageUrl(storagePath: string | null | undefined): string | null {
  return buildRecipeImageUrl(process.env.EXPO_PUBLIC_SUPABASE_URL, storagePath);
}

function normalizeRecipeRow(raw: Record<string, unknown>): Recipe {
  const rawSteps = raw.steps;
  const steps = Array.isArray(rawSteps)
    ? rawSteps.map((step) => String(step)).filter((step) => step.trim().length > 0)
    : [];

  return {
    id: String(raw.id),
    name: String(raw.name ?? ''),
    normalized_name: String(raw.normalized_name ?? ''),
    source: String(raw.source ?? ''),
    source_id: String(raw.source_id ?? ''),
    minutes: raw.minutes !== null && raw.minutes !== undefined ? Number(raw.minutes) : null,
    servings: Math.max(1, Number(raw.servings ?? 1)),
    steps,
    kcal_per_serving: Number(raw.kcal_per_serving ?? 0),
    protein_per_serving: Number(raw.protein_per_serving ?? 0),
    carbs_per_serving: Number(raw.carbs_per_serving ?? 0),
    fat_per_serving: Number(raw.fat_per_serving ?? 0),
    diet_tags: Array.isArray(raw.diet_tags) ? raw.diet_tags.map(String) : [],
    allergens: Array.isArray(raw.allergens) ? raw.allergens.map(String) : [],
    meal_types: Array.isArray(raw.meal_types) ? raw.meal_types.map(String) : [],
    thumb_path: raw.thumb_path ? String(raw.thumb_path) : null,
    full_path: raw.full_path ? String(raw.full_path) : null,
    created_at: String(raw.created_at ?? ''),
    updated_at: String(raw.updated_at ?? ''),
  };
}

export async function fetchRecipeSections(userId: string): Promise<RecipeSectionsData> {
  try {
    const supabase = getSupabaseClient();
    const [highProteinRes, newRes, favoritesRes] = await Promise.all([
      supabase
        .from('recipes')
        .select(RECIPE_LIST_COLUMNS)
        .gte('protein_per_serving', 20)
        .order('protein_per_serving', { ascending: false })
        .order('id', { ascending: true })
        .limit(8),
      supabase
        .from('recipes')
        .select(RECIPE_LIST_COLUMNS)
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .limit(8),
      supabase.from('favorites').select('recipe_id').eq('user_id', userId).is('deleted_at', null),
    ]);

    if (highProteinRes.error) {
      throw mapSupabaseError('Could not load High Protein recipes.', highProteinRes.error);
    }
    if (newRes.error) {
      throw mapSupabaseError('Could not load New This Week recipes.', newRes.error);
    }
    if (favoritesRes.error) {
      throw mapSupabaseError('Could not load favorite recipes.', favoritesRes.error);
    }

    return {
      highProtein: ((highProteinRes.data ?? []) as Record<string, unknown>[]).map(
        normalizeRecipeRow,
      ),
      newThisWeek: ((newRes.data ?? []) as Record<string, unknown>[]).map(normalizeRecipeRow),
      favoriteIds: ((favoritesRes.data ?? []) as { recipe_id: string }[]).map(
        (row) => row.recipe_id,
      ),
    };
  } catch (error) {
    throw mapSupabaseError('Could not load recipe sections.', error);
  }
}

export async function fetchRecipesPage(params: {
  offset?: number;
  filters?: RecipeFilterOptions;
  favoriteIds?: string[];
}): Promise<RecipesPageResult> {
  const offset = params.offset ?? 0;
  const filters = params.filters ?? {};
  const favoriteIds = params.favoriteIds ?? [];
  const section = filters.section ?? 'all';

  if (section === 'favorites' && favoriteIds.length === 0) {
    return { items: [], nextOffset: null };
  }

  try {
    const supabase = getSupabaseClient();
    let queryBuilder = supabase.from('recipes').select(RECIPE_LIST_COLUMNS);

    const normalizedQuery = normalizeFoodSearchQuery(filters.query ?? '');
    if (normalizedQuery.length > 0) {
      // Short 1-2 char queries use prefix pattern to hit the B-tree text_pattern_ops index;
      // 3+ char queries use substring matching backed by the pg_trgm GIN index.
      const pattern = normalizedQuery.length < 3 ? `${normalizedQuery}%` : `%${normalizedQuery}%`;
      queryBuilder = queryBuilder.ilike('normalized_name', pattern);
    }

    if (filters.dietTag) {
      queryBuilder = queryBuilder.contains('diet_tags', [filters.dietTag]);
    }

    if (filters.mealType) {
      queryBuilder = queryBuilder.contains('meal_types', [filters.mealType]);
    }

    if (filters.energyRange === 'under_300') {
      queryBuilder = queryBuilder.lt('kcal_per_serving', 300);
    } else if (filters.energyRange === '300_600') {
      queryBuilder = queryBuilder.gte('kcal_per_serving', 300).lte('kcal_per_serving', 600);
    } else if (filters.energyRange === 'over_600') {
      queryBuilder = queryBuilder.gt('kcal_per_serving', 600);
    }

    if (section === 'favorites') {
      queryBuilder = queryBuilder
        .in('id', favoriteIds)
        .order('name', { ascending: true })
        .order('id', { ascending: true });
    } else if (section === 'high_protein') {
      queryBuilder = queryBuilder
        .gte('protein_per_serving', 20)
        .order('protein_per_serving', { ascending: false })
        .order('id', { ascending: true });
    } else if (section === 'new_this_week') {
      queryBuilder = queryBuilder
        .order('created_at', { ascending: false })
        .order('id', { ascending: true });
    } else {
      queryBuilder = queryBuilder
        .order('name', { ascending: true })
        .order('id', { ascending: true });
    }

    const { data, error } = await queryBuilder.range(offset, offset + RECIPE_PAGE_SIZE - 1);

    if (error) {
      throw mapSupabaseError('Could not load recipes.', error);
    }

    const items = ((data ?? []) as Record<string, unknown>[]).map(normalizeRecipeRow);
    const nextOffset = items.length === RECIPE_PAGE_SIZE ? offset + RECIPE_PAGE_SIZE : null;
    return { items, nextOffset };
  } catch (error) {
    throw mapSupabaseError('Could not load recipes.', error);
  }
}

export async function fetchRecipeDetail(recipeId: string): Promise<RecipeWithIngredients> {
  try {
    const supabase = getSupabaseClient();
    const [recipeRes, ingredientsRes] = await Promise.all([
      supabase.from('recipes').select(RECIPE_DETAIL_COLUMNS).eq('id', recipeId).single(),
      supabase
        .from('recipe_ingredients')
        .select('id,recipe_id,food_id,name,quantity,unit,grams,sort_order')
        .eq('recipe_id', recipeId)
        .order('sort_order', { ascending: true }),
    ]);

    if (recipeRes.error || !recipeRes.data) {
      throw mapSupabaseError(
        'Could not load recipe details.',
        recipeRes.error ?? new Error('Missing recipe row'),
      );
    }
    if (ingredientsRes.error) {
      throw mapSupabaseError('Could not load recipe ingredients.', ingredientsRes.error);
    }

    const recipe = normalizeRecipeRow(recipeRes.data as Record<string, unknown>);
    const ingredients = ((ingredientsRes.data ?? []) as Record<string, unknown>[]).map(
      (row): RecipeIngredient => ({
        id: String(row.id),
        recipe_id: String(row.recipe_id),
        food_id: row.food_id ? String(row.food_id) : null,
        name: String(row.name ?? ''),
        quantity: row.quantity !== null && row.quantity !== undefined ? Number(row.quantity) : null,
        unit: row.unit ? String(row.unit) : null,
        grams: row.grams !== null && row.grams !== undefined ? Number(row.grams) : null,
        sort_order: Number(row.sort_order ?? 0),
      }),
    );

    return {
      ...recipe,
      ingredients,
    };
  } catch (error) {
    throw mapSupabaseError('Could not load recipe details.', error);
  }
}

export async function toggleRecipeFavorite(input: {
  userId: string;
  recipeId: string;
  isCurrentlyFavorite: boolean;
}): Promise<void> {
  try {
    const supabase = getSupabaseClient();
    if (input.isCurrentlyFavorite) {
      const { error } = await supabase
        .from('favorites')
        .update({ deleted_at: new Date().toISOString() })
        .eq('user_id', input.userId)
        .eq('recipe_id', input.recipeId);
      if (error) {
        throw mapSupabaseError('Could not remove recipe from favorites.', error);
      }
      return;
    }

    const { error } = await supabase.from('favorites').upsert(
      {
        user_id: input.userId,
        recipe_id: input.recipeId,
        deleted_at: null,
      },
      { onConflict: 'user_id,recipe_id' },
    );

    if (error) {
      throw mapSupabaseError('Could not save recipe to favorites.', error);
    }
  } catch (error) {
    throw mapSupabaseError('Could not update favorite status.', error);
  }
}
