import React from 'react';
import { StyleSheet } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';

export default function WorkoutTabScreen() {
  return (
    <ThemedView style={styles.container}>
      <ThemedText type="title">Workout</ThemedText>
      <ThemedText type="small" style={styles.subtitle}>
        MET-based workout catalog, custom workouts, and daily burned calories arrive in Phase 4.
      </ThemedText>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, justifyContent: 'center', gap: 8 },
  subtitle: { opacity: 0.75 },
});
