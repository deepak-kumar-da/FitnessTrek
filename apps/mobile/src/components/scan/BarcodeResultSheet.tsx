import {
  MEAL_LABELS,
  MEAL_TYPES,
  buildManualFoodItem,
  scaleFoodNutrition,
  validateManualFoodInput,
  type BarcodeLookupResult,
  type FoodItem,
  type MealType,
} from '@fitnesstrek/shared';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

export interface BarcodeResultSheetProps {
  barcode: string;
  lookupResult: BarcodeLookupResult | null;
  loading: boolean;
  errorMessage: string | null;
  initialMealType: MealType;
  submitting: boolean;
  onRetryLookup: () => void;
  onScanAnother: () => void;
  onOpenManualSearch: () => void;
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
  }) => Promise<void>;
}

const SOURCE_LABELS: Record<BarcodeLookupResult['source'], string> = {
  catalog: 'Catalog Cache',
  openfoodfacts: 'Open Food Facts (Cached)',
  local_cache: 'Offline Cache',
};

export function BarcodeResultSheet({
  barcode,
  lookupResult,
  loading,
  errorMessage,
  initialMealType,
  submitting,
  onRetryLookup,
  onScanAnother,
  onOpenManualSearch,
  onConfirmLog,
}: BarcodeResultSheetProps) {
  const foundFood = lookupResult?.found ? lookupResult.food : null;
  const isNotFound = !loading && !errorMessage && lookupResult !== null && !lookupResult.found;

  const [mealType, setMealType] = useState<MealType>(initialMealType);
  const [servingGramsText, setServingGramsText] = useState(() =>
    foundFood ? String(Math.round(foundFood.default_serving_g || 100)) : '100',
  );
  const [quantityText, setQuantityText] = useState('1');

  // Manual packaged food fallback state when barcode isn't in catalog/OFF
  const [manualName, setManualName] = useState('');
  const [manualKcal, setManualKcal] = useState('');
  const [manualProtein, setManualProtein] = useState('0');
  const [manualCarbs, setManualCarbs] = useState('0');
  const [manualFat, setManualFat] = useState('0');
  const [formError, setFormError] = useState<string | null>(null);

  const activeFood: FoodItem | null = useMemo(() => {
    if (foundFood) {
      return foundFood;
    }
    if (!isNotFound && !errorMessage) {
      return null;
    }
    const validation = validateManualFoodInput({
      name: manualName,
      kcalPer100g: Number(manualKcal),
      proteinPer100g: Number(manualProtein),
      carbsPer100g: Number(manualCarbs),
      fatPer100g: Number(manualFat),
      servingGrams: Number(servingGramsText),
    });
    if (!validation.valid) {
      return null;
    }
    return buildManualFoodItem({
      barcode,
      name: manualName,
      kcalPer100g: Number(manualKcal),
      proteinPer100g: Number(manualProtein),
      carbsPer100g: Number(manualCarbs),
      fatPer100g: Number(manualFat),
      defaultServingG: Number(servingGramsText),
      source: 'barcode_manual',
      sourceId: barcode,
    });
  }, [
    barcode,
    errorMessage,
    foundFood,
    isNotFound,
    manualCarbs,
    manualFat,
    manualKcal,
    manualName,
    manualProtein,
    servingGramsText,
  ]);

  const preview = useMemo(() => {
    if (!activeFood) {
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
      kcalPer100g: activeFood.kcal_per_100g,
      proteinPer100g: activeFood.protein_per_100g,
      carbsPer100g: activeFood.carbs_per_100g,
      fatPer100g: activeFood.fat_per_100g,
      servingG: servingGrams,
      quantity,
    });
  }, [activeFood, quantityText, servingGramsText]);

  const handleConfirm = async (): Promise<void> => {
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

    if (!foundFood) {
      const validation = validateManualFoodInput({
        name: manualName,
        kcalPer100g: Number(manualKcal),
        proteinPer100g: Number(manualProtein),
        carbsPer100g: Number(manualCarbs),
        fatPer100g: Number(manualFat),
        servingGrams,
      });
      if (!validation.valid) {
        const firstMsg = Object.values(validation.errors)[0] ?? 'Check nutrition fields.';
        setFormError(firstMsg);
        return;
      }
    }

    if (!activeFood || !preview) {
      setFormError('Complete food nutrition details before logging.');
      return;
    }

    setFormError(null);
    await onConfirmLog({
      food: activeFood,
      mealType,
      quantity,
      servingGrams,
      kcal: preview.kcal,
      protein: preview.protein,
      carbs: preview.carbs,
      fat: preview.fat,
      serving: `${Math.round(servingGrams)} g`,
    });
  };

  if (loading) {
    return (
      <View style={styles.card}>
        <ActivityIndicator color="#10B981" size="large" />
        <Text style={styles.loadingText}>Looking up barcode {barcode}...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text style={styles.kicker}>BARCODE {barcode}</Text>
          <Text style={styles.title}>
            {foundFood ? foundFood.name : 'Barcode Not Found — Enter Manually'}
          </Text>
        </View>
        <Pressable onPress={onScanAnother} style={styles.ghostButton} accessibilityRole="button">
          <Text style={styles.ghostButtonText}>Scan Again</Text>
        </Pressable>
      </View>

      {lookupResult?.found && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{SOURCE_LABELS[lookupResult.source]}</Text>
        </View>
      )}

      {errorMessage && (
        <View style={styles.errorBox} accessibilityRole="alert">
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Pressable onPress={onRetryLookup} style={styles.retryButton} accessibilityRole="button">
            <Text style={styles.retryText}>Retry Lookup</Text>
          </Pressable>
        </View>
      )}

      {foundFood ? (
        <Text style={styles.metaText}>
          Per 100g: {Math.round(foundFood.kcal_per_100g)} kcal | P{' '}
          {Math.round(foundFood.protein_per_100g)}g | C {Math.round(foundFood.carbs_per_100g)}g | F{' '}
          {Math.round(foundFood.fat_per_100g)}g
        </Text>
      ) : (
        <View style={styles.manualForm}>
          <Text style={styles.metaText}>
            This barcode was not found in the catalog or Open Food Facts. Enter nutrition per 100 g
            or search the food catalog.
          </Text>

          <Text style={styles.fieldLabel}>Product Name</Text>
          <TextInput
            value={manualName}
            onChangeText={setManualName}
            placeholder="e.g., Greek Yogurt Bar"
            placeholderTextColor="#64748B"
            style={styles.input}
            accessibilityLabel="Manual product name"
          />

          <View style={styles.twoCol}>
            <View style={styles.col}>
              <Text style={styles.fieldLabel}>Kcal / 100g</Text>
              <TextInput
                value={manualKcal}
                onChangeText={setManualKcal}
                keyboardType="decimal-pad"
                placeholder="250"
                placeholderTextColor="#64748B"
                style={styles.input}
                accessibilityLabel="Calories per 100g"
              />
            </View>
            <View style={styles.col}>
              <Text style={styles.fieldLabel}>Protein (g / 100g)</Text>
              <TextInput
                value={manualProtein}
                onChangeText={setManualProtein}
                keyboardType="decimal-pad"
                style={styles.input}
                accessibilityLabel="Protein per 100g"
              />
            </View>
          </View>

          <View style={styles.twoCol}>
            <View style={styles.col}>
              <Text style={styles.fieldLabel}>Carbs (g / 100g)</Text>
              <TextInput
                value={manualCarbs}
                onChangeText={setManualCarbs}
                keyboardType="decimal-pad"
                style={styles.input}
                accessibilityLabel="Carbs per 100g"
              />
            </View>
            <View style={styles.col}>
              <Text style={styles.fieldLabel}>Fat (g / 100g)</Text>
              <TextInput
                value={manualFat}
                onChangeText={setManualFat}
                keyboardType="decimal-pad"
                style={styles.input}
                accessibilityLabel="Fat per 100g"
              />
            </View>
          </View>
        </View>
      )}

      <Text style={styles.fieldLabel}>Meal</Text>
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
          <Text style={styles.fieldLabel}>Serving (g)</Text>
          <TextInput
            value={servingGramsText}
            onChangeText={setServingGramsText}
            keyboardType="decimal-pad"
            style={styles.input}
            accessibilityLabel="Serving grams"
          />
        </View>
        <View style={styles.col}>
          <Text style={styles.fieldLabel}>Quantity</Text>
          <TextInput
            value={quantityText}
            onChangeText={setQuantityText}
            keyboardType="decimal-pad"
            style={styles.input}
            accessibilityLabel="Quantity"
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

      {formError && (
        <Text style={styles.errorText} accessibilityRole="alert">
          {formError}
        </Text>
      )}

      <Pressable
        onPress={() => void handleConfirm()}
        disabled={submitting}
        style={[styles.primaryButton, submitting && styles.buttonDisabled]}
        accessibilityRole="button"
        accessibilityLabel="Confirm and log barcode food"
      >
        <Text style={styles.primaryButtonText}>
          {submitting ? 'Logging...' : 'Confirm & Log Food'}
        </Text>
      </Pressable>

      <Pressable
        onPress={onOpenManualSearch}
        style={styles.secondaryButton}
        accessibilityRole="button"
      >
        <Text style={styles.secondaryButtonText}>Search Food Catalog Instead</Text>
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
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  headerText: { flex: 1, gap: 4 },
  kicker: { color: '#94A3B8', fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  title: { color: '#F8FAFC', fontSize: 18, fontWeight: '700' },
  loadingText: { color: '#CBD5E1', fontSize: 14, textAlign: 'center', marginTop: 8 },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
  },
  badgeText: { color: '#34D399', fontSize: 12, fontWeight: '700' },
  metaText: { color: '#CBD5E1', fontSize: 13, lineHeight: 18 },
  manualForm: { gap: 8 },
  fieldLabel: { color: '#CBD5E1', fontSize: 12, fontWeight: '600' },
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
  twoCol: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, gap: 6 },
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
  primaryButton: {
    backgroundColor: '#10B981',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryButtonText: { color: '#052E16', fontSize: 15, fontWeight: '800' },
  secondaryButton: {
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  secondaryButtonText: { color: '#CBD5E1', fontSize: 14, fontWeight: '600' },
  ghostButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  ghostButtonText: { color: '#CBD5E1', fontSize: 12, fontWeight: '600' },
  buttonDisabled: { opacity: 0.6 },
});
