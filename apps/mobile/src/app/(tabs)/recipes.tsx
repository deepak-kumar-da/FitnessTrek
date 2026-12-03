import {
  AppError,
  calculateMacroSplit,
  recommendRecipesForRemaining,
  type Recipe,
  type RecipeFilterOptions,
} from '@fitnesstrek/shared';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { RecipeCard, RecipeShelfCard } from '@/components/recipes/RecipeCard';
import { RecipeFilterBar } from '@/components/recipes/RecipeFilterBar';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { ErrorStateCard } from '@/components/tracker/Skeletons';
import { WorkoutListSkeleton } from '@/components/workout/WorkoutSkeletons';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import {
  useRecipeSectionsQuery,
  useRecipesInfiniteQuery,
  useToggleFavoriteMutation,
} from '@/hooks/useRecipes';
import { useAuth } from '@/providers/AuthProvider';

const DEFAULT_FILTERS: RecipeFilterOptions = {
  section: 'all',
  dietTag: null,
  mealType: null,
  energyRange: 'all',
};

export default function RecipesTabScreen() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const userId = user?.id ?? '';

  const [searchText, setSearchText] = useState('');
  const [filters, setFilters] = useState<RecipeFilterOptions>(DEFAULT_FILTERS);
  const [mutationError, setMutationError] = useState<string | null>(null);

  const debouncedQuery = useDebouncedValue(searchText, 250);

  const effectiveFilters: RecipeFilterOptions = useMemo(
    () => ({
      ...filters,
      query: debouncedQuery,
    }),
    [debouncedQuery, filters],
  );

  const sectionsQuery = useRecipeSectionsQuery(user?.id);
  const favoriteIds = useMemo(
    () => sectionsQuery.data?.favoriteIds ?? [],
    [sectionsQuery.data?.favoriteIds],
  );
  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const recipesQuery = useRecipesInfiniteQuery(effectiveFilters, favoriteIds);
  const toggleFavoriteMutation = useToggleFavoriteMutation(userId);

  const recipes = useMemo(
    () => recipesQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [recipesQuery.data],
  );

  const recommendedRecipes = useMemo(() => {
    const seen = new Set<string>();
    const pool: Recipe[] = [];
    for (const item of [
      ...(sectionsQuery.data?.highProtein ?? []),
      ...(sectionsQuery.data?.newThisWeek ?? []),
      ...recipes,
    ]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        pool.push(item);
      }
    }
    if (pool.length === 0) return [];
    const dailyGoal = profile?.daily_kcal_goal ?? 2000;
    const targets = calculateMacroSplit(dailyGoal);
    return recommendRecipesForRemaining({
      recipes: pool,
      remainingKcal: Math.round(dailyGoal * 0.35),
      macroTargets: targets,
      actualMacros: {
        carbsG: Math.round(targets.carbsG * 0.65),
        proteinG: Math.round(targets.proteinG * 0.65),
        fatG: Math.round(targets.fatG * 0.65),
      },
      preferredDietTags: filters.dietTag ? [filters.dietTag] : [],
      topK: 5,
    }).map((r) => r.recipe);
  }, [filters.dietTag, profile?.daily_kcal_goal, recipes, sectionsQuery.data]);

  const isDefaultBrowse =
    debouncedQuery.trim().length === 0 &&
    (filters.section ?? 'all') === 'all' &&
    !filters.dietTag &&
    !filters.mealType &&
    (filters.energyRange ?? 'all') === 'all';

  const handleOpenRecipe = (recipeId: string): void => {
    router.push({
      pathname: '/recipe/[id]',
      params: { id: recipeId },
    });
  };

  const handleToggleFavorite = (recipeId: string, isCurrentlyFavorite: boolean): void => {
    setMutationError(null);
    toggleFavoriteMutation.mutate(
      { recipeId, isCurrentlyFavorite },
      {
        onError: (err) => {
          setMutationError(
            err instanceof AppError ? err.userMessage : 'Could not update favorite.',
          );
        },
      },
    );
  };

  const handleResetFilters = (): void => {
    setSearchText('');
    setFilters(DEFAULT_FILTERS);
  };

  const renderShelf = (
    title: string,
    items: Recipe[],
    targetSection: 'high_protein' | 'new_this_week',
  ) => {
    if (items.length === 0) {
      return null;
    }
    return (
      <View style={styles.shelfContainer}>
        <View style={styles.shelfHeader}>
          <ThemedText type="subtitle">{title}</ThemedText>
          <Pressable
            onPress={() => setFilters((prev) => ({ ...prev, section: targetSection }))}
            accessibilityRole="button"
          >
            <Text style={styles.seeAllText}>See all</Text>
          </Pressable>
        </View>
        <FlatList
          horizontal
          data={items}
          keyExtractor={(item) => `${targetSection}-${item.id}`}
          renderItem={({ item }) => <RecipeShelfCard recipe={item} onPress={handleOpenRecipe} />}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.shelfList}
        />
      </View>
    );
  };

  const headerElement = (
    <View style={styles.headerStack}>
      <RecipeFilterBar
        searchText={searchText}
        onChangeSearchText={setSearchText}
        filters={filters}
        onChangeFilters={setFilters}
        onResetFilters={handleResetFilters}
        favoriteCount={favoriteIds.length}
      />

      {mutationError && (
        <View style={styles.bannerError} accessibilityRole="alert">
          <Text style={styles.bannerErrorText}>{mutationError}</Text>
        </View>
      )}

      {isDefaultBrowse && sectionsQuery.data && (
        <View style={styles.shelvesWrapper}>
          {renderShelf('Recommended For Your Budget', recommendedRecipes, 'high_protein')}
          {renderShelf('High Protein', sectionsQuery.data.highProtein, 'high_protein')}
          {renderShelf('New This Week', sectionsQuery.data.newThisWeek, 'new_this_week')}
        </View>
      )}

      <View style={styles.browseHeadingRow}>
        <ThemedText type="subtitle">
          {filters.section === 'high_protein'
            ? 'High Protein'
            : filters.section === 'new_this_week'
              ? 'New This Week'
              : filters.section === 'favorites'
                ? 'Saved Favorites'
                : 'Browse Recipes'}
        </ThemedText>
        {recipes.length > 0 && <Text style={styles.countHint}>{recipes.length} loaded</Text>}
      </View>
    </View>
  );

  return (
    <ThemedView style={styles.screen}>
      <FlatList
        data={recipes}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <RecipeCard
            recipe={item}
            isFavorite={favoriteSet.has(item.id)}
            onPress={handleOpenRecipe}
            onToggleFavorite={handleToggleFavorite}
          />
        )}
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={headerElement}
        refreshControl={
          <RefreshControl
            refreshing={recipesQuery.isRefetching || sectionsQuery.isRefetching}
            onRefresh={() => {
              void sectionsQuery.refetch();
              void recipesQuery.refetch();
            }}
          />
        }
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (recipesQuery.hasNextPage && !recipesQuery.isFetchingNextPage) {
            void recipesQuery.fetchNextPage();
          }
        }}
        removeClippedSubviews
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={7}
        ListEmptyComponent={
          recipesQuery.isPending ? (
            <WorkoutListSkeleton />
          ) : recipesQuery.isError ? (
            <ErrorStateCard
              title="Could not load recipes"
              message={
                recipesQuery.error instanceof AppError
                  ? recipesQuery.error.userMessage
                  : 'Check your connection and try again.'
              }
              onRetry={() => void recipesQuery.refetch()}
            />
          ) : (
            <ThemedView type="backgroundElement" style={styles.emptyCard}>
              <ThemedText type="subtitle">
                {filters.section === 'favorites'
                  ? 'No favorite recipes yet'
                  : 'No matching recipes'}
              </ThemedText>
              <Text style={styles.emptyText}>
                {filters.section === 'favorites'
                  ? 'Tap the heart on any recipe to save it here for quick access.'
                  : 'Try clearing some filters or searching for another ingredient.'}
              </Text>
              <Pressable
                onPress={handleResetFilters}
                style={styles.resetCta}
                accessibilityRole="button"
              >
                <Text style={styles.resetCtaText}>Show All Recipes</Text>
              </Pressable>
            </ThemedView>
          )
        }
        ListFooterComponent={
          recipesQuery.isFetchingNextPage ? (
            <View style={styles.footerLoading}>
              <ActivityIndicator color="#10B981" />
              <Text style={styles.footerText}>Loading more recipes...</Text>
            </View>
          ) : recipes.length > 0 && !recipesQuery.hasNextPage ? (
            <Text style={styles.endText}>All matching recipes loaded</Text>
          ) : undefined
        }
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  listContent: { padding: 16, paddingBottom: 36 },
  headerStack: { gap: 14, marginBottom: 12 },
  separator: { height: 10 },
  bannerError: {
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderWidth: 1,
    borderColor: '#EF4444',
    borderRadius: 10,
    padding: 10,
  },
  bannerErrorText: { color: '#FCA5A5', fontSize: 13 },
  shelvesWrapper: { gap: 14 },
  shelfContainer: { gap: 8 },
  shelfHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  seeAllText: { color: '#10B981', fontSize: 12, fontWeight: '700' },
  shelfList: { gap: 10 },
  browseHeadingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  countHint: { color: '#94A3B8', fontSize: 12 },
  emptyCard: { borderRadius: 16, padding: 18, gap: 8, alignItems: 'flex-start' },
  emptyText: { color: '#94A3B8', fontSize: 13 },
  resetCta: {
    marginTop: 4,
    backgroundColor: '#10B981',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  resetCtaText: { color: '#052E16', fontSize: 13, fontWeight: '800' },
  footerLoading: { paddingVertical: 18, alignItems: 'center', gap: 6 },
  footerText: { color: '#94A3B8', fontSize: 12 },
  endText: {
    color: '#64748B',
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 16,
  },
});
