import {
  MEAL_LABELS,
  MEAL_TYPES,
  scaleFoodNutrition,
  type FoodItem,
  type FoodPrediction,
  type MealType,
} from '@fitnesstrek/shared';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { searchFoodCandidatesForDish } from '@/lib/scanService';

export interface FoodPredictionsSheetProps {
  imageUri: string;
  predictions: FoodPrediction[];
  loading: boolean;
  errorMessage: string | null;
  consentEnabled: boolean;
  initialMealType: MealType;
  submitting: boolean;
  onRetryRecognition: () => void;
  onRetakePhoto: () => void;
  onConfirmLog: (params: {
    food: FoodItem;
    mealType: MealType;
    quantity: number;
    servingGrams: number;
    kcal: number;
    protein: number;
    carbs: number;
    fat: number;
    serving: string;
    predictedLabel: string | null;
    confirmedLabel: string;
    confidence: number | null;
  }) => Promise<void>;
}

export function FoodPredictionsSheet({
  imageUri,
  predictions,
  loading,
  errorMessage,
  consentEnabled,
  initialMealType,
  submitting,
  onRetryRecognition,
  onRetakePhoto,
  onConfirmLog,
}: FoodPredictionsSheetProps) {
  const [selectedPredictionIdx, setSelectedPredictionIdx] = useState(0);
  const [catalogCandidates, setCatalogCandidates] = useState<FoodItem[]>([]);
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [candidateSearchText, setCandidateSearchText] = useState('');
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [mealType, setMealType] = useState<MealType>(initialMealType);
  const [servingGramsText, setServingGramsText] = useState('100');
  const [quantityText, setQuantityText] = useState('1');
  const [formError, setFormError] = useState<string | null>(null);

  const activePrediction = predictions[selectedPredictionIdx] ?? null;

  useEffect(() => {
    let cancelled = false;
    async function loadMatches() {
      const label = activePrediction?.label ?? '';
      if (activePrediction && activePrediction.foods.length > 0) {
        setCatalogCandidates(activePrediction.foods);
        setSelectedFood(activePrediction.foods[0] ?? null);
        setServingGramsText(
          String(Math.round(activePrediction.foods[0]?.default_serving_g ?? 100)),
        );
        return;
      }

      if (!label) {
        setCatalogCandidates([]);
        setSelectedFood(null);
        return;
      }

      setCandidatesLoading(true);
      try {
        const matches = await searchFoodCandidatesForDish(label);
        if (!cancelled) {
          setCatalogCandidates(matches);
          setSelectedFood(matches[0] ?? null);
          if (matches[0]) {
            setServingGramsText(String(Math.round(matches[0].default_serving_g || 100)));
          }
        }
      } catch {
        if (!cancelled) {
          setCatalogCandidates([]);
        }
      } finally {
        if (!cancelled) {
          setCandidatesLoading(false);
        }
      }
    }
    void loadMatches();
    return () => {
      cancelled = true;
    };
  }, [activePrediction]);

  const handleManualDishSearch = async (): Promise<void> => {
    const query = candidateSearchText.trim();
    if (!query) {
      return;
    }
    setCandidatesLoading(true);
    setFormError(null);
    try {
      const matches = await searchFoodCandidatesForDish(query);
      setCatalogCandidates(matches);
      setSelectedFood(matches[0] ?? null);
      if (matches[0]) {
        setServingGramsText(String(Math.round(matches[0].default_serving_g || 100)));
      }
    } catch {
      setFormError('Could not search foods table.');
    } finally {
      setCandidatesLoading(false);
    }
  };

  const preview = useMemo(() => {
    if (!selectedFood) {
      return null;
    }
    const servingGrams = Number(servingGramsText);
    const quantity = Number(quantityText);
    if (
      !Number.isFinite(servingGrams) ||
      servingGrams <= 0 ||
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
      servingG: servingGrams,
      quantity,
    });
  }, [quantityText, selectedFood, servingGramsText]);

  const handleConfirm = async (): Promise<void> => {
    if (!selectedFood || !preview) {
      setFormError(
        'Select a matching food from the foods catalog and confirm portion before logging.',
      );
      return;
    }
    const servingGrams = Number(servingGramsText);
    const quantity = Number(quantityText);
    if (!Number.isFinite(servingGrams) || servingGrams <= 0) {
      setFormError('Serving size must be greater than 0 g.');
      return;
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      setFormError('Quantity must be greater than 0.');
      return;
    }

    setFormError(null);
    await onConfirmLog({
      food: selectedFood,
      mealType,
      quantity,
      servingGrams,
      kcal: preview.kcal,
      protein: preview.protein,
      carbs: preview.carbs,
      fat: preview.fat,
      serving: `${Math.round(servingGrams)} g`,
      predictedLabel: predictions[0]?.label ?? null,
      confirmedLabel: selectedFood.name,
      confidence: activePrediction?.confidence ?? null,
    });
  };

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.card}>
      <View style={styles.headerRow}>
        <Image
          source={{ uri: imageUri }}
          style={styles.thumb}
          accessibilityLabel="Captured meal photo"
        />
        <View style={styles.headerText}>
          <Text style={styles.kicker}>CONFIRM DISH &amp; PORTION</Text>
          <Text style={styles.title}>Select your dish before logging</Text>
          <Pressable onPress={onRetakePhoto} style={styles.ghostButton} accessibilityRole="button">
            <Text style={styles.ghostButtonText}>Retake Photo</Text>
          </Pressable>
        </View>
      </View>

      {loading && (
        <View style={styles.centerRow}>
          <ActivityIndicator color="#10B981" />
          <Text style={styles.metaText}>Recognizing dish...</Text>
        </View>
      )}

      {errorMessage && (
        <View style={styles.errorBox} accessibilityRole="alert">
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Pressable
            onPress={onRetryRecognition}
            style={styles.retryButton}
            accessibilityRole="button"
          >
            <Text style={styles.retryText}>Retry Recognition</Text>
          </Pressable>
        </View>
      )}

      {!loading && predictions.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Top 3 Predicted Dishes</Text>
          <View style={styles.predList}>
            {predictions.slice(0, 3).map((pred, index) => {
              const active = index === selectedPredictionIdx;
              const pct = Math.round(pred.confidence * 100);
              return (
                <Pressable
                  key={`${pred.label}-${index}`}
                  onPress={() => {
                    setSelectedPredictionIdx(index);
                    setFormError(null);
                  }}
                  style={[styles.predChip, active && styles.predChipActive]}
                  accessibilityRole="button"
                  accessibilityLabel={`${pred.label} ${pct} percent confidence`}
                >
                  <Text style={[styles.predLabel, active && styles.predTextActive]}>
                    {pred.label}
                  </Text>
                  <Text style={[styles.predPct, active && styles.predTextActive]}>{pct}%</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>Match Nutrition in Foods Table</Text>
        <View style={styles.searchRow}>
          <TextInput
            value={candidateSearchText}
            onChangeText={setCandidateSearchText}
            placeholder="Search dish name in foods..."
            placeholderTextColor="#64748B"
            style={styles.searchInput}
            accessibilityLabel="Search dish nutrition in foods catalog"
          />
          <Pressable
            onPress={() => void handleManualDishSearch()}
            style={styles.searchButton}
            accessibilityRole="button"
          >
            <Text style={styles.searchButtonText}>Find</Text>
          </Pressable>
        </View>

        {candidatesLoading ? (
          <ActivityIndicator color="#10B981" />
        ) : catalogCandidates.length === 0 ? (
          <Text style={styles.metaText}>
            No foods matched yet. Search above to pick the nutrition entry for this meal.
          </Text>
        ) : (
          <View style={styles.foodList}>
            {catalogCandidates.map((item) => {
              const isSelected = selectedFood?.id === item.id;
              return (
                <Pressable
                  key={item.id || item.name}
                  onPress={() => {
                    setSelectedFood(item);
                    setServingGramsText(String(Math.round(item.default_serving_g || 100)));
                    setFormError(null);
                  }}
                  style={[styles.foodItem, isSelected && styles.foodItemActive]}
                  accessibilityRole="button"
                >
                  <Text style={styles.foodName}>{item.name}</Text>
                  <Text style={styles.foodMacros}>
                    {Math.round(item.kcal_per_100g)} kcal / 100g | P{' '}
                    {Math.round(item.protein_per_100g)}g C {Math.round(item.carbs_per_100g)}g F{' '}
                    {Math.round(item.fat_per_100g)}g
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

      {selectedFood && (
        <>
          <Text style={styles.sectionLabel}>Confirm Meal &amp; Portion</Text>
          <View style={styles.chipRow}>
            {MEAL_TYPES.map((type) => (
              <Pressable
                key={type}
                onPress={() => setMealType(type)}
                style={[styles.chip, mealType === type && styles.chipActive]}
                accessibilityRole="button"
              >
                <Text style={[styles.chipText, mealType === type && styles.chipTextActive]}>
                  {MEAL_LABELS[type]}
                </Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.twoCol}>
            <View style={styles.col}>
              <Text style={styles.sectionLabel}>Portion (g)</Text>
              <TextInput
                value={servingGramsText}
                onChangeText={setServingGramsText}
                keyboardType="decimal-pad"
                style={styles.input}
                accessibilityLabel="Dish portion grams"
              />
            </View>
            <View style={styles.col}>
              <Text style={styles.sectionLabel}>Quantity</Text>
              <TextInput
                value={quantityText}
                onChangeText={setQuantityText}
                keyboardType="decimal-pad"
                style={styles.input}
                accessibilityLabel="Dish quantity"
              />
            </View>
          </View>

          {preview && (
            <View style={styles.previewBox}>
              <Text style={styles.previewKcal}>{Math.round(preview.kcal)} kcal</Text>
              <Text style={styles.previewMacros}>
                P {preview.protein}g | C {preview.carbs}g | F {preview.fat}g
              </Text>
            </View>
          )}
        </>
      )}

      <Text style={styles.consentNote}>
        {consentEnabled
          ? 'Scan training consent ON: confirmed dish and photo will be stored in scan_logs.'
          : 'Scan training consent OFF in Settings: photo is not stored after confirmation.'}
      </Text>

      {formError && (
        <Text style={styles.errorText} accessibilityRole="alert">
          {formError}
        </Text>
      )}

      <Pressable
        onPress={() => void handleConfirm()}
        disabled={submitting || !selectedFood}
        style={[styles.primaryButton, (submitting || !selectedFood) && styles.buttonDisabled]}
        accessibilityRole="button"
        accessibilityLabel="Confirm dish and log food"
      >
        <Text style={styles.primaryButtonText}>
          {submitting ? 'Logging...' : 'Confirm & Log Dish'}
        </Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  card: {
    borderRadius: 16,
    padding: 18,
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
    gap: 12,
  },
  headerRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  thumb: { width: 72, height: 72, borderRadius: 12, backgroundColor: '#0F172A' },
  headerText: { flex: 1, gap: 4 },
  kicker: { color: '#94A3B8', fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  title: { color: '#F8FAFC', fontSize: 16, fontWeight: '700' },
  centerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  section: { gap: 8 },
  sectionLabel: { color: '#CBD5E1', fontSize: 12, fontWeight: '700' },
  metaText: { color: '#CBD5E1', fontSize: 13 },
  predList: { gap: 8 },
  predChip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0F172A',
  },
  predChipActive: { backgroundColor: '#10B981', borderColor: '#10B981' },
  predLabel: { color: '#F8FAFC', fontSize: 14, fontWeight: '700' },
  predPct: { color: '#34D399', fontSize: 13, fontWeight: '700' },
  predTextActive: { color: '#052E16' },
  searchRow: { flexDirection: 'row', gap: 8 },
  searchInput: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0F172A',
    color: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  searchButton: {
    borderRadius: 10,
    backgroundColor: '#334155',
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  searchButtonText: { color: '#F8FAFC', fontSize: 13, fontWeight: '700' },
  foodList: { gap: 8 },
  foodItem: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0F172A',
    padding: 10,
    gap: 3,
  },
  foodItemActive: { borderColor: '#10B981', backgroundColor: 'rgba(16, 185, 129, 0.12)' },
  foodName: { color: '#F8FAFC', fontSize: 14, fontWeight: '700' },
  foodMacros: { color: '#94A3B8', fontSize: 12 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0F172A',
  },
  chipActive: { backgroundColor: '#10B981', borderColor: '#10B981' },
  chipText: { color: '#CBD5E1', fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: '#052E16' },
  twoCol: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, gap: 6 },
  input: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0F172A',
    color: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  previewBox: {
    borderRadius: 12,
    padding: 12,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  previewKcal: { color: '#34D399', fontSize: 16, fontWeight: '800' },
  previewMacros: { color: '#CBD5E1', fontSize: 13, fontWeight: '600' },
  consentNote: { color: '#94A3B8', fontSize: 12, lineHeight: 16 },
  errorBox: {
    borderRadius: 10,
    padding: 12,
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    gap: 8,
  },
  errorText: { color: '#FCA5A5', fontSize: 13, fontWeight: '600' },
  retryButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#EF4444',
  },
  retryText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  ghostButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
    marginTop: 4,
  },
  ghostButtonText: { color: '#CBD5E1', fontSize: 12, fontWeight: '600' },
  primaryButton: {
    backgroundColor: '#10B981',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryButtonText: { color: '#052E16', fontSize: 15, fontWeight: '800' },
  buttonDisabled: { opacity: 0.6 },
});
