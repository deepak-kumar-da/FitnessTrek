import { Link, Tabs, useRouter, type Href } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SyncStatusPill } from '@/components/SyncStatusPill';

type TabBarRenderer = NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>;
type CustomTabBarProps = Parameters<TabBarRenderer>[0];

function CustomTabsBar({ state, descriptors }: CustomTabBarProps) {
  const router = useRouter();

  const renderTabButton = (route: CustomTabBarProps['state']['routes'][number], index: number) => {
    const { options } = descriptors[route.key] ?? {};
    const label =
      typeof options?.tabBarLabel === 'string'
        ? options.tabBarLabel
        : typeof options?.title === 'string'
          ? options.title
          : route.name;
    const isFocused = state.index === index;

    return (
      <Pressable
        key={route.key}
        onPress={() => {
          if (!isFocused) {
            router.navigate(`/(tabs)/${route.name}` as Href);
          }
        }}
        style={styles.tabItem}
        accessibilityRole="button"
        accessibilityState={isFocused ? { selected: true } : {}}
        accessibilityLabel={`${label} tab`}
      >
        <Text style={[styles.tabLabel, isFocused && styles.tabLabelActive]}>{label}</Text>
      </Pressable>
    );
  };

  const leftRoutes = state.routes.slice(0, 2);
  const rightRoutes = state.routes.slice(2);

  return (
    <SafeAreaView edges={['bottom']} style={styles.tabBarSafe}>
      <View style={styles.tabBar}>
        {leftRoutes.map((route, i) => renderTabButton(route, i))}

        <Pressable
          onPress={() => router.push('/scan' as Href)}
          style={styles.cameraFab}
          accessibilityRole="button"
          accessibilityLabel="Open camera scanner"
        >
          <Text style={styles.cameraFabIcon}>Cam</Text>
        </Pressable>

        {rightRoutes.map((route, i) => renderTabButton(route, i + 2))}
      </View>
    </SafeAreaView>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <CustomTabsBar {...props} />}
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
  tabBarSafe: {
    backgroundColor: '#0F172A',
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
  },
  tabBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    height: 60,
    paddingHorizontal: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  tabLabel: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '600',
  },
  tabLabelActive: {
    color: '#10B981',
    fontWeight: '700',
  },
  cameraFab: {
    width: 58,
    height: 58,
    borderRadius: 29,
    marginTop: -22,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#0F172A',
  },
  cameraFabIcon: {
    color: '#052E16',
    fontSize: 13,
    fontWeight: '800',
  },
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
