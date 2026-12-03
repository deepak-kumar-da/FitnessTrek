import type { DailyTrackerSummary } from '@fitnesstrek/shared';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';

export interface CalorieBudgetCardProps {
  summary: DailyTrackerSummary;
}

const RING_SIZE = 128;
const STROKE_WIDTH = 12;
const RADIUS = (RING_SIZE - STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function MacroBar({
  label,
  consumed,
  target,
  color,
}: {
  label: string;
  consumed: number;
  target: number;
  color: string;
}) {
  const ratio = target > 0 ? Math.min(1, Math.max(0, consumed / target)) : 0;
  return (
    <View style={styles.macroItem}>
      <View style={styles.macroLabelRow}>
        <Text style={styles.macroLabel}>{label}</Text>
        <Text style={styles.macroValues}>
          {consumed} / {target} g
        </Text>
      </View>
      <View style={styles.progressTrack}>
        <View
          style={[
            styles.progressFill,
            { width: `${Math.round(ratio * 100)}%`, backgroundColor: color },
          ]}
        />
      </View>
    </View>
  );
}

export function CalorieBudgetCard({ summary }: CalorieBudgetCardProps) {
  const effectiveBudget = Math.max(1, summary.goalKcal + summary.burnedKcal);
  const progress = Math.min(1, Math.max(0, summary.eatenKcal / effectiveBudget));
  const strokeDashoffset = CIRCUMFERENCE * (1 - progress);
  const isOver = summary.remainingKcal < 0;

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.ringWrapper}>
          <Svg width={RING_SIZE} height={RING_SIZE}>
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RADIUS}
              stroke="#1E293B"
              strokeWidth={STROKE_WIDTH}
              fill="none"
            />
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RADIUS}
              stroke={isOver ? '#EF4444' : '#10B981'}
              strokeWidth={STROKE_WIDTH}
              strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              fill="none"
              transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
            />
          </Svg>
          <View style={styles.ringCenter}>
            <Text
              style={[styles.remainingNumber, isOver && styles.overNumber]}
              accessibilityLabel="Remaining calories"
            >
              {Math.abs(summary.remainingKcal)}
            </Text>
            <Text style={styles.remainingLabel}>{isOver ? 'Over kcal' : 'Remaining'}</Text>
          </View>
        </View>

        <View style={styles.statsColumn}>
          <View style={styles.statRow}>
            <ThemedText type="small" style={styles.statLabel}>
              Goal
            </ThemedText>
            <ThemedText type="smallBold">{summary.goalKcal} kcal</ThemedText>
          </View>
          <View style={styles.statRow}>
            <ThemedText type="small" style={styles.statLabel}>
              Eaten
            </ThemedText>
            <ThemedText type="smallBold" accessibilityLabel="Calories eaten">
              {summary.eatenKcal} kcal
            </ThemedText>
          </View>
          <View style={styles.statRow}>
            <ThemedText type="small" style={styles.statLabel}>
              Burned
            </ThemedText>
            <ThemedText type="smallBold">{summary.burnedKcal} kcal</ThemedText>
          </View>
        </View>
      </View>

      <View style={styles.macrosColumn}>
        <MacroBar
          label="Carbs"
          consumed={summary.carbsG}
          target={summary.macroTargets.carbsG}
          color="#38BDF8"
        />
        <MacroBar
          label="Protein"
          consumed={summary.proteinG}
          target={summary.macroTargets.proteinG}
          color="#10B981"
        />
        <MacroBar
          label="Fat"
          consumed={summary.fatG}
          target={summary.macroTargets.fatG}
          color="#F59E0B"
        />
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 16,
    gap: 16,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  ringWrapper: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCenter: {
    position: 'absolute',
    alignItems: 'center',
  },
  remainingNumber: {
    color: '#F8FAFC',
    fontSize: 24,
    fontWeight: '800',
  },
  overNumber: {
    color: '#FCA5A5',
  },
  remainingLabel: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '600',
  },
  statsColumn: {
    flex: 1,
    gap: 10,
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statLabel: {
    opacity: 0.75,
  },
  macrosColumn: {
    gap: 10,
  },
  macroItem: {
    gap: 4,
  },
  macroLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  macroLabel: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '600',
  },
  macroValues: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '600',
  },
  progressTrack: {
    height: 7,
    borderRadius: 999,
    backgroundColor: '#0F172A',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
});
