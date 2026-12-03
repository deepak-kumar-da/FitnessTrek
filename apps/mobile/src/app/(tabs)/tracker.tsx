import { calculateMacroSplit, kgToLb } from '@fitnesstrek/shared';
import { Link } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useAuth } from '@/providers/AuthProvider';

export default function TrackerTabScreen() {
  const { profile, user } = useAuth();
  const dailyGoal = profile?.daily_kcal_goal ?? 2000;
  const macros = calculateMacroSplit(dailyGoal);
  const weightDisplay = profile
    ? profile.units === 'imperial'
      ? `${kgToLb(profile.goal_weight_kg).toFixed(1)} lb`
      : `${profile.goal_weight_kg.toFixed(1)} kg`
    : '—';

  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <ThemedText type="title">Today&apos;s Budget</ThemedText>
        <ThemedText type="small" style={styles.subtle}>
          Signed in as {user?.email ?? 'authenticated user'}
        </ThemedText>

        <ThemedView type="backgroundElement" style={styles.card}>
          <ThemedText type="small" style={styles.subtle}>
            Daily Calorie Target
          </ThemedText>
          <ThemedText type="title" style={styles.kcal}>
            {dailyGoal} kcal
          </ThemedText>
          <View style={styles.macroRow}>
            <View style={styles.macroBox}>
              <ThemedText type="small" style={styles.subtle}>
                Carbs
              </ThemedText>
              <ThemedText type="smallBold">{macros.carbsG} g</ThemedText>
            </View>
            <View style={styles.macroBox}>
              <ThemedText type="small" style={styles.subtle}>
                Protein
              </ThemedText>
              <ThemedText type="smallBold">{macros.proteinG} g</ThemedText>
            </View>
            <View style={styles.macroBox}>
              <ThemedText type="small" style={styles.subtle}>
                Fat
              </ThemedText>
              <ThemedText type="smallBold">{macros.fatG} g</ThemedText>
            </View>
          </View>
          <ThemedText type="small" style={styles.subtle}>
            Goal weight: {weightDisplay} • Units: {profile?.units ?? 'metric'}
          </ThemedText>
        </ThemedView>

        <ThemedView type="backgroundElement" style={styles.card}>
          <ThemedText type="subtitle">Food, Water &amp; Weight Logging</ThemedText>
          <ThemedText type="small" style={styles.subtle}>
            Your profile and daily calorie budget are ready. Meal logging, food search, water, and
            weight cards will be enabled in Phase 3.
          </ThemedText>
          <Link href="/settings" asChild>
            <Pressable style={styles.linkButton} accessibilityRole="button">
              <Text style={styles.linkButtonText}>Edit Profile &amp; Units in Settings</Text>
            </Pressable>
          </Link>
        </ThemedView>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 20, gap: 16 },
  subtle: { opacity: 0.75 },
  card: { borderRadius: 14, padding: 18, gap: 12 },
  kcal: { color: '#10B981' },
  macroRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  macroBox: { flex: 1, gap: 2 },
  linkButton: {
    marginTop: 4,
    backgroundColor: '#10B981',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  linkButtonText: { color: '#052E16', fontWeight: '700', fontSize: 14 },
});
