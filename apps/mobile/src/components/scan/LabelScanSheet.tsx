import {
  MEAL_LABELS,
  MEAL_TYPES,
  buildManualFoodItem,
  scaleFoodNutrition,
  validateManualFoodInput,
  type FoodItem,
  type LabelOcrExtracted,
  type MealType,
} from '@fitnesstrek/shared';
import React, { useMemo, useState } from 'react';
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

export interface LabelScanSheetProps {
  imageUri: string | null;
  extracted?: LabelOcrExtracted;
  loading: boolean;
  infoMessage: string | null;
  initialMealType: MealType;
  submitting: boolean;
  onRetake: () => void;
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

export function LabelScanSheet({
  imageUri,
  extracted,
  loading,
  infoMessage,
  initialMealType,
  submitting,
  onRetake,
  onConfirmLog,
}: LabelScanSheetProps) {
  const [name, setName] = useState(extracted?.name ?? '');
  const [kcalText, setKcalText] = useState(
    extracted?.kcal_per_100g !== undefined ? String(extracted.kcal_per_100g) : '',
  );
  const [proteinText, setProteinText] = useState(
    extracted?.protein_per_100g !== undefined ? String(extracted.protein_per_100g) : '0',
  );
  const [carbsText, setCarbsText] = useState(
    extracted?.carbs_per_100g !== undefined ? String(extracted.carbs_per_100g) : '0',
  );
  const [fatText, setFatText] = useState(
    extracted?.fat_per_100g !== undefined ? String(extracted.fat_per_100g) : '0',
  );
  const [servingGramsText, setServingGramsText] = useState(
    extracted?.default_serving_g !== undefined ? String(extracted.default_serving_g) : '100',
  );
  const [quantityText, setQuantityText] = useState('1');
  const [mealType, setMealType] = useState<MealType>(initialMealType);
  const [formError, setFormError] = useState<string | null>(null);

  const preview = useMemo(() => {
    const kcal = Number(kcalText);
    const protein = Number(proteinText);
    const carbs = Number(carbsText);
    const fat = Number(fatText);
    const servingGrams = Number(servingGramsText);
    const quantity = Number(quantityText);

    if (
      !Number.isFinite(kcal) ||
      kcal < 0 ||
      !Number.isFinite(servingGrams) ||
      servingGrams <= 0 ||
      !Number.isFinite(quantity) ||
      quantity <= 0
    ) {
      return null;
    }

    return scaleFoodNutrition({
      kcalPer100g: kcal,
      proteinPer100g: Number.isFinite(protein) ? protein : 0,
      carbsPer100g: Number.isFinite(carbs) ? carbs : 0,
      fatPer100g: Number.isFinite(fat) ? fat : 0,
      servingG: servingGrams,
      quantity,
    });
  }, [carbsText, fatText, kcalText, proteinText, quantityText, servingGramsText]);

  const handleConfirm = async (): Promise<void> => {
    const kcalPer100g = Number(kcalText);
    const proteinPer100g = Number(proteinText);
    const carbsPer100g = Number(carbsText);
    const fatPer100g = Number(fatText);
    const servingGrams = Number(servingGramsText);
    const quantity = Number(quantityText);

    const validation = validateManualFoodInput({
      name,
      kcalPer100g,
      proteinPer100g,
      carbsPer100g,
      fatPer100g,
      servingGrams,
    });

    if (!validation.valid) {
      setFormError(Object.values(validation.errors)[0] ?? 'Enter valid nutrition label values.');
      return;
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      setFormError('Quantity must be greater than 0.');
      return;
    }

    const food = buildManualFoodItem({
      name,
      kcalPer100g,
      proteinPer100g,
      carbsPer100g,
      fatPer100g,
      defaultServingG: servingGrams,
      source: 'label_scan',
      sourceId: `label-${Date.now()}`,
    });

    const scaled = scaleFoodNutrition({
      kcalPer100g: food.kcal_per_100g,
      proteinPer100g: food.protein_per_100g,
      carbsPer100g: food.carbs_per_100g,
      fatPer100g: food.fat_per_100g,
      servingG: servingGrams,
      quantity,
    });

    setFormError(null);
    await onConfirmLog({
      food,
      mealType,
      quantity,
      servingGrams,
      kcal: scaled.kcal,
      protein: scaled.protein,
      carbs: scaled.carbs,
      fat: scaled.fat,
      serving: `${Math.round(servingGrams)} g`,
    });
  };

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.card}>
      <View style={styles.headerRow}>
        {imageUri ? (
          <Image
            source={{ uri: imageUri }}
            style={styles.thumb}
            accessibilityLabel="Nutrition label photo"
          />
        ) : null}
        <View style={styles.headerText}>
          <Text style={styles.kicker}>FOOD LABEL ENTRY</Text>
          <Text style={styles.title}>Verify Nutrition Facts (per 100g)</Text>
          {imageUri ? (
            <Pressable onPress={onRetake} style={styles.ghostButton} accessibilityRole="button">
              <Text style={styles.ghostButtonText}>Retake Label</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {loading && (
        <View style={styles.centerRow}>
          <ActivityIndicator color="#10B981" />
          <Text style={styles.metaText}>Reading nutrition label...</Text>
        </View>
      )}

      {infoMessage && <Text style={styles.metaText}>{infoMessage}</Text>}

      <Text style={styles.label}>Food Name</Text>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="e.g., Almond Granola"
        placeholderTextColor="#64748B"
        style={styles.input}
        accessibilityLabel="Label food name"
      />

      <View style={styles.twoCol}>
        <View style={styles.col}>
          <Text style={styles.label}>Kcal / 100g</Text>
          <TextInput
            value={kcalText}
            onChangeText={setKcalText}
            keyboardType="decimal-pad"
            placeholder="420"
            placeholderTextColor="#64748B"
            style={styles.input}
            accessibilityLabel="Label calories per 100g"
          />
        </View>
        <View style={styles.col}>
          <Text style={styles.label}>Protein (g / 100g)</Text>
          <TextInput
            value={proteinText}
            onChangeText={setProteinText}
            keyboardType="decimal-pad"
            style={styles.input}
            accessibilityLabel="Label protein per 100g"
          />
        </View>
      </View>

      <View style={styles.twoCol}>
        <View style={styles.col}>
          <Text style={styles.label}>Carbs (g / 100g)</Text>
          <TextInput
            value={carbsText}
            onChangeText={setCarbsText}
            keyboardType="decimal-pad"
            style={styles.input}
            accessibilityLabel="Label carbs per 100g"
          />
        </View>
        <View style={styles.col}>
          <Text style={styles.label}>Fat (g / 100g)</Text>
          <TextInput
            value={fatText}
            onChangeText={setFatText}
            keyboardType="decimal-pad"
            style={styles.input}
            accessibilityLabel="Label fat per 100g"
          />
        </View>
      </View>

      <Text style={styles.label}>Meal</Text>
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
          <Text style={styles.label}>Serving (g)</Text>
          <TextInput
            value={servingGramsText}
            onChangeText={setServingGramsText}
            keyboardType="decimal-pad"
            style={styles.input}
            accessibilityLabel="Label serving grams"
          />
        </View>
        <View style={styles.col}>
          <Text style={styles.label}>Quantity</Text>
          <TextInput
            value={quantityText}
            onChangeText={setQuantityText}
            keyboardType="decimal-pad"
            style={styles.input}
            accessibilityLabel="Label quantity"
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
        accessibilityLabel="Confirm label food and log"
      >
        <Text style={styles.primaryButtonText}>
          {submitting ? 'Logging...' : 'Confirm & Log Food'}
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
    gap: 10,
  },
  headerRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  thumb: { width: 64, height: 64, borderRadius: 10, backgroundColor: '#0F172A' },
  headerText: { flex: 1, gap: 4 },
  kicker: { color: '#94A3B8', fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  title: { color: '#F8FAFC', fontSize: 16, fontWeight: '700' },
  centerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  metaText: { color: '#CBD5E1', fontSize: 12, lineHeight: 18 },
  label: { color: '#CBD5E1', fontSize: 12, fontWeight: '600' },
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
  errorText: { color: '#FCA5A5', fontSize: 13, fontWeight: '600' },
  ghostButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  ghostButtonText: { color: '#CBD5E1', fontSize: 12, fontWeight: '600' },
  primaryButton: {
    backgroundColor: '#10B981',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryButtonText: { color: '#052E16', fontSize: 15, fontWeight: '800' },
  buttonDisabled: { opacity: 0.6 },
});
