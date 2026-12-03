import React from 'react';
import { StyleSheet } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';

export default function ProgressTabScreen() {
  return (
    <ThemedView style={styles.container}>
      <ThemedText type="title">Progress</ThemedText>
      <ThemedText type="small" style={styles.subtitle}>
        Weight, calorie, workout, water charts, BMI card, and streaks arrive in Phase 6.
      </ThemedText>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, justifyContent: 'center', gap: 8 },
  subtitle: { opacity: 0.75 },
});
