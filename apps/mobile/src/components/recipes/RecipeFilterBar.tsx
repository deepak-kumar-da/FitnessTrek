import {
  RECIPE_DIET_FILTERS,
  RECIPE_ENERGY_FILTERS,
  RECIPE_MEAL_FILTERS,
  type RecipeEnergyRange,
  type RecipeFilterOptions,
  type RecipeSectionFilter,
} from '@fitnesstrek/shared';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

export interface RecipeFilterBarProps {
  searchText: string;
  onChangeSearchText: (value: string) => void;
  filters: RecipeFilterOptions;
  onChangeFilters: (next: RecipeFilterOptions) => void;
  onResetFilters: () => void;
  favoriteCount: number;
}

const SECTION_TABS: readonly { id: RecipeSectionFilter; label: string }[] = [
  { id: 'all', label: 'All Recipes' },
  { id: 'high_protein', label: 'High Protein' },
  { id: 'new_this_week', label: 'New This Week' },
  { id: 'favorites', label: 'Favorites' },
];

export function RecipeFilterBar({
  searchText,
  onChangeSearchText,
  filters,
  onChangeFilters,
  onResetFilters,
  favoriteCount,
}: RecipeFilterBarProps) {
  const activeSection = filters.section ?? 'all';
  const activeDiet = filters.dietTag ?? null;
  const activeMeal = filters.mealType ?? null;
  const activeEnergy: RecipeEnergyRange = filters.energyRange ?? 'all';

  const hasAnyFilter =
    searchText.trim().length > 0 ||
    activeSection !== 'all' ||
    activeDiet !== null ||
    activeMeal !== null ||
    activeEnergy !== 'all';

  return (
    <View style={styles.container}>
      <View style={styles.searchRow}>
        <TextInput
          value={searchText}
          onChangeText={onChangeSearchText}
          placeholder="Search recipes (e.g. paneer, oats, pasta)..."
          placeholderTextColor="#64748B"
          style={styles.searchInput}
          accessibilityLabel="Search recipes"
        />
        {hasAnyFilter && (
          <Pressable
            onPress={onResetFilters}
            style={styles.resetButton}
            accessibilityRole="button"
            accessibilityLabel="Reset recipe filters"
          >
            <Text style={styles.resetText}>Reset</Text>
          </Pressable>
        )}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        {SECTION_TABS.map((tab) => {
          const active = activeSection === tab.id;
          const label =
            tab.id === 'favorites' && favoriteCount > 0
              ? `${tab.label} (${favoriteCount})`
              : tab.label;
          return (
            <Pressable
              key={tab.id}
              onPress={() => onChangeFilters({ ...filters, section: tab.id })}
              style={[styles.sectionPill, active && styles.sectionPillActive]}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.sectionText, active && styles.sectionTextActive]}>{label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        {RECIPE_ENERGY_FILTERS.map((range) => {
          const active = activeEnergy === range.id;
          return (
            <Pressable
              key={range.id}
              onPress={() => onChangeFilters({ ...filters, energyRange: range.id })}
              style={[styles.filterChip, active && styles.filterChipActive]}
              accessibilityRole="button"
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>
                {range.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        {RECIPE_DIET_FILTERS.map((diet) => {
          const active = activeDiet === diet;
          return (
            <Pressable
              key={diet}
              onPress={() =>
                onChangeFilters({
                  ...filters,
                  dietTag: active ? null : diet,
                })
              }
              style={[styles.filterChip, active && styles.filterChipActive]}
              accessibilityRole="button"
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>{diet}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        {RECIPE_MEAL_FILTERS.map((meal) => {
          const active = activeMeal === meal;
          return (
            <Pressable
              key={meal}
              onPress={() =>
                onChangeFilters({
                  ...filters,
                  mealType: active ? null : meal,
                })
              }
              style={[styles.filterChip, active && styles.filterChipActive]}
              accessibilityRole="button"
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>{meal}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 12,
    backgroundColor: '#0F172A',
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: '#F8FAFC',
    fontSize: 14,
  },
  resetButton: {
    borderRadius: 10,
    backgroundColor: '#1E293B',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  resetText: { color: '#38BDF8', fontSize: 12, fontWeight: '700' },
  chipRow: { gap: 8, paddingVertical: 2 },
  sectionPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
  },
  sectionPillActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    borderColor: '#10B981',
  },
  sectionText: { color: '#94A3B8', fontSize: 12, fontWeight: '700' },
  sectionTextActive: { color: '#10B981' },
  filterChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  filterChipActive: {
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
    borderColor: '#38BDF8',
  },
  filterText: { color: '#94A3B8', fontSize: 11, fontWeight: '600', textTransform: 'capitalize' },
  filterTextActive: { color: '#38BDF8' },
});
