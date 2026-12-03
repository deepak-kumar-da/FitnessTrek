import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ThemedView } from '@/components/themed-view';

export function WorkoutListSkeleton() {
  return (
    <View style={styles.list}>
      {[1, 2, 3, 4].map((item) => (
        <ThemedView key={item} type="backgroundElement" style={styles.card}>
          <View style={styles.row}>
            <View style={styles.leftCol}>
              <View style={[styles.block, styles.titleLine]} />
              <View style={[styles.block, styles.subLine]} />
            </View>
            <View style={[styles.block, styles.pill]} />
          </View>
        </ThemedView>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  card: {
    borderRadius: 14,
    padding: 14,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  leftCol: { flex: 1, gap: 8 },
  block: {
    backgroundColor: 'rgba(148, 163, 184, 0.16)',
    borderRadius: 8,
  },
  titleLine: { width: '68%', height: 15 },
  subLine: { width: '42%', height: 12 },
  pill: { width: 64, height: 28 },
});
