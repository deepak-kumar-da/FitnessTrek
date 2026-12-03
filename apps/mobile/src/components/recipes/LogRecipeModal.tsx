import {
  MEAL_LABELS,
  MEAL_TYPES,
  scaleRecipeNutrition,
  type MealType,
  type Recipe,
} from '@fitnesstrek/shared';
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

export interface LogRecipeModalProps {
  visible: boolean;
  recipe: Recipe | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onConfirm: (payload: {
    mealType: MealType;
    servings: number;
    kcal: number;
    protein: number;
    carbs: number;
    fat: number;
  }) => void;
}

const SERVING_PRESETS = [0.5, 1, 1.5, 2] as const;

export function LogRecipeModal({
  visible,
  recipe,
  isSubmitting = false,
  onClose,
  onConfirm,
}: LogRecipeModalProps) {
  const defaultMeal: MealType = useMemo(() => {
    if (!recipe) {
      return 'lunch';
    }
    const found = MEAL_TYPES.find((m) => recipe.meal_types.includes(m));
    return found ?? 'lunch';
  }, [recipe]);

  const [mealType, setMealType] = useState<MealType>(defaultMeal);
  const [servingsText, setServingsText] = useState('1');
  const [errorText, setErrorText] = useState<string | null>(null);

  const parsedServings = Number(servingsText);
  const validServings =
    Number.isFinite(parsedServings) && parsedServings > 0 && parsedServings <= 20;

  const nutrition = useMemo(() => {
    if (!recipe || !validServings) {
      return null;
    }
    return scaleRecipeNutrition(recipe, parsedServings);
  }, [parsedServings, recipe, validServings]);

  if (!recipe) {
    return null;
  }

  const handleConfirm = (): void => {
    if (!validServings || !nutrition) {
      setErrorText('Enter servings between 0.1 and 20.');
      return;
    }
    onConfirm({
      mealType,
      servings: Number(parsedServings.toFixed(2)),
      kcal: nutrition.kcal,
      protein: nutrition.protein,
      carbs: nutrition.carbs,
      fat: nutrition.fat,
    });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>Log Recipe to Tracker</Text>
          <Text style={styles.recipeName} numberOfLines={2}>
            {recipe.name}
          </Text>

          <Text style={styles.label}>Meal</Text>
          <View style={styles.mealRow}>
            {MEAL_TYPES.map((meal) => {
              const selected = mealType === meal;
              return (
                <Pressable
                  key={meal}
                  onPress={() => setMealType(meal)}
                  style={[styles.mealChip, selected && styles.mealChipActive]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.mealText, selected && styles.mealTextActive]}>
                    {MEAL_LABELS[meal]}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>Servings Eaten</Text>
          <TextInput
            value={servingsText}
            onChangeText={(text) => {
              setServingsText(text);
              setErrorText(null);
            }}
            keyboardType="decimal-pad"
            style={styles.input}
            accessibilityLabel="Servings eaten input"
          />

          <View style={styles.presetRow}>
            {SERVING_PRESETS.map((preset) => {
              const active = Number(servingsText) === preset;
              return (
                <Pressable
                  key={preset}
                  onPress={() => {
                    setServingsText(String(preset));
                    setErrorText(null);
                  }}
                  style={[styles.presetChip, active && styles.presetChipActive]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.presetText, active && styles.presetTextActive]}>
                    {preset}x
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {nutrition && (
            <View style={styles.summaryCard}>
              <Text style={styles.summaryKcal} accessibilityLabel="Logged recipe calories">
                {nutrition.kcal} kcal
              </Text>
              <Text style={styles.summaryMacros}>
                P {nutrition.protein}g • C {nutrition.carbs}g • F {nutrition.fat}g
              </Text>
            </View>
          )}

          {errorText && <Text style={styles.errorText}>{errorText}</Text>}

          <View style={styles.actions}>
            <Pressable onPress={onClose} style={styles.cancelButton} accessibilityRole="button">
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleConfirm}
              disabled={isSubmitting}
              style={styles.confirmButton}
              accessibilityRole="button"
              accessibilityLabel="Confirm Log Recipe"
            >
              <Text style={styles.confirmText}>
                {isSubmitting ? 'Logging...' : 'Log to Tracker'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#0F172A',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    gap: 10,
    borderTopWidth: 1,
    borderColor: '#1E293B',
  },
  title: { color: '#94A3B8', fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  recipeName: { color: '#F8FAFC', fontSize: 18, fontWeight: '700' },
  label: { color: '#CBD5E1', fontSize: 13, fontWeight: '600', marginTop: 4 },
  mealRow: { flexDirection: 'row', gap: 6 },
  mealChip: {
    flex: 1,
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
  },
  mealChipActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    borderColor: '#10B981',
  },
  mealText: { color: '#94A3B8', fontSize: 12, fontWeight: '700' },
  mealTextActive: { color: '#10B981' },
  input: {
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    backgroundColor: '#1E293B',
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '600',
  },
  presetRow: { flexDirection: 'row', gap: 8 },
  presetChip: {
    flex: 1,
    borderRadius: 8,
    paddingVertical: 7,
    alignItems: 'center',
    backgroundColor: '#1E293B',
  },
  presetChipActive: {
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
    borderWidth: 1,
    borderColor: '#38BDF8',
  },
  presetText: { color: '#CBD5E1', fontSize: 12, fontWeight: '700' },
  presetTextActive: { color: '#38BDF8' },
  summaryCard: {
    backgroundColor: '#1E293B',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    gap: 2,
    marginTop: 2,
  },
  summaryKcal: { color: '#10B981', fontSize: 22, fontWeight: '800' },
  summaryMacros: { color: '#CBD5E1', fontSize: 13 },
  errorText: { color: '#FCA5A5', fontSize: 13 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  cancelButton: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#1E293B',
  },
  cancelText: { color: '#E2E8F0', fontSize: 14, fontWeight: '700' },
  confirmButton: {
    flex: 2,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#10B981',
  },
  confirmText: { color: '#052E16', fontSize: 14, fontWeight: '800' },
});
