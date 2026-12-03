import type {
  FoodLog,
  FoodLogCreateInput,
  RecipeFilterOptions,
  RecipeWithIngredients,
} from '@fitnesstrek/shared';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type UseInfiniteQueryResult,
  type UseMutationResult,
  type UseQueryResult,
  type InfiniteData,
} from '@tanstack/react-query';
import {
  fetchRecipeDetail,
  fetchRecipesPage,
  fetchRecipeSections,
  toggleRecipeFavorite,
  type RecipeSectionsData,
  type RecipesPageResult,
} from '@/lib/recipeService';
import { getIsOnline } from '@/lib/networkStatus';
import { createFoodLog, generateUuid, type DailyTrackerData } from '@/lib/trackerService';
import { trackerKeys } from './useTracker';

export const recipeKeys = {
  all: ['recipes'] as const,
  sections: (userId: string) => ['recipes', 'sections', userId] as const,
  list: (filters: RecipeFilterOptions, favoriteKey: string) =>
    [
      'recipes',
      'list',
      filters.query?.trim().toLowerCase() ?? '',
      filters.dietTag ?? 'all',
      filters.mealType ?? 'all',
      filters.energyRange ?? 'all',
      filters.section ?? 'all',
      favoriteKey,
    ] as const,
  detail: (recipeId: string) => ['recipes', 'detail', recipeId] as const,
};

export function useRecipeSectionsQuery(
  userId: string | undefined,
): UseQueryResult<RecipeSectionsData> {
  return useQuery({
    queryKey: recipeKeys.sections(userId ?? 'anon'),
    queryFn: () => fetchRecipeSections(userId ?? ''),
    enabled: Boolean(userId),
    staleTime: 60_000,
  });
}

export function useRecipesInfiniteQuery(
  filters: RecipeFilterOptions,
  favoriteIds: string[],
): UseInfiniteQueryResult<InfiniteData<RecipesPageResult, number>> {
  const favoriteKey = filters.section === 'favorites' ? favoriteIds.join(',') : 'ignored';

  return useInfiniteQuery<
    RecipesPageResult,
    Error,
    InfiniteData<RecipesPageResult, number>,
    ReturnType<typeof recipeKeys.list>,
    number
  >({
    queryKey: recipeKeys.list(filters, favoriteKey),
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      fetchRecipesPage({
        offset: pageParam,
        filters,
        favoriteIds,
      }),
    getNextPageParam: (lastPage) => lastPage.nextOffset ?? undefined,
    staleTime: 60_000,
  });
}

export function useRecipeDetailQuery(
  recipeId: string | undefined,
): UseQueryResult<RecipeWithIngredients> {
  return useQuery({
    queryKey: recipeKeys.detail(recipeId ?? 'missing'),
    queryFn: () => fetchRecipeDetail(recipeId ?? ''),
    enabled: Boolean(recipeId),
    staleTime: 5 * 60_000,
  });
}

export function useToggleFavoriteMutation(
  userId: string,
): UseMutationResult<void, Error, { recipeId: string; isCurrentlyFavorite: boolean }> {
  const queryClient = useQueryClient();
  const key = recipeKeys.sections(userId);

  return useMutation({
    mutationFn: ({ recipeId, isCurrentlyFavorite }) =>
      toggleRecipeFavorite({
        userId,
        recipeId,
        isCurrentlyFavorite,
      }),
    onMutate: async ({ recipeId, isCurrentlyFavorite }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<RecipeSectionsData>(key);

      queryClient.setQueryData<RecipeSectionsData>(key, (old) => {
        if (!old) {
          return {
            highProtein: [],
            newThisWeek: [],
            favoriteIds: isCurrentlyFavorite ? [] : [recipeId],
          };
        }
        const nextFavs = isCurrentlyFavorite
          ? old.favoriteIds.filter((id) => id !== recipeId)
          : Array.from(new Set([...old.favoriteIds, recipeId]));
        return {
          ...old,
          favoriteIds: nextFavs,
        };
      });

      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(key, context.previous);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: recipeKeys.all });
    },
  });
}

export function useLogRecipeMutation(
  userId: string,
  dateIso: string,
): UseMutationResult<FoodLog, Error, Omit<FoodLogCreateInput, 'id' | 'user_id' | 'logged_at'>> {
  const queryClient = useQueryClient();
  const trackerKey = trackerKeys.day(userId, dateIso);

  return useMutation({
    mutationFn: (payload) =>
      createFoodLog({
        ...payload,
        id: generateUuid(),
        user_id: userId,
        logged_at: dateIso,
      }),
    onMutate: async (payload) => {
      await queryClient.cancelQueries({ queryKey: trackerKey });
      const previousTracker = queryClient.getQueryData<DailyTrackerData>(trackerKey);
      const now = new Date().toISOString();

      const optimisticLog: FoodLog = {
        id: `optimistic-${generateUuid()}`,
        user_id: userId,
        food_id: payload.food_id,
        recipe_id: payload.recipe_id ?? null,
        logged_at: dateIso,
        meal_type: payload.meal_type,
        quantity: payload.quantity,
        name: payload.name,
        kcal: payload.kcal,
        protein: payload.protein,
        carbs: payload.carbs,
        fat: payload.fat,
        serving: payload.serving,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };

      queryClient.setQueryData<DailyTrackerData>(trackerKey, (old) =>
        old
          ? {
              ...old,
              foodLogs: [...old.foodLogs, optimisticLog],
            }
          : old,
      );

      return { previousTracker };
    },
    onError: (_err, _vars, context) => {
      if (context?.previousTracker) {
        queryClient.setQueryData(trackerKey, context.previousTracker);
      }
    },
    onSettled: () => {
      if (getIsOnline()) {
        void queryClient.invalidateQueries({ queryKey: trackerKey });
      }
    },
  });
}
