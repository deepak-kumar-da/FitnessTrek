import { kgToLb, lbToKg, type Profile, type WeightLog } from '@fitnesstrek/shared';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';

export interface WeightCardProps {
  profile: Profile;
  latestWeightLog: WeightLog | null;
  isUpdating: boolean;
  onUpdateWeight: (weightKg: number) => void;
}

export function WeightCard({
  profile,
  latestWeightLog,
  isUpdating,
  onUpdateWeight,
}: WeightCardProps) {
  const currentKg = latestWeightLog?.weight_kg ?? profile.start_weight_kg;
  const isImperial = profile.units === 'imperial';
  const unitLabel = isImperial ? 'lb' : 'kg';

  const formatWeight = (kg: number): string => (isImperial ? kgToLb(kg).toFixed(1) : kg.toFixed(1));

  const [editing, setEditing] = useState(false);
  const [weightInput, setWeightInput] = useState(() => formatWeight(currentKg));
  const [errorText, setErrorText] = useState<string | null>(null);

  const handleOpenEditor = (): void => {
    setWeightInput(formatWeight(currentKg));
    setErrorText(null);
    setEditing(true);
  };

  const handleSave = (): void => {
    const parsed = Number(weightInput);
    const weightKg = isImperial ? lbToKg(parsed) : parsed;
    if (!Number.isFinite(weightKg) || weightKg <= 20 || weightKg >= 500) {
      setErrorText('Enter a realistic weight (21–499 kg).');
      return;
    }
    onUpdateWeight(Number(weightKg.toFixed(2)));
    setEditing(false);
  };

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.headerRow}>
        <View>
          <ThemedText type="subtitle">Weight</ThemedText>
          <Text style={styles.subtitleText} accessibilityLabel="Current and goal weight">
            Current: {formatWeight(currentKg)} {unitLabel} • Goal:{' '}
            {formatWeight(profile.goal_weight_kg)} {unitLabel}
          </Text>
          <Text style={styles.goalHint}>Daily goal: {profile.daily_kcal_goal} kcal</Text>
        </View>

        {!editing && (
          <Pressable
            onPress={handleOpenEditor}
            style={styles.updateButton}
            accessibilityRole="button"
            accessibilityLabel="Update Weight"
          >
            <Text style={styles.updateButtonText}>Update Weight</Text>
          </Pressable>
        )}
      </View>

      {editing && (
        <View style={styles.editor}>
          <View style={styles.inputRow}>
            <TextInput
              value={weightInput}
              onChangeText={(text) => {
                setWeightInput(text);
                setErrorText(null);
              }}
              keyboardType="decimal-pad"
              style={styles.input}
              accessibilityLabel={`New weight in ${unitLabel}`}
            />
            <Text style={styles.unitTag}>{unitLabel}</Text>
          </View>
          {errorText && <Text style={styles.errorText}>{errorText}</Text>}
          <View style={styles.editorActions}>
            <Pressable
              onPress={() => setEditing(false)}
              style={styles.cancelButton}
              accessibilityRole="button"
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleSave}
              disabled={isUpdating}
              style={styles.saveButton}
              accessibilityRole="button"
              accessibilityLabel="Save Weight"
            >
              <Text style={styles.saveText}>{isUpdating ? 'Saving...' : 'Save'}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, padding: 14, gap: 10 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  subtitleText: { color: '#E2E8F0', fontSize: 13, fontWeight: '600', marginTop: 2 },
  goalHint: { color: '#94A3B8', fontSize: 12, marginTop: 2 },
  updateButton: {
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    borderWidth: 1,
    borderColor: '#10B981',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  updateButtonText: { color: '#10B981', fontSize: 12, fontWeight: '700' },
  editor: { gap: 8, backgroundColor: '#0F172A', padding: 12, borderRadius: 10 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: '#F8FAFC',
    fontSize: 15,
  },
  unitTag: { color: '#94A3B8', fontWeight: '700', fontSize: 14 },
  errorText: { color: '#FCA5A5', fontSize: 12 },
  editorActions: { flexDirection: 'row', gap: 8 },
  cancelButton: {
    flex: 1,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#1E293B',
  },
  cancelText: { color: '#CBD5E1', fontWeight: '600', fontSize: 13 },
  saveButton: {
    flex: 1,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#10B981',
  },
  saveText: { color: '#052E16', fontWeight: '700', fontSize: 13 },
});
