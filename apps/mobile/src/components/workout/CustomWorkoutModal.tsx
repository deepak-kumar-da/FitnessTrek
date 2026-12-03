import { CUSTOM_WORKOUT_CATEGORIES, calculateWorkoutBurnKcal } from '@fitnesstrek/shared';
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

export interface CustomWorkoutModalProps {
  visible: boolean;
  weightKg: number;
  isSaving?: boolean;
  onClose: () => void;
  onSave: (input: { name: string; category: string; met: number }) => void;
}

const MET_PRESETS = [
  { label: 'Light (3.0)', met: 3.0 },
  { label: 'Moderate (5.5)', met: 5.5 },
  { label: 'Vigorous (8.0)', met: 8.0 },
  { label: 'Intense (10.5)', met: 10.5 },
] as const;

export function CustomWorkoutModal({
  visible,
  weightKg,
  isSaving = false,
  onClose,
  onSave,
}: CustomWorkoutModalProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>('Custom');
  const [metText, setMetText] = useState('5.5');
  const [errorText, setErrorText] = useState<string | null>(null);

  const parsedMet = Number(metText);
  const previewBurn30 = useMemo(() => {
    if (!Number.isFinite(parsedMet) || parsedMet <= 0 || parsedMet > 30) {
      return null;
    }
    return calculateWorkoutBurnKcal({
      met: parsedMet,
      weightKg,
      durationMinutes: 30,
    });
  }, [parsedMet, weightKg]);

  const handleSave = (): void => {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setErrorText('Enter a workout name (at least 2 characters).');
      return;
    }
    if (!Number.isFinite(parsedMet) || parsedMet <= 0 || parsedMet > 30) {
      setErrorText('Enter a MET value between 0.5 and 30.');
      return;
    }

    onSave({
      name: trimmed,
      category,
      met: Number(parsedMet.toFixed(1)),
    });
    setName('');
    setMetText('5.5');
    setErrorText(null);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>Create Custom Workout</Text>
          <Text style={styles.subtitle}>
            Save your own activity with a custom MET intensity for instant logging.
          </Text>

          <Text style={styles.fieldLabel}>Workout Name</Text>
          <TextInput
            value={name}
            onChangeText={(text) => {
              setName(text);
              setErrorText(null);
            }}
            placeholder="e.g. Kettlebell Complex"
            placeholderTextColor="#64748B"
            style={styles.input}
            accessibilityLabel="Custom workout name"
          />

          <Text style={styles.fieldLabel}>Category</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryRow}
          >
            {CUSTOM_WORKOUT_CATEGORIES.map((item) => {
              const selected = category === item;
              return (
                <Pressable
                  key={item}
                  onPress={() => setCategory(item)}
                  style={[styles.categoryChip, selected && styles.categoryChipActive]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.categoryText, selected && styles.categoryTextActive]}>
                    {item}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Text style={styles.fieldLabel}>MET Value (intensity)</Text>
          <TextInput
            value={metText}
            onChangeText={(text) => {
              setMetText(text);
              setErrorText(null);
            }}
            keyboardType="decimal-pad"
            placeholder="5.5"
            placeholderTextColor="#64748B"
            style={styles.input}
            accessibilityLabel="Custom workout MET value"
          />

          <View style={styles.presetRow}>
            {MET_PRESETS.map((preset) => (
              <Pressable
                key={preset.label}
                onPress={() => {
                  setMetText(String(preset.met));
                  setErrorText(null);
                }}
                style={styles.presetChip}
                accessibilityRole="button"
              >
                <Text style={styles.presetText}>{preset.label}</Text>
              </Pressable>
            ))}
          </View>

          {previewBurn30 !== null && (
            <Text style={styles.previewText}>
              At {weightKg.toFixed(1)} kg, 30 min burns ~{previewBurn30} kcal
            </Text>
          )}

          {errorText && <Text style={styles.errorText}>{errorText}</Text>}

          <View style={styles.actions}>
            <Pressable onPress={onClose} style={styles.cancelButton} accessibilityRole="button">
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleSave}
              disabled={isSaving}
              style={styles.saveButton}
              accessibilityRole="button"
              accessibilityLabel="Save Custom Workout"
            >
              <Text style={styles.saveText}>{isSaving ? 'Saving...' : 'Save Workout'}</Text>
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
  title: { color: '#F8FAFC', fontSize: 18, fontWeight: '700' },
  subtitle: { color: '#94A3B8', fontSize: 13 },
  fieldLabel: { color: '#CBD5E1', fontSize: 13, fontWeight: '600', marginTop: 4 },
  input: {
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    backgroundColor: '#1E293B',
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: '#F8FAFC',
    fontSize: 15,
  },
  categoryRow: { gap: 8, paddingVertical: 2 },
  categoryChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
  },
  categoryChipActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.18)',
    borderColor: '#10B981',
  },
  categoryText: { color: '#CBD5E1', fontSize: 12, fontWeight: '600' },
  categoryTextActive: { color: '#10B981' },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#1E293B',
  },
  presetText: { color: '#38BDF8', fontSize: 12, fontWeight: '600' },
  previewText: { color: '#10B981', fontSize: 13, fontWeight: '600' },
  errorText: { color: '#FCA5A5', fontSize: 13 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  cancelButton: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#1E293B',
  },
  cancelText: { color: '#E2E8F0', fontWeight: '700', fontSize: 14 },
  saveButton: {
    flex: 2,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#10B981',
  },
  saveText: { color: '#052E16', fontWeight: '800', fontSize: 14 },
});
