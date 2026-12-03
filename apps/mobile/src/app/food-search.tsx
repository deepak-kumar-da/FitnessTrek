import {
  AppError,
  MEAL_LABELS,
  MEAL_TYPES,
  formatIsoDateLocal,
  normalizeFoodSearchQuery,
  scaleFoodNutrition,
  type FoodItem,
  type MealType,
} from '@fitnesstrek/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { ErrorStateCard, FoodSearchSkeleton } from '@/components/tracker/Skeletons';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useAddFoodLogMutation, useFoodSearchQuery } from '@/hooks/useTracker';
import { useAuth } from '@/providers/AuthProvider';

function resolveMealType(param: string | string[] | undefined): MealType {
  const val = Array.isArray(param) ? param[0] : param;
  if (val && MEAL_TYPES.includes(val as MealType)) {
    return val as MealType;
  }
  return 'breakfast';
}

export default function FoodSearchScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ meal?: string; date?: string }>();
  const { user } = useAuth();

  const initialMeal = resolveMealType(params.meal);
  const dateIso =
    (Array.isArray(params.date) ? params.date[0] : params.date) ?? formatIsoDateLocal();

  const [mealType, setMealType] = useState<MealType>(initialMeal);
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 250);
  const normalizedQuery = normalizeFoodSearchQuery(debouncedQuery);

  const searchQuery = useFoodSearchQuery(debouncedQuery);
  const addFoodMutation = useAddFoodLogMutation(user?.id ?? '', dateIso);

  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [servingGramsText, setServingGramsText] = useState('100');
  const [quantityText, setQuantityText] = useState('1');
  const [formError, setFormError] = useState<string | null>(null);

  const handleSelectFood = (food: FoodItem): void => {
    setSelectedFood(food);
    setServingGramsText(String(Math.round(food.default_serving_g || 100)));
    setQuantityText('1');
    setFormError(null);
  };

  const previewNutrition = useMemo(() => {
    if (!selectedFood) {
      return null;
    }
    const servingG = Number(servingGramsText);
    const quantity = Number(quantityText);
    if (
      !Number.isFinite(servingG) ||
      servingG <= 0 ||
      !Number.isFinite(quantity) ||
      quantity <= 0
    ) {
      return null;
    }
    return scaleFoodNutrition({
      kcalPer100g: selectedFood.kcal_per_100g,
      proteinPer100g: selectedFood.protein_per_100g,
      carbsPer100g: selectedFood.carbs_per_100g,
      fatPer100g: selectedFood.fat_per_100g,
      servingG,
      quantity,
    });
  }, [quantityText, selectedFood, servingGramsText]);

  const handleLogSelectedFood = (): void => {
    if (!selectedFood || !user) {
      return;
    }
    const servingG = Number(servingGramsText);
    const quantity = Number(quantityText);
    if (
      !Number.isFinite(servingG) ||
      servingG <= 0 ||
      !Number.isFinite(quantity) ||
      quantity <= 0
    ) {
      setFormError('Serving grams and quantity must be greater than zero.');
      return;
    }
    if (!previewNutrition) {
      setFormError('Could not compute nutrition for these serving values.');
      return;
    }

    const servingLabel =
      Math.round(servingG) === Math.round(selectedFood.default_serving_g)
        ? selectedFood.serving_label
        : `${Math.round(servingG)} g`;

    addFoodMutation.mutate({
      food_id: selectedFood.id,
      meal_type: mealType,
      quantity: Number(quantity.toFixed(2)),
      name: selectedFood.name,
      kcal: previewNutrition.kcal,
      protein: previewNutrition.protein,
      carbs: previewNutrition.carbs,
      fat: previewNutrition.fat,
      serving: servingLabel,
    });

    router.back();
  };

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <ThemedText type="title">Add Food</ThemedText>
          <Pressable onPress={() => router.back()} accessibilityRole="button">
            <Text style={styles.closeText}>Close</Text>
          </Pressable>
        </View>

        <View style={styles.mealRow}>
          {MEAL_TYPES.map((m) => (
            <Pressable
              key={m}
              onPress={() => setMealType(m)}
              style={[styles.mealChip, mealType === m && styles.mealChipActive]}
              accessibilityRole="button"
            >
              <Text style={[styles.mealChipText, mealType === m && styles.mealChipTextActive]}>
                {MEAL_LABELS[m]}
              </Text>
            </Pressable>
          ))}
        </View>

        <TextInput
          value={query}
          onChangeText={(text) => {
            setQuery(text);
            setSelectedFood(null);
          }}
          placeholder="Search foods (e.g. paneer, oats, pasta)..."
          placeholderTextColor="#64748B"
          autoFocus
          style={styles.searchInput}
          accessibilityLabel="Search foods"
        />

        {selectedFood ? (
          <View style={styles.detailCard}>
            <View style={styles.detailHeader}>
              <Text style={styles.detailTitle}>{selectedFood.name}</Text>
              <Pressable onPress={() => setSelectedFood(null)} accessibilityRole="button">
                <Text style={styles.changeFoodText}>Change</Text>
              </Pressable>
            </View>
            <Text style={styles.detailMeta}>
              Per 100 g: {Math.round(selectedFood.kcal_per_100g)} kcal • P{' '}
              {selectedFood.protein_per_100g}g • C {selectedFood.carbs_per_100g}g • F{' '}
              {selectedFood.fat_per_100g}g
            </Text>

            <View style={styles.inputsRow}>
              <View style={styles.inputCol}>
                <Text style={styles.inputLabel}>Serving (g)</Text>
                <TextInput
                  value={servingGramsText}
                  onChangeText={(t) => {
                    setServingGramsText(t);
                    setFormError(null);
                  }}
                  keyboardType="decimal-pad"
                  style={styles.numberInput}
                  accessibilityLabel="Serving grams"
                />
              </View>
              <View style={styles.inputCol}>
                <Text style={styles.inputLabel}>Quantity</Text>
                <TextInput
                  value={quantityText}
                  onChangeText={(t) => {
                    setQuantityText(t);
                    setFormError(null);
                  }}
                  keyboardType="decimal-pad"
                  style={styles.numberInput}
                  accessibilityLabel="Serving quantity"
                />
              </View>
            </View>

            <View style={styles.presetRow}>
              {[
                {
                  label: `Default (${Math.round(selectedFood.default_serving_g)}g)`,
                  g: selectedFood.default_serving_g,
                },
                { label: '100 g', g: 100 },
                { label: '50 g', g: 50 },
              ].map((preset) => (
                <Pressable
                  key={preset.label}
                  onPress={() => setServingGramsText(String(Math.round(preset.g)))}
                  style={styles.presetChip}
                  accessibilityRole="button"
                >
                  <Text style={styles.presetText}>{preset.label}</Text>
                </Pressable>
              ))}
            </View>

            {previewNutrition && (
              <View style={styles.previewBox}>
                <Text style={styles.previewKcal}>{previewNutrition.kcal} kcal</Text>
                <Text style={styles.previewMacros}>
                  Protein {previewNutrition.protein}g • Carbs {previewNutrition.carbs}g • Fat{' '}
                  {previewNutrition.fat}g
                </Text>
              </View>
            )}

            {formError && <Text style={styles.errorText}>{formError}</Text>}

            <Pressable
              onPress={handleLogSelectedFood}
              style={styles.logButton}
              accessibilityRole="button"
              accessibilityLabel={`Log to ${MEAL_LABELS[mealType]}`}
            >
              <Text style={styles.logButtonText}>Log to {MEAL_LABELS[mealType]}</Text>
            </Pressable>
          </View>
        ) : normalizedQuery.length < 2 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>Type at least 2 characters to search foods.</Text>
          </View>
        ) : searchQuery.isPending ? (
          <FoodSearchSkeleton />
        ) : searchQuery.isError ? (
          <ErrorStateCard
            title="Search failed"
            message={
              searchQuery.error instanceof AppError
                ? searchQuery.error.userMessage
                : 'Could not search foods.'
            }
            onRetry={() => void searchQuery.refetch()}
          />
        ) : (
          <FlatList
            data={searchQuery.data}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            removeClippedSubviews
            initialNumToRender={12}
            maxToRenderPerBatch={10}
            windowSize={7}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>
                  No foods matched &ldquo;{debouncedQuery.trim()}&rdquo;.
                </Text>
              </View>
            }
            renderItem={({ item }) => (
              <Pressable
                onPress={() => handleSelectFood(item)}
                style={styles.resultRow}
                accessibilityRole="button"
                accessibilityLabel={`Select ${item.name}`}
              >
                <View style={styles.resultLeft}>
                  <Text style={styles.resultName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={styles.resultMeta}>
                    {item.serving_label} • {item.source.toUpperCase()}
                    {item.is_outlier ? ' • Outlier' : ''}
                  </Text>
                </View>
                <Text style={styles.resultKcal}>{Math.round(item.kcal_per_100g)} kcal/100g</Text>
              </Pressable>
            )}
          />
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  safeArea: { flex: 1, padding: 16, gap: 12 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  closeText: { color: '#10B981', fontWeight: '700', fontSize: 15 },
  mealRow: { flexDirection: 'row', gap: 6 },
  mealChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#1E293B',
    alignItems: 'center',
  },
  mealChipActive: { backgroundColor: '#10B981' },
  mealChipText: { color: '#CBD5E1', fontSize: 12, fontWeight: '600' },
  mealChipTextActive: { color: '#052E16', fontWeight: '700' },
  searchInput: {
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0F172A',
    color: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  listContent: { gap: 8, paddingBottom: 24 },
  resultRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },
  resultLeft: { flex: 1, gap: 2 },
  resultName: { color: '#F8FAFC', fontSize: 14, fontWeight: '600' },
  resultMeta: { color: '#94A3B8', fontSize: 11 },
  resultKcal: { color: '#10B981', fontSize: 12, fontWeight: '700' },
  emptyBox: {
    padding: 24,
    borderRadius: 12,
    backgroundColor: '#1E293B',
    alignItems: 'center',
  },
  emptyText: { color: '#94A3B8', fontSize: 13, textAlign: 'center' },
  detailCard: {
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  detailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  detailTitle: { color: '#F8FAFC', fontSize: 17, fontWeight: '700', flex: 1 },
  changeFoodText: { color: '#10B981', fontWeight: '700', fontSize: 13 },
  detailMeta: { color: '#94A3B8', fontSize: 12 },
  inputsRow: { flexDirection: 'row', gap: 10 },
  inputCol: { flex: 1, gap: 4 },
  inputLabel: { color: '#CBD5E1', fontSize: 12, fontWeight: '600' },
  numberInput: {
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0F172A',
    color: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetChip: {
    backgroundColor: '#0F172A',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  presetText: { color: '#CBD5E1', fontSize: 12, fontWeight: '600' },
  previewBox: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 12,
    gap: 2,
  },
  previewKcal: { color: '#10B981', fontSize: 20, fontWeight: '800' },
  previewMacros: { color: '#CBD5E1', fontSize: 12 },
  errorText: { color: '#FCA5A5', fontSize: 12 },
  logButton: {
    backgroundColor: '#10B981',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  logButtonText: { color: '#052E16', fontSize: 15, fontWeight: '700' },
});
