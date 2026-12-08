import React, { useState, useMemo } from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import {
  format,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  addMonths,
  subMonths,
  getDay,
} from 'date-fns';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { formatISODate, parseISODate } from '../utils/date';

interface CalendarDateModalProps {
  visible: boolean;
  selectedDate: string | null;
  startOfWeek?: 0 | 1;
  onSelectDate: (dateStr: string) => void;
  onClose: () => void;
}

export const CalendarDateModal: React.FC<CalendarDateModalProps> = ({
  visible,
  selectedDate,
  startOfWeek = 1,
  onSelectDate,
  onClose,
}) => {
  const { colors, typography, radii, spacing, cardStyle } = useTheme();
  const [cursorMonth, setCursorMonth] = useState<Date>(() =>
    selectedDate ? parseISODate(selectedDate) : new Date()
  );

  const dayHeaders =
    startOfWeek === 0
      ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const gridDays = useMemo(() => {
    const start = startOfMonth(cursorMonth);
    const end = endOfMonth(cursorMonth);
    const allDays = eachDayOfInterval({ start, end });
    const firstWeekday = getDay(start);
    const leadingBlanks = (firstWeekday - startOfWeek + 7) % 7;

    const cells: (Date | null)[] = Array.from({ length: leadingBlanks }).map(() => null);
    for (const d of allDays) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [cursorMonth, startOfWeek]);

  const todayStr = formatISODate(new Date());

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity activeOpacity={1} onPress={onClose} style={styles.overlay}>
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => {}}
          style={[
            styles.card,
            cardStyle,
            { backgroundColor: colors.surface, borderRadius: radii.xl, padding: spacing.lg },
          ]}
        >
          {/* Header Month Switcher */}
          <View style={styles.headerRow}>
            <TouchableOpacity
              onPress={() => setCursorMonth((m) => subMonths(m, 1))}
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              style={[styles.navBtn, { backgroundColor: colors.surfaceSecondary, borderRadius: radii.pill }]}
            >
              <Ionicons name="chevron-back" size={18} color={colors.text} />
            </TouchableOpacity>
            <Text style={[typography.titleSmall, { color: colors.text, fontWeight: '800' }]}>
              {format(cursorMonth, 'MMMM yyyy')}
            </Text>
            <TouchableOpacity
              onPress={() => setCursorMonth((m) => addMonths(m, 1))}
              accessibilityRole="button"
              accessibilityLabel="Next month"
              style={[styles.navBtn, { backgroundColor: colors.surfaceSecondary, borderRadius: radii.pill }]}
            >
              <Ionicons name="chevron-forward" size={18} color={colors.text} />
            </TouchableOpacity>
          </View>

          {/* Weekday Headers */}
          <View style={styles.weekRow}>
            {dayHeaders.map((label) => (
              <Text
                key={label}
                style={[
                  typography.micro,
                  styles.weekHeaderCell,
                  { color: colors.textMuted, fontWeight: '700' },
                ]}
              >
                {label}
              </Text>
            ))}
          </View>

          {/* Days Grid */}
          <View style={styles.daysGrid}>
            {gridDays.map((day, idx) => {
              if (!day) {
                return <View key={`blank-${idx}`} style={styles.dayCell} />;
              }

              const iso = formatISODate(day);
              const isSelected = iso === selectedDate;
              const isTodayCell = iso === todayStr;

              return (
                <TouchableOpacity
                  key={iso}
                  onPress={() => {
                    onSelectDate(iso);
                    onClose();
                  }}
                  activeOpacity={0.75}
                  style={[
                    styles.dayCell,
                    {
                      backgroundColor: isSelected
                        ? colors.primary
                        : isTodayCell
                        ? colors.primaryLight
                        : 'transparent',
                      borderRadius: radii.pill,
                    },
                  ]}
                >
                  <Text
                    style={[
                      typography.bodySmall,
                      {
                        color: isSelected
                          ? '#FFFFFF'
                          : isTodayCell
                          ? colors.primary
                          : colors.text,
                        fontWeight: isSelected || isTodayCell ? '800' : '500',
                      },
                    ]}
                  >
                    {format(day, 'd')}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            onPress={onClose}
            style={[styles.closeBtn, { backgroundColor: colors.surfaceSecondary, borderRadius: radii.pill }]}
          >
            <Text style={[typography.bodySmall, { color: colors.textSecondary, fontWeight: '700' }]}>
              Cancel
            </Text>
          </TouchableOpacity>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderWidth: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  navBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  weekHeaderCell: {
    width: '14.28%',
    textAlign: 'center',
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.28%',
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  closeBtn: {
    marginTop: 14,
    paddingVertical: 10,
    alignItems: 'center',
  },
});
