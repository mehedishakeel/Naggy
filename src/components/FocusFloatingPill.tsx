import React from 'react';
import { TouchableOpacity, View, Text, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useFocus, FOCUS_PRESETS } from '../context/FocusContext';

export const FocusFloatingPill: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { colors, typography, radii } = useTheme();
  const { isActive, hasFinished, isModalOpen, secondsLeft, mode, linkedTask, openFocusModal } = useFocus();

  if (isModalOpen || (!isActive && !hasFinished)) {
    return null;
  }

  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;
  const timeDisplay = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;

  return (
    <TouchableOpacity
      onPress={() => openFocusModal()}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel="Reopen active Pomodoro Focus Timer"
      style={[
        styles.pill,
        {
          top: insets.top + 8,
          backgroundColor: hasFinished ? colors.success : colors.primary,
          borderRadius: radii.pill,
          shadowColor: hasFinished ? colors.success : colors.primary,
        },
      ]}
    >
      <View style={styles.pulseDot} />
      <Ionicons name="timer" size={14} color="#FFFFFF" />
      <Text style={[typography.micro, { color: '#FFFFFF', fontWeight: '800', fontVariant: ['tabular-nums'] }]}>
        {hasFinished ? 'DONE!' : timeDisplay}
      </Text>
      <Text
        numberOfLines={1}
        style={[typography.micro, { color: 'rgba(255,255,255,0.9)', maxWidth: 140, fontWeight: '600' }]}
      >
        • {linkedTask?.title || FOCUS_PRESETS[mode].label}
      </Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  pill: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    zIndex: 9998,
    elevation: 8,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
  },
  pulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
  },
});
