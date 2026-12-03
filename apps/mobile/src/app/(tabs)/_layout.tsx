import { Link, Tabs } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SyncStatusPill } from '@/components/SyncStatusPill';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerRight: () => (
          <View style={styles.headerActions}>
            <SyncStatusPill />
            <Link href="/settings" asChild>
              <Pressable
                style={styles.settingsButton}
                accessibilityRole="button"
                accessibilityLabel="Settings"
              >
                <Text style={styles.settingsText}>Settings</Text>
              </Pressable>
            </Link>
          </View>
        ),
        tabBarActiveTintColor: '#10B981',
      }}
    >
      <Tabs.Screen name="tracker" options={{ title: 'Tracker' }} />
      <Tabs.Screen name="workout" options={{ title: 'Workout' }} />
      <Tabs.Screen name="recipes" options={{ title: 'Recipes' }} />
      <Tabs.Screen name="progress" options={{ title: 'Progress' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  settingsButton: {
    marginRight: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
  },
  settingsText: {
    color: '#10B981',
    fontSize: 13,
    fontWeight: '700',
  },
});
