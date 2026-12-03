import type { CoachResponse } from '@fitnesstrek/shared';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

export interface CoachCardProps {
  coach: CoachResponse | null;
  loading: boolean;
  onRefresh: () => void;
}

export function CoachCard({ coach, loading, onRefresh }: CoachCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleBlock}>
          <Text style={styles.title}>AI Wellness Coach</Text>
          <Text style={styles.badge}>
            {coach
              ? coach.source === 'llm'
                ? coach.cached
                  ? 'Daily Cache · AI'
                  : 'AI Personalized'
                : 'Offline / Safe Coach'
              : 'Ready'}
          </Text>
        </View>
        <Pressable
          onPress={onRefresh}
          disabled={loading}
          style={styles.refreshBtn}
          accessibilityRole="button"
          accessibilityLabel="Refresh AI coach tips"
        >
          <Text style={styles.refreshText}>{loading ? 'Loading...' : 'Refresh'}</Text>
        </Pressable>
      </View>

      {loading && !coach ? (
        <ActivityIndicator color="#10B981" />
      ) : coach ? (
        <View style={styles.tipList}>
          {coach.tips.map((tip, idx) => (
            <View key={`${tip.title}-${idx}`} style={styles.tipBox}>
              <Text style={styles.tipTitle}>
                {idx + 1}. {tip.title}
              </Text>
              <Text style={styles.tipAction}>{tip.action}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.disclaimerBox}>
        <Text style={styles.disclaimerText}>
          {coach?.disclaimer ??
            'For general wellness information only — not medical or clinical nutrition advice.'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 16,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#1E293B',
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  titleBlock: { flex: 1, gap: 4 },
  title: { color: '#F8FAFC', fontSize: 16, fontWeight: '700' },
  badge: { color: '#34D399', fontSize: 11, fontWeight: '700' },
  refreshBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
  },
  refreshText: { color: '#10B981', fontSize: 12, fontWeight: '700' },
  tipList: { gap: 8 },
  tipBox: {
    borderRadius: 10,
    padding: 10,
    backgroundColor: '#1E293B',
    gap: 4,
  },
  tipTitle: { color: '#F8FAFC', fontSize: 13, fontWeight: '700' },
  tipAction: { color: '#CBD5E1', fontSize: 12, lineHeight: 17 },
  disclaimerBox: {
    borderRadius: 8,
    padding: 8,
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.25)',
  },
  disclaimerText: { color: '#FCD34D', fontSize: 11, lineHeight: 15 },
});
