import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Task } from '../types';
import { useTheme } from '../context/ThemeContext';
import { useFocus, FOCUS_PRESETS, FocusTimerMode } from '../context/FocusContext';
import { PriorityBadge } from './PriorityBadge';

interface FocusTimerModalProps {
  visible: boolean;
  task?: Task | null;
  onClose: () => void;
  onCompleteTask?: (taskId: string) => void;
}

export const FocusTimerModal: React.FC<FocusTimerModalProps> = ({
  visible,
  task,
  onClose,
  onCompleteTask,
}) => {
  const { colors, typography, radii, cardStyle } = useTheme();
  const {
    linkedTask,
    mode,
    totalSeconds,
    secondsLeft,
    isActive,
    hasFinished,
    togglePlayPause,
    resetTimer,
    selectMode,
    finishAndClear,
  } = useFocus();

  const activeTask = task !== undefined ? task : linkedTask;

  const handleCompleteTask = () => {
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      // Ignored
    }
    if (activeTask && onCompleteTask) {
      onCompleteTask(activeTask.id);
    }
    finishAndClear();
    onClose();
  };

  // Time format: mm:ss
  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;
  const timeDisplay = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  const progressPercent = totalSeconds > 0 ? ((totalSeconds - secondsLeft) / totalSeconds) * 100 : 0;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View
          style={[
            styles.container,
            cardStyle,
            {
              backgroundColor: colors.background,
              borderRadius: radii.xl,
              borderColor: colors.border,
            },
          ]}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: radii.pill,
                  backgroundColor: colors.primary + '20',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="timer" size={18} color={colors.primary} />
              </View>
              <Text style={[typography.titleSmall, { color: colors.text, fontWeight: '800' }]}>
                Pomodoro Focus Mode
              </Text>
            </View>

            <TouchableOpacity
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Minimize focus timer modal"
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={[styles.closeBtn, { backgroundColor: colors.surfaceSecondary, borderRadius: radii.pill }]}
            >
              <Ionicons name={isActive ? 'chevron-down' : 'close'} size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Connected Task Card */}
          {activeTask ? (
            <View
              style={[
                styles.taskPreviewCard,
                {
                  backgroundColor: colors.surfaceSecondary,
                  borderRadius: radii.md,
                  borderLeftWidth: 4,
                  borderLeftColor: colors.primary,
                },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                <PriorityBadge priority={activeTask.priority} compact />
                <Text
                  numberOfLines={1}
                  style={[typography.bodyMedium, { color: colors.text, fontWeight: '700', flex: 1 }]}
                >
                  {activeTask.title}
                </Text>
              </View>
              {activeTask.notes ? (
                <Text numberOfLines={1} style={[typography.micro, { color: colors.textSecondary }]}>
                  {activeTask.notes}
                </Text>
              ) : null}
            </View>
          ) : (
            <View
              style={[
                styles.taskPreviewCard,
                {
                  backgroundColor: colors.surfaceSecondary,
                  borderRadius: radii.md,
                },
              ]}
            >
              <Text style={[typography.bodySmall, { color: colors.textSecondary, fontStyle: 'italic' }]}>
                Free Focus Sprint (No linked task)
              </Text>
            </View>
          )}

          {/* Mode Selector Tabs */}
          <View style={[styles.modeTabsRow, { backgroundColor: colors.surfaceSecondary, borderRadius: radii.pill }]}>
            {(['focus', 'shortBreak', 'longBreak'] as FocusTimerMode[]).map((m) => {
              const isSelected = mode === m;
              return (
                <TouchableOpacity
                  key={m}
                  onPress={() => selectMode(m)}
                  accessibilityRole="button"
                  accessibilityLabel={`Switch to ${FOCUS_PRESETS[m].label}`}
                  style={[
                    styles.modeTab,
                    {
                      backgroundColor: isSelected ? colors.primary : 'transparent',
                      borderRadius: radii.pill,
                    },
                  ]}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={FOCUS_PRESETS[m].icon as any}
                    size={14}
                    color={isSelected ? '#FFFFFF' : colors.textSecondary}
                    style={{ marginRight: 4 }}
                  />
                  <Text
                    style={[
                      typography.micro,
                      {
                        color: isSelected ? '#FFFFFF' : colors.text,
                        fontWeight: isSelected ? '700' : '500',
                      },
                    ]}
                  >
                    {FOCUS_PRESETS[m].minutes}m
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Circular / Ring Progress & Digital Timer Display */}
          <View style={styles.timerDisplayContainer}>
            <View
              style={[
                styles.timerOuterRing,
                {
                  borderColor: hasFinished ? colors.success : isActive ? colors.primary : colors.border,
                  backgroundColor: colors.surface,
                  borderRadius: 100,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 42,
                  lineHeight: 48,
                  fontWeight: '900',
                  fontVariant: ['tabular-nums'],
                  letterSpacing: -1,
                  color: hasFinished ? colors.success : colors.text,
                }}
              >
                {timeDisplay}
              </Text>
              <Text
                style={[
                  typography.micro,
                  {
                    color: hasFinished ? colors.success : isActive ? colors.primary : colors.textMuted,
                    fontWeight: '700',
                    textTransform: 'uppercase',
                    letterSpacing: 0.8,
                    marginTop: 4,
                  },
                ]}
              >
                {hasFinished ? 'Session Finished!' : isActive ? 'Deep Focus Active' : 'Ready'}
              </Text>
            </View>

            {/* Linear Progress Indicator */}
            <View
              style={[
                styles.progressBarTrack,
                { backgroundColor: colors.surfaceSecondary, borderRadius: radii.pill },
              ]}
            >
              <View
                style={[
                  styles.progressBarFill,
                  {
                    width: `${progressPercent}%`,
                    backgroundColor: hasFinished ? colors.success : colors.primary,
                    borderRadius: radii.pill,
                  },
                ]}
              />
            </View>
          </View>

          {/* Action Controls: Start/Pause & Reset */}
          <View style={styles.controlsRow}>
            <TouchableOpacity
              onPress={resetTimer}
              accessibilityRole="button"
              accessibilityLabel="Reset focus timer"
              activeOpacity={0.7}
              style={[
                styles.secondaryControlBtn,
                {
                  backgroundColor: colors.surfaceSecondary,
                  borderRadius: radii.pill,
                  borderColor: colors.border,
                },
              ]}
            >
              <Ionicons name="refresh" size={20} color={colors.textSecondary} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={togglePlayPause}
              accessibilityRole="button"
              accessibilityLabel={isActive ? 'Pause timer' : 'Start focus timer'}
              activeOpacity={0.85}
              style={[
                styles.primaryControlBtn,
                {
                  backgroundColor: hasFinished ? colors.success : isActive ? colors.surfaceSecondary : colors.primary,
                  borderRadius: radii.pill,
                  borderWidth: isActive ? 1 : 0,
                  borderColor: colors.border,
                },
              ]}
            >
              <Ionicons
                name={hasFinished ? 'refresh' : isActive ? 'pause' : 'play'}
                size={22}
                color={isActive ? colors.text : '#FFFFFF'}
              />
              <Text
                style={[
                  typography.bodyMedium,
                  {
                    color: isActive ? colors.text : '#FFFFFF',
                    fontWeight: '800',
                    marginLeft: 6,
                  },
                ]}
              >
                {hasFinished ? 'Restart' : isActive ? 'Pause' : 'Start Focus'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Background note when running */}
          {isActive && (
            <Text style={[typography.micro, { color: colors.textMuted, textAlign: 'center', marginBottom: 4 }]}>
              Continues running if minimized or screen locked
            </Text>
          )}

          {/* Complete Linked Task Button */}
          {activeTask && (
            <TouchableOpacity
              onPress={handleCompleteTask}
              accessibilityRole="button"
              accessibilityLabel="Complete linked task and end session"
              activeOpacity={0.8}
              style={[
                styles.completeTaskBtn,
                {
                  backgroundColor: colors.success + '15',
                  borderColor: colors.success,
                  borderRadius: radii.md,
                },
              ]}
            >
              <Ionicons name="checkmark-circle" size={18} color={colors.success} />
              <Text style={[typography.bodySmall, { color: colors.success, fontWeight: '700' }]}>
                Complete Task & End Session
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  container: {
    width: '100%',
    maxWidth: 380,
    padding: 20,
    borderWidth: 1,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.25,
        shadowRadius: 16,
      },
      android: {
        elevation: 10,
      },
    }),
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  closeBtn: {
    padding: 6,
  },
  taskPreviewCard: {
    padding: 12,
    marginBottom: 16,
  },
  modeTabsRow: {
    flexDirection: 'row',
    padding: 4,
    marginBottom: 20,
    justifyContent: 'space-between',
  },
  modeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  timerDisplayContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 10,
  },
  timerOuterRing: {
    width: 190,
    height: 190,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  progressBarTrack: {
    height: 6,
    width: '85%',
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginTop: 18,
    marginBottom: 10,
  },
  secondaryControlBtn: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  primaryControlBtn: {
    flex: 1,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  completeTaskBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    marginTop: 8,
    borderWidth: 1,
  },
});
