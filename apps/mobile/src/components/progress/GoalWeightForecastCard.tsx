import type { WeightPredictionResult } from '@fitnesstrek/shared';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

export function GoalWeightForecastCard({ prediction }: { prediction: WeightPredictionResult }) {
  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Estimated Goal Date</Text>
        <Text style={styles.tag}>
          {prediction.modelUsed === 'linear_regression'
            ? 'Regression Forecast'
            : prediction.modelUsed === 'energy_balance_fallback'
              ? 'Calorie Balance'
              : 'Tracking'}
        </Text>
      </View>

      <Text style={styles.dateValue} accessibilityLabel="Estimated goal weight date">
        {prediction.estimatedDateIso ?? 'Need more weight logs'}
      </Text>

      <Text style={styles.body}>{prediction.statusMessage}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 16,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#1E293B',
    gap: 6,
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: '#F8FAFC', fontSize: 16, fontWeight: '700' },
  tag: { color: '#38BDF8', fontSize: 11, fontWeight: '700' },
  dateValue: { color: '#10B981', fontSize: 22, fontWeight: '800' },
  body: { color: '#94A3B8', fontSize: 12, lineHeight: 17 },
});
