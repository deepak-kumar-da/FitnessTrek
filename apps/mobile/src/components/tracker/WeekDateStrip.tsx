import { getWeekDates, shiftIsoDate } from '@fitnesstrek/shared';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ThemedView } from '@/components/themed-view';

export interface WeekDateStripProps {
  selectedDateIso: string;
  todayIso: string;
  onSelectDate: (nextIso: string) => void;
}

export function WeekDateStrip({ selectedDateIso, todayIso, onSelectDate }: WeekDateStripProps) {
  const days = getWeekDates(selectedDateIso, todayIso);

  return (
    <ThemedView type="backgroundElement" style={styles.container}>
      <View style={styles.headerRow}>
        <Pressable
          onPress={() => onSelectDate(shiftIsoDate(selectedDateIso, -7))}
          style={styles.arrowButton}
          accessibilityRole="button"
          accessibilityLabel="Previous week"
        >
          <Text style={styles.arrowText}>‹ Prev</Text>
        </Pressable>

        <View style={styles.centerHeader}>
          <Text style={styles.monthLabel}>{selectedDateIso}</Text>
          {selectedDateIso !== todayIso && (
            <Pressable
              onPress={() => onSelectDate(todayIso)}
              style={styles.todayPill}
              accessibilityRole="button"
            >
              <Text style={styles.todayPillText}>Today</Text>
            </Pressable>
          )}
        </View>

        <Pressable
          onPress={() => onSelectDate(shiftIsoDate(selectedDateIso, 7))}
          style={styles.arrowButton}
          accessibilityRole="button"
          accessibilityLabel="Next week"
        >
          <Text style={styles.arrowText}>Next ›</Text>
        </Pressable>
      </View>

      <View style={styles.daysRow}>
        {days.map((day) => (
          <Pressable
            key={day.iso}
            onPress={() => onSelectDate(day.iso)}
            style={[
              styles.dayPill,
              day.isSelected && styles.dayPillSelected,
              !day.isSelected && day.isToday && styles.dayPillToday,
            ]}
            accessibilityRole="button"
            accessibilityLabel={`Select ${day.iso}`}
          >
            <Text style={[styles.weekdayText, day.isSelected && styles.selectedText]}>
              {day.weekdayLabel}
            </Text>
            <Text style={[styles.dayNumText, day.isSelected && styles.selectedText]}>
              {day.dayNumber}
            </Text>
          </Pressable>
        ))}
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    padding: 12,
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  centerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  monthLabel: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '700',
  },
  todayPill: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  todayPillText: {
    color: '#10B981',
    fontSize: 11,
    fontWeight: '700',
  },
  arrowButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  arrowText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '700',
  },
  daysRow: {
    flexDirection: 'row',
    gap: 6,
  },
  dayPill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#0F172A',
    gap: 2,
  },
  dayPillSelected: {
    backgroundColor: '#10B981',
  },
  dayPillToday: {
    borderWidth: 1,
    borderColor: '#10B981',
  },
  weekdayText: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '600',
  },
  dayNumText: {
    fontSize: 14,
    color: '#F8FAFC',
    fontWeight: '700',
  },
  selectedText: {
    color: '#052E16',
  },
});
