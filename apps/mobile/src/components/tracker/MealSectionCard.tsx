import { MEAL_CALORIE_SHARES, MEAL_LABELS, type FoodLog, type MealType } from '@fitnesstrek/shared';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';

export interface MealSectionCardProps {
  mealType: MealType;
  logs: readonly FoodLog[];
  eatenKcal: number;
  suggestedKcal: number;
  onAddFood: (mealType: MealType) => void;
  onEditLog: (log: FoodLog) => void;
  onDeleteLog: (id: string) => void;
}

export function MealSectionCard({
  mealType,
  logs,
  eatenKcal,
  suggestedKcal,
  onAddFood,
  onEditLog,
  onDeleteLog,
}: MealSectionCardProps) {
  const sharePct = Math.round(MEAL_CALORIE_SHARES[mealType] * 100);
  const label = MEAL_LABELS[mealType];

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.headerRow}>
        <View>
          <ThemedText type="subtitle">{label}</ThemedText>
          <Text style={styles.budgetText}>
            {eatenKcal} / {suggestedKcal} kcal ({sharePct}% target)
          </Text>
        </View>
        <Pressable
          onPress={() => onAddFood(mealType)}
          style={styles.addButton}
          accessibilityRole="button"
          accessibilityLabel={`Add food to ${label}`}
        >
          <Text style={styles.addButtonText}>+ Add</Text>
        </Pressable>
      </View>

      {logs.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>No foods logged for {label.toLowerCase()} yet.</Text>
        </View>
      ) : (
        <View style={styles.list}>
          {logs.map((log) => (
            <Swipeable
              key={log.id}
              renderRightActions={() => (
                <Pressable
                  onPress={() => onDeleteLog(log.id)}
                  style={styles.swipeDeleteButton}
                  accessibilityRole="button"
                  accessibilityLabel={`Swipe delete ${log.name}`}
                >
                  <Text style={styles.swipeDeleteText}>Delete</Text>
                </Pressable>
              )}
            >
              <View style={styles.logRow}>
                <Pressable
                  onPress={() => onEditLog(log)}
                  style={styles.logMain}
                  accessibilityRole="button"
                  accessibilityLabel={`Edit ${log.name}`}
                >
                  <Text style={styles.logName} numberOfLines={1}>
                    {log.name}
                  </Text>
                  <Text style={styles.logMeta}>
                    {log.quantity} × {log.serving} • P {log.protein}g • C {log.carbs}g • F {log.fat}
                    g
                  </Text>
                </Pressable>

                <View style={styles.logRight}>
                  <Text style={styles.logKcal}>{Math.round(log.kcal)} kcal</Text>
                  <Pressable
                    onPress={() => onDeleteLog(log.id)}
                    style={styles.inlineDeleteButton}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${log.name}`}
                  >
                    <Text style={styles.inlineDeleteText}>Remove</Text>
                  </Pressable>
                </View>
              </View>
            </Swipeable>
          ))}
        </View>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  budgetText: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 2,
  },
  addButton: {
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    borderWidth: 1,
    borderColor: '#10B981',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  addButtonText: {
    color: '#10B981',
    fontSize: 13,
    fontWeight: '700',
  },
  emptyBox: {
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 10,
    backgroundColor: '#0F172A',
  },
  emptyText: {
    color: '#64748B',
    fontSize: 12,
  },
  list: {
    gap: 8,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0F172A',
    borderRadius: 10,
    padding: 12,
    gap: 10,
  },
  logMain: {
    flex: 1,
    gap: 2,
  },
  logName: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '600',
  },
  logMeta: {
    color: '#94A3B8',
    fontSize: 11,
  },
  logRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  logKcal: {
    color: '#10B981',
    fontSize: 13,
    fontWeight: '700',
  },
  inlineDeleteButton: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  inlineDeleteText: {
    color: '#FCA5A5',
    fontSize: 11,
    fontWeight: '600',
  },
  swipeDeleteButton: {
    backgroundColor: '#EF4444',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
    borderRadius: 10,
    marginLeft: 8,
  },
  swipeDeleteText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
});
