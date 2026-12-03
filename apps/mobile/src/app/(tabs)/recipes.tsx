import React from 'react';
import { StyleSheet } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';

export default function RecipesTabScreen() {
  return (
    <ThemedView style={styles.container}>
      <ThemedText type="title">Recipes</ThemedText>
      <ThemedText type="small" style={styles.subtitle}>
        Recipe search, macro filters, servings scaling, and favorites arrive in Phase 5.
      </ThemedText>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, justifyContent: 'center', gap: 8 },
  subtitle: { opacity: 0.75 },
});
