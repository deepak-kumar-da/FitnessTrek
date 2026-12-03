import {
  calculateHealthyWeightRangeKg,
  kgToLb,
  type BmiCategory,
  type Units,
} from '@fitnesstrek/shared';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';

export interface BmiCardProps {
  bmi: number;
  category: BmiCategory;
  weightKg: number;
  heightCm: number;
  units: Units;
}

const CATEGORY_COLORS: Record<BmiCategory, string> = {
  Underweight: '#38BDF8',
  Normal: '#10B981',
  Overweight: '#F59E0B',
  Obese: '#EF4444',
};

export function BmiCard({ bmi, category, weightKg, heightCm, units }: BmiCardProps) {
  const range = calculateHealthyWeightRangeKg(heightCm);
  const isImperial = units === 'imperial';
  const color = CATEGORY_COLORS[category];

  const weightLabel = isImperial
    ? `${kgToLb(weightKg).toFixed(1)} lb`
    : `${weightKg.toFixed(1)} kg`;
  const rangeLabel = isImperial
    ? `${kgToLb(range.minKg).toFixed(0)}–${kgToLb(range.maxKg).toFixed(0)} lb`
    : `${range.minKg}–${range.maxKg} kg`;

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.headerRow}>
        <ThemedText type="subtitle">Body Mass Index (BMI)</ThemedText>
        <View style={[styles.badge, { borderColor: color, backgroundColor: `${color}22` }]}>
          <Text style={[styles.badgeText, { color }]}>{category}</Text>
        </View>
      </View>

      <View style={styles.mainRow}>
        <Text style={[styles.bmiNumber, { color }]} accessibilityLabel="BMI value">
          {bmi.toFixed(1)}
        </Text>
        <View style={styles.detailsCol}>
          <Text style={styles.detailText}>
            Current weight: {weightLabel} • Height: {Math.round(heightCm)} cm
          </Text>
          <Text style={styles.rangeHint}>Healthy BMI range: {rangeLabel}</Text>
        </View>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, padding: 16, gap: 10 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  badge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: { fontSize: 12, fontWeight: '700' },
  mainRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  bmiNumber: { fontSize: 32, fontWeight: '800' },
  detailsCol: { flex: 1, gap: 3 },
  detailText: { color: '#E2E8F0', fontSize: 13, fontWeight: '600' },
  rangeHint: { color: '#94A3B8', fontSize: 12 },
});
