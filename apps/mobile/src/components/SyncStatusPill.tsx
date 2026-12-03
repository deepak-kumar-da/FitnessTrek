import { QueryClientContext } from '@tanstack/react-query';
import React, { useContext, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { subscribeNetworkStatus } from '@/lib/networkStatus';
import {
  flushOfflineQueue,
  getSyncStatusSnapshot,
  subscribeSyncStatus,
  type SyncStatusSnapshot,
} from '@/lib/offlineQueue';

const STATUS_META = {
  synced: {
    color: '#10B981',
    bg: 'rgba(16, 185, 129, 0.14)',
    label: 'Synced',
  },
  syncing: {
    color: '#38BDF8',
    bg: 'rgba(56, 189, 248, 0.14)',
    label: 'Syncing',
  },
  offline: {
    color: '#F59E0B',
    bg: 'rgba(245, 158, 11, 0.14)',
    label: 'Offline',
  },
  error: {
    color: '#EF4444',
    bg: 'rgba(239, 68, 68, 0.16)',
    label: 'Sync Error',
  },
} as const;

export function SyncStatusPill() {
  const queryClient = useContext(QueryClientContext);
  const [snapshot, setSnapshot] = useState<SyncStatusSnapshot>(getSyncStatusSnapshot);

  useEffect(() => {
    const unsubSync = subscribeSyncStatus(setSnapshot);
    const unsubNet = subscribeNetworkStatus(() => {
      setSnapshot(getSyncStatusSnapshot());
    });
    return () => {
      unsubSync();
      unsubNet();
    };
  }, []);

  const meta = STATUS_META[snapshot.state];
  const label = snapshot.pendingCount > 0 ? `${meta.label} (${snapshot.pendingCount})` : meta.label;

  const handlePress = (): void => {
    void flushOfflineQueue({
      onSynced: () => {
        void queryClient?.invalidateQueries();
      },
    });
  };

  return (
    <Pressable
      onPress={handlePress}
      style={[styles.pill, { backgroundColor: meta.bg, borderColor: meta.color }]}
      accessibilityRole="button"
      accessibilityLabel={`Sync status: ${label}`}
    >
      <View style={[styles.dot, { backgroundColor: meta.color }]} />
      <Text style={[styles.text, { color: meta.color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
    marginRight: 8,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  text: {
    fontSize: 11,
    fontWeight: '700',
  },
});
