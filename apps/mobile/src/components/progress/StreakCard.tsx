import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';

export interface StreakCardProps {
  currentStreakDays: number;
  longestStreakDays: number;
  totalLoggedDays: number;
}

export function StreakCard({
  currentStreakDays,
  longestStreakDays,
  totalLoggedDays,
}: StreakCardProps) {
  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="subtitle">Consistency Streak</ThemedText>

      <View style={styles.row}>
        <View style={styles.statBox}>
          <Text style={styles.value} accessibilityLabel="Current streak days">
            {currentStreakDays}
          </Text>
          <Text style={styles.label}>Current Days</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.statBox}>
          <Text style={styles.value} accessibilityLabel="Longest streak days">
            {longestStreakDays}
          </Text>
          <Text style={styles.label}>Best Streak</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.statBox}>
          <Text style={styles.value} accessibilityLabel="Total logged days">
            {totalLoggedDays}
          </Text>
          <Text style={styles.label}>Active Days</Text>
        </View>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, padding: 16, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center' },
  statBox: { flex: 1, alignItems: 'center', gap: 2 },
  value: { color: '#10B981', fontSize: 24, fontWeight: '800' },
  label: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  divider: { width: 1, height: 32, backgroundColor: '#1E293B' },
});
