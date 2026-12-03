import React from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { ThemedView } from '@/components/themed-view';

export default function IndexRedirectScreen() {
  return (
    <ThemedView style={styles.container}>
      <ActivityIndicator size="large" color="#10B981" />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
