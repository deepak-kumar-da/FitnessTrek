import { AppError, formatIsoDateLocal, scaleRecipeIngredients } from '@fitnesstrek/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LogRecipeModal } from '@/components/recipes/LogRecipeModal';
import { RecipeImage } from '@/components/recipes/RecipeImage';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { ErrorStateCard } from '@/components/tracker/Skeletons';
import { WorkoutListSkeleton } from '@/components/workout/WorkoutSkeletons';
import {
  useLogRecipeMutation,
  useRecipeDetailQuery,
  useRecipeSectionsQuery,
  useToggleFavoriteMutation,
} from '@/hooks/useRecipes';
import { useAuth } from '@/providers/AuthProvider';

export default function RecipeDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const recipeId = typeof params.id === 'string' ? params.id : '';

  const { user } = useAuth();
  const userId = user?.id ?? '';
  const todayIso = useMemo(() => formatIsoDateLocal(), []);

  const detailQuery = useRecipeDetailQuery(recipeId || undefined);
  const sectionsQuery = useRecipeSectionsQuery(user?.id);
  const toggleFavoriteMutation = useToggleFavoriteMutation(userId);
  const logRecipeMutation = useLogRecipeMutation(userId, todayIso);

  const [servingsOverride, setServingsOverride] = useState<number | null>(null);
  const [logModalVisible, setLogModalVisible] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const recipe = detailQuery.data;
  const baseServings = recipe?.servings ?? 1;
  const targetServings = servingsOverride ?? baseServings;

  const isFavorite = useMemo(
    () => (sectionsQuery.data?.favoriteIds ?? []).includes(recipeId),
    [recipeId, sectionsQuery.data?.favoriteIds],
  );

  const scaledIngredients = useMemo(() => {
    if (!recipe) {
      return [];
    }
    return scaleRecipeIngredients(recipe.ingredients, baseServings, targetServings);
  }, [baseServings, recipe, targetServings]);

  const handleStepServings = (delta: number): void => {
    const next = Math.max(1, targetServings + delta);
    setServingsOverride(next);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ThemedView style={styles.screen}>
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            style={styles.topButton}
            accessibilityRole="button"
            accessibilityLabel="Back to recipes"
          >
            <Text style={styles.topButtonText}>‹ Back</Text>
          </Pressable>

          {recipe && (
            <Pressable
              onPress={() => {
                setErrorMessage(null);
                toggleFavoriteMutation.mutate(
                  { recipeId: recipe.id, isCurrentlyFavorite: isFavorite },
                  {
                    onError: (err) =>
                      setErrorMessage(
                        err instanceof AppError ? err.userMessage : 'Could not update favorite.',
                      ),
                  },
                );
              }}
              style={styles.topButton}
              accessibilityRole="button"
              accessibilityLabel={isFavorite ? 'Remove favorite' : 'Add favorite'}
            >
              <Text style={[styles.heartText, isFavorite && styles.heartActive]}>
                {isFavorite ? '♥ Saved' : '♡ Save'}
              </Text>
            </Pressable>
          )}
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          {detailQuery.isPending ? (
            <WorkoutListSkeleton />
          ) : detailQuery.isError || !recipe ? (
            <ErrorStateCard
              title="Could not load recipe"
              message={
                detailQuery.error instanceof AppError
                  ? detailQuery.error.userMessage
                  : 'Check your connection and try again.'
              }
              onRetry={() => void detailQuery.refetch()}
            />
          ) : (
            <>
              <RecipeImage
                storagePath={recipe.full_path ?? recipe.thumb_path}
                accessibilityLabel={recipe.name}
                style={styles.heroImage}
              />

              <Text style={styles.title}>{recipe.name}</Text>

              <Text style={styles.metaSubtitle}>
                {recipe.minutes !== null ? `${recipe.minutes} min cook time • ` : ''}
                Per serving nutrition ({recipe.servings} default servings)
              </Text>

              <View style={styles.macroGrid}>
                <ThemedView type="backgroundElement" style={styles.macroBox}>
                  <Text style={styles.macroValue}>{Math.round(recipe.kcal_per_serving)}</Text>
                  <Text style={styles.macroLabel}>kcal</Text>
                </ThemedView>
                <ThemedView type="backgroundElement" style={styles.macroBox}>
                  <Text style={styles.macroValue}>{recipe.protein_per_serving.toFixed(1)}g</Text>
                  <Text style={styles.macroLabel}>Protein</Text>
                </ThemedView>
                <ThemedView type="backgroundElement" style={styles.macroBox}>
                  <Text style={styles.macroValue}>{recipe.carbs_per_serving.toFixed(1)}g</Text>
                  <Text style={styles.macroLabel}>Carbs</Text>
                </ThemedView>
                <ThemedView type="backgroundElement" style={styles.macroBox}>
                  <Text style={styles.macroValue}>{recipe.fat_per_serving.toFixed(1)}g</Text>
                  <Text style={styles.macroLabel}>Fat</Text>
                </ThemedView>
              </View>

              {(recipe.diet_tags.length > 0 || recipe.allergens.length > 0) && (
                <ThemedView type="backgroundElement" style={styles.tagsCard}>
                  {recipe.diet_tags.length > 0 && (
                    <View style={styles.tagSection}>
                      <Text style={styles.sectionMiniLabel}>Diet Tags</Text>
                      <View style={styles.pillWrap}>
                        {recipe.diet_tags.map((tag) => (
                          <Text key={tag} style={styles.dietPill}>
                            {tag}
                          </Text>
                        ))}
                      </View>
                    </View>
                  )}

                  {recipe.allergens.length > 0 && (
                    <View style={styles.tagSection}>
                      <Text style={styles.sectionMiniLabel}>Allergens</Text>
                      <View style={styles.pillWrap}>
                        {recipe.allergens.map((allergen) => (
                          <Text key={allergen} style={styles.allergenPill}>
                            {allergen.replace('_', ' ')}
                          </Text>
                        ))}
                      </View>
                    </View>
                  )}
                </ThemedView>
              )}

              {statusMessage && (
                <View style={styles.successBanner} accessibilityRole="alert">
                  <Text style={styles.successText}>{statusMessage}</Text>
                </View>
              )}

              {errorMessage && (
                <View style={styles.errorBanner} accessibilityRole="alert">
                  <Text style={styles.errorText}>{errorMessage}</Text>
                </View>
              )}

              <ThemedView type="backgroundElement" style={styles.sectionCard}>
                <View style={styles.ingredientsHeader}>
                  <ThemedText type="subtitle">Ingredients</ThemedText>

                  <View style={styles.stepperRow}>
                    <Pressable
                      onPress={() => handleStepServings(-1)}
                      style={styles.stepperButton}
                      accessibilityRole="button"
                      accessibilityLabel="Decrease servings"
                    >
                      <Text style={styles.stepperSymbol}>-</Text>
                    </Pressable>
                    <Text style={styles.stepperValue} accessibilityLabel="Recipe servings count">
                      {targetServings} servings
                    </Text>
                    <Pressable
                      onPress={() => handleStepServings(1)}
                      style={styles.stepperButton}
                      accessibilityRole="button"
                      accessibilityLabel="Increase servings"
                    >
                      <Text style={styles.stepperSymbol}>+</Text>
                    </Pressable>
                  </View>
                </View>

                {scaledIngredients.length === 0 ? (
                  <Text style={styles.emptyDetailText}>No ingredients listed.</Text>
                ) : (
                  <View style={styles.listGap}>
                    {scaledIngredients.map((item) => (
                      <View key={item.id} style={styles.ingredientRow}>
                        <View style={styles.bullet} />
                        <Text style={styles.ingredientText}>{item.displayText}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </ThemedView>

              <ThemedView type="backgroundElement" style={styles.sectionCard}>
                <ThemedText type="subtitle">Preparation Steps</ThemedText>
                {recipe.steps.length === 0 ? (
                  <Text style={styles.emptyDetailText}>No preparation steps listed.</Text>
                ) : (
                  <View style={styles.listGap}>
                    {recipe.steps.map((step, idx) => (
                      <View key={`${idx}-${step.slice(0, 12)}`} style={styles.stepRow}>
                        <View style={styles.stepNumberBadge}>
                          <Text style={styles.stepNumberText}>{idx + 1}</Text>
                        </View>
                        <Text style={styles.stepText}>{step}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </ThemedView>
            </>
          )}
        </ScrollView>

        {recipe && (
          <View style={styles.bottomBar}>
            <Pressable
              onPress={() => {
                setStatusMessage(null);
                setErrorMessage(null);
                setLogModalVisible(true);
              }}
              style={styles.logButton}
              accessibilityRole="button"
              accessibilityLabel="Log Recipe"
            >
              <Text style={styles.logButtonText}>Log Recipe</Text>
            </Pressable>
          </View>
        )}

        <LogRecipeModal
          key={recipe?.id ?? 'none'}
          visible={logModalVisible}
          recipe={recipe ?? null}
          isSubmitting={logRecipeMutation.isPending}
          onClose={() => setLogModalVisible(false)}
          onConfirm={(payload) => {
            if (!recipe) {
              return;
            }
            setLogModalVisible(false);
            logRecipeMutation.mutate(
              {
                food_id: null,
                recipe_id: recipe.id,
                meal_type: payload.mealType,
                quantity: payload.servings,
                name: recipe.name,
                kcal: payload.kcal,
                protein: payload.protein,
                carbs: payload.carbs,
                fat: payload.fat,
                serving: `${payload.servings} serving${payload.servings === 1 ? '' : 's'}`,
              },
              {
                onSuccess: () => {
                  setStatusMessage(
                    `Logged ${payload.servings} serving(s) (${payload.kcal} kcal) to Tracker.`,
                  );
                },
                onError: (err) => {
                  setErrorMessage(
                    err instanceof AppError ? err.userMessage : 'Could not log recipe to Tracker.',
                  );
                },
              },
            );
          }}
        />
      </ThemedView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#020617' },
  screen: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  topButton: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  topButtonText: { color: '#E2E8F0', fontSize: 13, fontWeight: '700' },
  heartText: { color: '#94A3B8', fontSize: 13, fontWeight: '700' },
  heartActive: { color: '#F43F5E' },
  content: { padding: 16, gap: 14, paddingBottom: 96 },
  heroImage: {
    width: '100%',
    height: 210,
    borderRadius: 18,
  },
  title: { color: '#F8FAFC', fontSize: 22, fontWeight: '800' },
  metaSubtitle: { color: '#94A3B8', fontSize: 13 },
  macroGrid: { flexDirection: 'row', gap: 8 },
  macroBox: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    gap: 2,
  },
  macroValue: { color: '#10B981', fontSize: 16, fontWeight: '800' },
  macroLabel: { color: '#94A3B8', fontSize: 11, fontWeight: '600' },
  tagsCard: { borderRadius: 14, padding: 14, gap: 10 },
  tagSection: { gap: 6 },
  sectionMiniLabel: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  pillWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dietPill: {
    color: '#10B981',
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    fontSize: 12,
    fontWeight: '700',
  },
  allergenPill: {
    color: '#FBBF24',
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  successBanner: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderWidth: 1,
    borderColor: '#10B981',
    borderRadius: 10,
    padding: 12,
  },
  successText: { color: '#10B981', fontSize: 13, fontWeight: '700' },
  errorBanner: {
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderWidth: 1,
    borderColor: '#EF4444',
    borderRadius: 10,
    padding: 12,
  },
  errorText: { color: '#FCA5A5', fontSize: 13 },
  sectionCard: { borderRadius: 16, padding: 14, gap: 12 },
  ingredientsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#0F172A',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  stepperButton: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperSymbol: { color: '#10B981', fontSize: 16, fontWeight: '800' },
  stepperValue: { color: '#F8FAFC', fontSize: 13, fontWeight: '700' },
  listGap: { gap: 10 },
  emptyDetailText: { color: '#94A3B8', fontSize: 13 },
  ingredientRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bullet: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#10B981' },
  ingredientText: { flex: 1, color: '#E2E8F0', fontSize: 14 },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  stepNumberBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberText: { color: '#10B981', fontSize: 12, fontWeight: '800' },
  stepText: { flex: 1, color: '#E2E8F0', fontSize: 14, lineHeight: 20 },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: 'rgba(2, 6, 23, 0.94)',
    borderTopWidth: 1,
    borderColor: '#1E293B',
  },
  logButton: {
    backgroundColor: '#10B981',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  logButtonText: { color: '#052E16', fontSize: 15, fontWeight: '800' },
});
