import { MEAL_LABELS, MEAL_TYPES, type FoodLog, type MealType } from '@fitnesstrek/shared';
import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

export interface EditFoodLogModalProps {
  log: FoodLog | null;
  visible: boolean;
  onClose: () => void;
  onSave: (patch: {
    id: string;
    meal_type: MealType;
    quantity: number;
    kcal: number;
    protein: number;
    carbs: number;
    fat: number;
    serving: string;
  }) => void;
}

export function EditFoodLogModal({ log, visible, onClose, onSave }: EditFoodLogModalProps) {
  const [quantityText, setQuantityText] = useState(() => String(log?.quantity ?? 1));
  const [mealType, setMealType] = useState<MealType>(log?.meal_type ?? 'breakfast');
  const [errorText, setErrorText] = useState<string | null>(null);

  if (!log) {
    return null;
  }

  const handleSave = (): void => {
    const nextQty = Number(quantityText);
    if (!Number.isFinite(nextQty) || nextQty <= 0) {
      setErrorText('Enter a quantity greater than zero.');
      return;
    }

    const baseQty = log.quantity > 0 ? log.quantity : 1;
    const ratio = nextQty / baseQty;

    onSave({
      id: log.id,
      meal_type: mealType,
      quantity: Number(nextQty.toFixed(2)),
      kcal: Math.round(log.kcal * ratio),
      protein: Number((log.protein * ratio).toFixed(1)),
      carbs: Number((log.carbs * ratio).toFixed(1)),
      fat: Number((log.fat * ratio).toFixed(1)),
      serving: log.serving,
    });
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>{log.name}</Text>
          <Text style={styles.subtitle}>Serving: {log.serving}</Text>

          <View style={styles.field}>
            <Text style={styles.label}>Quantity</Text>
            <TextInput
              value={quantityText}
              onChangeText={(text) => {
                setQuantityText(text);
                setErrorText(null);
              }}
              keyboardType="decimal-pad"
              style={styles.input}
              accessibilityLabel="Edit quantity"
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Meal</Text>
            <View style={styles.chipRow}>
              {MEAL_TYPES.map((m) => (
                <Pressable
                  key={m}
                  onPress={() => setMealType(m)}
                  style={[styles.chip, mealType === m && styles.chipActive]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.chipText, mealType === m && styles.chipTextActive]}>
                    {MEAL_LABELS[m]}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          {errorText && <Text style={styles.error}>{errorText}</Text>}

          <View style={styles.actions}>
            <Pressable onPress={onClose} style={styles.cancelButton} accessibilityRole="button">
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleSave}
              style={styles.saveButton}
              accessibilityRole="button"
              accessibilityLabel="Save food log changes"
            >
              <Text style={styles.saveText}>Save</Text>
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
    backgroundColor: '#1E293B',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    gap: 14,
  },
  title: { color: '#F8FAFC', fontSize: 18, fontWeight: '700' },
  subtitle: { color: '#94A3B8', fontSize: 13 },
  field: { gap: 6 },
  label: { color: '#CBD5E1', fontSize: 13, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0F172A',
    color: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
  },
  chipActive: { backgroundColor: '#10B981', borderColor: '#10B981' },
  chipText: { color: '#CBD5E1', fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: '#052E16' },
  error: { color: '#FCA5A5', fontSize: 12 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  cancelButton: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#0F172A',
  },
  cancelText: { color: '#CBD5E1', fontWeight: '600' },
  saveButton: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#10B981',
  },
  saveText: { color: '#052E16', fontWeight: '700' },
});
