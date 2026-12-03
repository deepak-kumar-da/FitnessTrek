import { APP_NAME, logger } from '@fitnesstrek/shared';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';

function CrashTrigger({ shouldCrash }: { shouldCrash: boolean }) {
  if (shouldCrash) {
    throw new Error('FitnessTrek deliberate mobile render crash');
  }
  return null;
}

export default function HomeScreen() {
  const [shouldCrash, setShouldCrash] = useState(false);

  const handleTestCrash = (): void => {
    logger.warn('User triggered deliberate mobile test crash', { screen: 'home' });
    setShouldCrash(true);
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <CrashTrigger shouldCrash={shouldCrash} />

        <ThemedView style={styles.heroSection}>
          <ThemedText type="title" style={styles.title}>
            {APP_NAME}
          </ThemedText>
          <ThemedText type="small" style={styles.subtitle}>
            Phase 0 Foundations — Calorie, Nutrition &amp; Workout Tracker
          </ThemedText>
        </ThemedView>

        <ThemedView type="backgroundElement" style={styles.card}>
          <ThemedText type="subtitle">Diagnostics</ThemedText>
          <ThemedText type="small">
            Sentry DSN:{' '}
            {process.env.EXPO_PUBLIC_SENTRY_DSN ? 'Configured' : 'Not set (console dev mode)'}
          </ThemedText>
          <Pressable
            onPress={handleTestCrash}
            style={({ pressed }) => [styles.crashButton, pressed && styles.crashButtonPressed]}
            accessibilityRole="button"
            accessibilityLabel="Trigger deliberate test crash"
          >
            <ThemedText style={styles.crashButtonText}>Trigger Test Crash (Sentry)</ThemedText>
          </Pressable>
        </ThemedView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    flexDirection: 'row',
  },
  safeArea: {
    flex: 1,
    paddingHorizontal: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.four,
    paddingBottom: BottomTabInset + Spacing.three,
    maxWidth: MaxContentWidth,
  },
  heroSection: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  title: {
    textAlign: 'center',
  },
  subtitle: {
    textAlign: 'center',
    opacity: 0.75,
  },
  card: {
    alignSelf: 'stretch',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.four,
    borderRadius: Spacing.four,
    gap: Spacing.three,
  },
  crashButton: {
    backgroundColor: '#EF4444',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: 'center',
  },
  crashButtonPressed: {
    opacity: 0.85,
  },
  crashButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
