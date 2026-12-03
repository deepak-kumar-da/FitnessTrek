import type { Recipe } from '@fitnesstrek/shared';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ThemedView } from '@/components/themed-view';
import { RecipeImage } from './RecipeImage';

export interface RecipeCardProps {
  recipe: Recipe;
  isFavorite: boolean;
  onPress: (recipeId: string) => void;
  onToggleFavorite: (recipeId: string, isCurrentlyFavorite: boolean) => void;
}

export function RecipeCard({ recipe, isFavorite, onPress, onToggleFavorite }: RecipeCardProps) {
  return (
    <Pressable
      onPress={() => onPress(recipe.id)}
      accessibilityRole="button"
      accessibilityLabel={`Open recipe ${recipe.name}`}
    >
      <ThemedView type="backgroundElement" style={styles.card}>
        <RecipeImage
          storagePath={recipe.thumb_path}
          accessibilityLabel={recipe.name}
          style={styles.thumb}
          compact
        />

        <View style={styles.body}>
          <Text style={styles.title} numberOfLines={2}>
            {recipe.name}
          </Text>

          <Text style={styles.meta}>
            {recipe.minutes !== null ? `${recipe.minutes} min • ` : ''}
            {recipe.servings} serv • {Math.round(recipe.kcal_per_serving)} kcal
          </Text>

          <View style={styles.badgeRow}>
            <Text style={styles.macroPill}>P {Math.round(recipe.protein_per_serving)}g</Text>
            <Text style={styles.macroPill}>C {Math.round(recipe.carbs_per_serving)}g</Text>
            <Text style={styles.macroPill}>F {Math.round(recipe.fat_per_serving)}g</Text>
            {recipe.diet_tags[0] && <Text style={styles.dietTag}>{recipe.diet_tags[0]}</Text>}
          </View>
        </View>

        <Pressable
          onPress={(event) => {
            event.stopPropagation();
            onToggleFavorite(recipe.id, isFavorite);
          }}
          style={styles.favButton}
          accessibilityRole="button"
          accessibilityLabel={isFavorite ? `Unfavorite ${recipe.name}` : `Favorite ${recipe.name}`}
        >
          <Text style={[styles.favIcon, isFavorite && styles.favIconActive]}>
            {isFavorite ? '♥' : '♡'}
          </Text>
        </Pressable>
      </ThemedView>
    </Pressable>
  );
}

export function RecipeShelfCard({
  recipe,
  onPress,
}: {
  recipe: Recipe;
  onPress: (recipeId: string) => void;
}) {
  return (
    <Pressable
      onPress={() => onPress(recipe.id)}
      style={styles.shelfCardWrap}
      accessibilityRole="button"
      accessibilityLabel={`Featured recipe ${recipe.name}`}
    >
      <ThemedView type="backgroundElement" style={styles.shelfCard}>
        <RecipeImage
          storagePath={recipe.thumb_path}
          accessibilityLabel={recipe.name}
          style={styles.shelfImage}
          compact
        />
        <View style={styles.shelfBody}>
          <Text style={styles.shelfTitle} numberOfLines={2}>
            {recipe.name}
          </Text>
          <Text style={styles.shelfMeta}>
            {Math.round(recipe.kcal_per_serving)} kcal • {Math.round(recipe.protein_per_serving)}g P
          </Text>
        </View>
      </ThemedView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  thumb: {
    width: 72,
    height: 72,
    borderRadius: 12,
  },
  body: {
    flex: 1,
    gap: 5,
  },
  title: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '700',
  },
  meta: {
    color: '#94A3B8',
    fontSize: 12,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  macroPill: {
    color: '#CBD5E1',
    backgroundColor: '#0F172A',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    fontSize: 11,
    fontWeight: '600',
  },
  dietTag: {
    color: '#10B981',
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    fontSize: 11,
    fontWeight: '700',
  },
  favButton: {
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  favIcon: {
    color: '#94A3B8',
    fontSize: 20,
  },
  favIconActive: {
    color: '#F43F5E',
  },
  shelfCardWrap: {
    width: 156,
  },
  shelfCard: {
    borderRadius: 14,
    padding: 10,
    gap: 8,
  },
  shelfImage: {
    width: '100%',
    height: 92,
    borderRadius: 10,
  },
  shelfBody: { gap: 3 },
  shelfTitle: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '700',
    minHeight: 34,
  },
  shelfMeta: {
    color: '#10B981',
    fontSize: 11,
    fontWeight: '700',
  },
});
