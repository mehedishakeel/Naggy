import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { AppState, AppStateStatus, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Haptics from 'expo-haptics';
import { Task } from '../types';
import { useSettings } from './SettingsContext';
import { FOCUS_CHANNEL_ID } from '../services/notifications';
import { previewVoiceNag, stopAlarmSoundAndSpeech } from '../services/alarmSound';
import { addFocusSession } from '../database';

export type FocusTimerMode = 'focus' | 'shortBreak' | 'longBreak';

export const FOCUS_PRESETS: Record<FocusTimerMode, { label: string; minutes: number; icon: string }> = {
  focus: { label: 'Focus Sprint', minutes: 25, icon: 'flash' },
  shortBreak: { label: 'Short Break', minutes: 5, icon: 'cafe' },
  longBreak: { label: 'Long Break', minutes: 15, icon: 'leaf' },
};

interface FocusContextValue {
  isModalOpen: boolean;
  linkedTask: Task | null;
  mode: FocusTimerMode;
  totalSeconds: number;
  secondsLeft: number;
  isActive: boolean;
  hasFinished: boolean;
  openFocusModal: (task?: Task | null) => void;
  closeFocusModal: () => void;
  togglePlayPause: () => void;
  resetTimer: () => void;
  selectMode: (newMode: FocusTimerMode) => void;
  finishAndClear: () => void;
}

const FocusContext = createContext<FocusContextValue | undefined>(undefined);

export const FocusProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { settings } = useSettings();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [linkedTask, setLinkedTask] = useState<Task | null>(null);
  const [mode, setMode] = useState<FocusTimerMode>('focus');
  const [totalSeconds, setTotalSeconds] = useState(25 * 60);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [isActive, setIsActive] = useState(false);
  const [hasFinished, setHasFinished] = useState(false);

  const endTimeRef = useRef<number | null>(null);
  const focusNotifIdRef = useRef<string | null>(null);
  const recordedCompletionRef = useRef<boolean>(false);

  const cancelScheduledFocusAlert = useCallback(async () => {
    if (focusNotifIdRef.current) {
      try {
        await Notifications.cancelScheduledNotificationAsync(focusNotifIdRef.current);
      } catch {
        // Already delivered or canceled
      }
      focusNotifIdRef.current = null;
    }
  }, []);

  const scheduleFocusAlert = useCallback(
    async (seconds: number, currentMode: FocusTimerMode, taskTitle?: string) => {
      await cancelScheduledFocusAlert();
      if (!settings.remindersEnabled || seconds <= 0) return;

      try {
        const triggerDate = new Date(Date.now() + seconds * 1000);
        const title =
          currentMode === 'focus' ? '⏱️ Focus Sprint Complete!' : '☕ Break Finished!';
        const body =
          currentMode === 'focus'
            ? `Great sprint! Ready to check off "${taskTitle || 'your task'}"?`
            : 'Time to jump back into your next Focus Sprint.';

        const id = await Notifications.scheduleNotificationAsync({
          content: {
            title,
            body,
            data: { isFocusTimerAlert: true },
            sound: settings.soundEnabled ? 'chime.wav' : false,
            priority: Notifications.AndroidNotificationPriority.HIGH,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: triggerDate,
            ...(Platform.OS === 'android' ? { channelId: FOCUS_CHANNEL_ID } : {}),
          },
        });
        focusNotifIdRef.current = id;
      } catch {
        // Fallback silently if notifications permission denied
      }
    },
    [cancelScheduledFocusAlert, settings]
  );

  const handleTimerComplete = useCallback(() => {
    setSecondsLeft(0);
    setIsActive(false);
    setHasFinished(true);
    endTimeRef.current = null;
    cancelScheduledFocusAlert();

    if (!recordedCompletionRef.current) {
      recordedCompletionRef.current = true;
      try {
        addFocusSession({
          id: `focus-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          taskId: linkedTask?.id || null,
          taskTitle: linkedTask?.title || null,
          mode,
          durationMinutes: FOCUS_PRESETS[mode].minutes,
          completedAt: new Date().toISOString(),
        });
      } catch {
        // DB log fallback
      }
    }

    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      // Ignored
    }

    if (settings.voiceNaggingEnabled) {
      const nagMessage =
        mode === 'focus'
          ? `Focus session completed! Knock out ${linkedTask?.title || 'your task'} now.`
          : 'Break is up! Ready to conquer your next sprint?';
      previewVoiceNag(nagMessage, settings.alarmVolume, settings.naggyPersona);
    }
  }, [cancelScheduledFocusAlert, linkedTask, mode, settings]);

  // Background-resilient countdown loop using wall-clock endTimeRef
  useEffect(() => {
    if (!isActive) return;

    const tick = () => {
      if (!endTimeRef.current) return;
      const remaining = Math.round((endTimeRef.current - Date.now()) / 1000);
      if (remaining <= 0) {
        handleTimerComplete();
      } else {
        setSecondsLeft(remaining);
      }
    };

    const timer = setInterval(tick, 500);
    const appSub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        tick();
      }
    });

    return () => {
      clearInterval(timer);
      appSub.remove();
    };
  }, [isActive, handleTimerComplete]);

  const openFocusModal = useCallback(
    (task?: Task | null) => {
      if (task !== undefined) {
        // Switching to a different task when timer isn't actively running resets nicely
        if (!isActive || (linkedTask?.id !== task?.id && hasFinished)) {
          const initial = FOCUS_PRESETS[mode].minutes * 60;
          setTotalSeconds(initial);
          setSecondsLeft(initial);
          setHasFinished(false);
          recordedCompletionRef.current = false;
        }
        setLinkedTask(task);
      }
      setIsModalOpen(true);
    },
    [hasFinished, isActive, linkedTask, mode]
  );

  const closeFocusModal = useCallback(() => {
    stopAlarmSoundAndSpeech();
    setIsModalOpen(false);
  }, []);

  const togglePlayPause = useCallback(() => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {
      // Ignored
    }

    if (hasFinished) {
      const initial = FOCUS_PRESETS[mode].minutes * 60;
      setTotalSeconds(initial);
      setSecondsLeft(initial);
      setHasFinished(false);
      recordedCompletionRef.current = false;
      endTimeRef.current = Date.now() + initial * 1000;
      setIsActive(true);
      scheduleFocusAlert(initial, mode, linkedTask?.title);
      return;
    }

    if (isActive) {
      // Pause
      if (endTimeRef.current) {
        const remaining = Math.max(1, Math.round((endTimeRef.current - Date.now()) / 1000));
        setSecondsLeft(remaining);
      }
      endTimeRef.current = null;
      setIsActive(false);
      cancelScheduledFocusAlert();
    } else {
      // Resume / Start
      recordedCompletionRef.current = false;
      endTimeRef.current = Date.now() + secondsLeft * 1000;
      setIsActive(true);
      scheduleFocusAlert(secondsLeft, mode, linkedTask?.title);
    }
  }, [
    hasFinished,
    isActive,
    linkedTask,
    mode,
    cancelScheduledFocusAlert,
    scheduleFocusAlert,
    secondsLeft,
  ]);

  const resetTimer = useCallback(() => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {
      // Ignored
    }
    setIsActive(false);
    setHasFinished(false);
    recordedCompletionRef.current = false;
    stopAlarmSoundAndSpeech();
    cancelScheduledFocusAlert();
    const initial = FOCUS_PRESETS[mode].minutes * 60;
    setTotalSeconds(initial);
    setSecondsLeft(initial);
    endTimeRef.current = null;
  }, [cancelScheduledFocusAlert, mode]);

  const selectMode = useCallback(
    (newMode: FocusTimerMode) => {
      try {
        Haptics.selectionAsync();
      } catch {
        // Ignored
      }
      setMode(newMode);
      setIsActive(false);
      setHasFinished(false);
      recordedCompletionRef.current = false;
      stopAlarmSoundAndSpeech();
      cancelScheduledFocusAlert();
      const initial = FOCUS_PRESETS[newMode].minutes * 60;
      setTotalSeconds(initial);
      setSecondsLeft(initial);
      endTimeRef.current = null;
    },
    [cancelScheduledFocusAlert]
  );

  const finishAndClear = useCallback(() => {
    setIsActive(false);
    setHasFinished(false);
    recordedCompletionRef.current = false;
    endTimeRef.current = null;
    cancelScheduledFocusAlert();
    stopAlarmSoundAndSpeech();
    const initial = FOCUS_PRESETS[mode].minutes * 60;
    setTotalSeconds(initial);
    setSecondsLeft(initial);
    setIsModalOpen(false);
  }, [cancelScheduledFocusAlert, mode]);

  return (
    <FocusContext.Provider
      value={{
        isModalOpen,
        linkedTask,
        mode,
        totalSeconds,
        secondsLeft,
        isActive,
        hasFinished,
        openFocusModal,
        closeFocusModal,
        togglePlayPause,
        resetTimer,
        selectMode,
        finishAndClear,
      }}
    >
      {children}
    </FocusContext.Provider>
  );
};

export const useFocus = (): FocusContextValue => {
  const ctx = useContext(FocusContext);
  if (!ctx) {
    throw new Error('useFocus must be used within a FocusProvider');
  }
  return ctx;
};
