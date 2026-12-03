import {
  DEFAULT_DAILY_WATER_GOAL_ML,
  WATER_GLASS_ML,
  mlToFlOz,
  type Units,
  type WaterLog,
} from '@fitnesstrek/shared';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';

export interface WaterCardProps {
  waterLogs: readonly WaterLog[];
  totalMl: number;
  units: Units;
  onAddWater: (amountMl: number) => void;
  onRemoveWater: (id: string) => void;
}

export function WaterCard({
  waterLogs,
  totalMl,
  units,
  onAddWater,
  onRemoveWater,
}: WaterCardProps) {
  const glasses = Math.floor(totalMl / WATER_GLASS_ML);
  const progress = Math.min(1, totalMl / DEFAULT_DAILY_WATER_GOAL_ML);
  const displayAmount =
    units === 'imperial' ? `${mlToFlOz(totalMl).toFixed(1)} fl oz` : `${totalMl} ml`;
  const displayGoal =
    units === 'imperial'
      ? `${mlToFlOz(DEFAULT_DAILY_WATER_GOAL_ML).toFixed(0)} fl oz`
      : `${DEFAULT_DAILY_WATER_GOAL_ML} ml`;
  const glassLabel = units === 'imperial' ? '8.5 fl oz' : '250 ml';
  const lastLog = waterLogs[waterLogs.length - 1];

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.headerRow}>
        <View>
          <ThemedText type="subtitle">Water</ThemedText>
          <Text style={styles.amountText} accessibilityLabel="Water total">
            {displayAmount} / {displayGoal} ({glasses} {glasses === 1 ? 'glass' : 'glasses'})
          </Text>
        </View>
      </View>

      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.round(progress * 100)}%` }]} />
      </View>

      <View style={styles.actionsRow}>
        <Pressable
          onPress={() => onAddWater(WATER_GLASS_ML)}
          style={styles.addGlassButton}
          accessibilityRole="button"
          accessibilityLabel="Add one glass of water"
        >
          <Text style={styles.addGlassText}>+1 Glass ({glassLabel})</Text>
        </Pressable>

        <Pressable
          onPress={() => onAddWater(WATER_GLASS_ML * 2)}
          style={styles.secondaryButton}
          accessibilityRole="button"
        >
          <Text style={styles.secondaryText}>+2 Glasses</Text>
        </Pressable>

        {lastLog && (
          <Pressable
            onPress={() => onRemoveWater(lastLog.id)}
            style={styles.undoButton}
            accessibilityRole="button"
            accessibilityLabel="Undo last water"
          >
            <Text style={styles.undoText}>Undo</Text>
          </Pressable>
        )}
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, padding: 14, gap: 10 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  amountText: { color: '#94A3B8', fontSize: 12, marginTop: 2 },
  track: {
    height: 8,
    borderRadius: 999,
    backgroundColor: '#0F172A',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#38BDF8',
  },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  addGlassButton: {
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
    borderWidth: 1,
    borderColor: '#38BDF8',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  addGlassText: { color: '#38BDF8', fontWeight: '700', fontSize: 12 },
  secondaryButton: {
    backgroundColor: '#0F172A',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  secondaryText: { color: '#CBD5E1', fontWeight: '600', fontSize: 12 },
  undoButton: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  undoText: { color: '#94A3B8', fontWeight: '600', fontSize: 12 },
});
