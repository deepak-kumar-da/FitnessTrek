import { Image } from 'expo-image';
import React, { useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { resolveRecipeImageUrl } from '@/lib/recipeService';

export interface RecipeImageProps {
  storagePath: string | null | undefined;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}

export function RecipeImage({
  storagePath,
  accessibilityLabel,
  style,
  compact = false,
}: RecipeImageProps) {
  const imageUrl = resolveRecipeImageUrl(storagePath);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const showPlaceholder = !imageUrl || failedUrl === imageUrl;

  if (showPlaceholder) {
    return (
      <View
        style={[styles.placeholder, compact && styles.placeholderCompact, style]}
        accessibilityLabel={
          accessibilityLabel ? `${accessibilityLabel} placeholder` : 'No recipe photo'
        }
      >
        <Text style={[styles.placeholderBadge, compact && styles.placeholderBadgeCompact]}>
          {compact ? 'FT' : 'No Photo'}
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.frame, style]}>
      <Image
        source={{ uri: imageUrl }}
        recyclingKey={imageUrl}
        cachePolicy="disk"
        contentFit="cover"
        transition={180}
        onError={() => setFailedUrl(imageUrl)}
        style={styles.image}
        accessibilityLabel={accessibilityLabel ?? 'Recipe photo'}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    overflow: 'hidden',
    backgroundColor: '#1E293B',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  placeholder: {
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderCompact: {
    borderRadius: 12,
  },
  placeholderBadge: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  placeholderBadgeCompact: {
    fontSize: 11,
  },
});
