import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';

export default function LegalAndPermissionsScreen() {
  const router = useRouter();

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.topRow}>
            <Pressable onPress={() => router.back()} accessibilityRole="button">
              <Text style={styles.backLink}>← Back</Text>
            </Pressable>
            <ThemedText type="subtitle">Privacy, Terms &amp; Permissions</ThemedText>
            <View style={styles.spacer} />
          </View>

          <ThemedView type="backgroundElement" style={styles.card}>
            <ThemedText type="subtitle">App Permission Explanations</ThemedText>
            <Text style={styles.item}>
              • Camera: Used only when scanning barcodes, dishes, or nutrition labels. Denied access
              still allows photo library selection and manual search.
            </Text>
            <Text style={styles.item}>
              • Photo Library: Lets you choose saved meal or nutrition label photos cleanly.
            </Text>
            <Text style={styles.item}>
              • Health Connect Steps (Android): Optional integration to read daily step counts;
              manual step entry works anytime if denied.
            </Text>
            <Text style={styles.item}>
              • Notifications: Local-only daily meal, water, and weight reminder schedules.
            </Text>
          </ThemedView>

          <ThemedView type="backgroundElement" style={styles.card}>
            <ThemedText type="subtitle">Privacy Policy Summary</ThemedText>
            <Text style={styles.item}>
              • All nutrition, workout, water, weight, and scan logs live in Supabase Postgres under
              per-user Row Level Security (RLS).
            </Text>
            <Text style={styles.item}>
              • Food scan training images (`scan_logs` / `scans` bucket) are uploaded ONLY when you
              enable Scan Training Consent in Settings.
            </Text>
            <Text style={styles.item}>
              • You can export all logs as CSV or permanently delete your account, files, and logs
              via Settings → Data &amp; Privacy → Delete Account and All Data.
            </Text>
          </ThemedView>

          <ThemedView type="backgroundElement" style={styles.card}>
            <ThemedText type="subtitle">Terms &amp; Non-Medical Notice</ThemedText>
            <Text style={styles.item}>
              FitnessTrek provides informational calorie, macro, workout, and wellness coaching
              estimates only — not medical advice or clinical therapy. Always confirm scanned foods
              and portions before logging.
            </Text>
          </ThemedView>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  safeArea: { flex: 1 },
  content: { padding: 20, gap: 16, maxWidth: 540, width: '100%', alignSelf: 'center' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  backLink: { color: '#10B981', fontWeight: '700', fontSize: 15 },
  spacer: { width: 48 },
  card: { borderRadius: 16, padding: 18, gap: 10 },
  item: { color: '#CBD5E1', fontSize: 13, lineHeight: 20 },
});
