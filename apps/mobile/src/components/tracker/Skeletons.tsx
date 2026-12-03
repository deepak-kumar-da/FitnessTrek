import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ThemedView } from '@/components/themed-view';

export function TrackerSkeleton() {
  return (
    <View style={styles.container} accessibilityLabel="Loading tracker">
      <View style={styles.stripRow}>
        {Array.from({ length: 7 }, (_, i) => (
          <View key={i} style={styles.dayPillSkeleton} />
        ))}
      </View>
      <View style={styles.bigCardSkeleton} />
      <View style={styles.mediumCardSkeleton} />
      <View style={styles.mediumCardSkeleton} />
    </View>
  );
}

export function FoodSearchSkeleton() {
  return (
    <View style={styles.listSkeleton} accessibilityLabel="Searching foods">
      {Array.from({ length: 5 }, (_, i) => (
        <View key={i} style={styles.rowSkeleton} />
      ))}
    </View>
  );
}

export function ErrorStateCard({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry: () => void;
}) {
  return (
    <ThemedView type="backgroundElement" style={styles.errorCard} accessibilityRole="alert">
      <Text style={styles.errorTitle}>{title}</Text>
      <Text style={styles.errorMessage}>{message}</Text>
      <Pressable
        onPress={onRetry}
        style={styles.retryButton}
        accessibilityRole="button"
        accessibilityLabel="Retry"
      >
        <Text style={styles.retryText}>Retry</Text>
      </Pressable>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  stripRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  dayPillSkeleton: {
    flex: 1,
    height: 58,
    borderRadius: 12,
    backgroundColor: 'rgba(148, 163, 184, 0.16)',
  },
  bigCardSkeleton: {
    height: 196,
    borderRadius: 16,
    backgroundColor: 'rgba(148, 163, 184, 0.16)',
  },
  mediumCardSkeleton: {
    height: 112,
    borderRadius: 16,
    backgroundColor: 'rgba(148, 163, 184, 0.16)',
  },
  listSkeleton: { gap: 10 },
  rowSkeleton: {
    height: 68,
    borderRadius: 12,
    backgroundColor: 'rgba(148, 163, 184, 0.16)',
  },
  errorCard: {
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#EF4444',
    gap: 8,
    alignItems: 'flex-start',
  },
  errorTitle: {
    color: '#FCA5A5',
    fontSize: 15,
    fontWeight: '700',
  },
  errorMessage: {
    color: '#CBD5E1',
    fontSize: 13,
  },
  retryButton: {
    marginTop: 4,
    backgroundColor: '#10B981',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  retryText: {
    color: '#052E16',
    fontWeight: '700',
    fontSize: 13,
  },
});
