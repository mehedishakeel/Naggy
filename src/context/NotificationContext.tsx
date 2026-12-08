import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import * as Notifications from 'expo-notifications';
import {
  checkNotificationPermissions,
  requestNotificationPermissions,
  setupNotificationChannelsAndCategories,
  reconcileAllNotifications,
  cancelRemindersForTask,
  scheduleRemindersForTask,
  ACTION_DONE,
  ACTION_SNOOZE,
  ACTION_SNOOZE_15,
  ACTION_SNOOZE_INLINE,
  ACTION_DISMISS,
  NotificationPermissionState,
} from '../services/notifications';
import { stopAlarmSoundAndSpeech } from '../services/alarmSound';
import {
  getTaskById,
  getAllTasks,
  saveTask,
  addCompletionHistory,
  getSettings,
  notifyDatabaseChanged,
} from '../database';
import { calculateNextOccurrence } from '../utils/recurrence';
import { isTaskOverdue } from '../utils/date';
import { Task } from '../types';

interface NotificationContextValue {
  permissionState: NotificationPermissionState;
  activeAlarmTask: Task | null;
  triggerAlarm: (task: Task) => void;
  dismissAlarm: () => void;
  requestPermission: () => Promise<boolean>;
  refreshPermissions: () => Promise<void>;
  reconcile: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue | undefined>(undefined);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [permissionState, setPermissionState] = useState<NotificationPermissionState>({
    status: Notifications.PermissionStatus.UNDETERMINED,
    canAskAgain: true,
    granted: false,
  });

  const [activeAlarmTask, setActiveAlarmTask] = useState<Task | null>(null);

  const refreshPermissions = useCallback(async () => {
    const state = await checkNotificationPermissions();
    setPermissionState(state);
  }, []);

  const requestPermission = useCallback(async (): Promise<boolean> => {
    const result = await requestNotificationPermissions();
    setPermissionState(result);
    if (result.granted) {
      await reconcileAllNotifications();
    }
    return result.granted;
  }, []);

  const reconcile = useCallback(async () => {
    await reconcileAllNotifications();
  }, []);

  const triggerAlarm = useCallback((task: Task) => {
    setActiveAlarmTask(task);
  }, []);

  const dismissAlarm = useCallback(() => {
    setActiveAlarmTask(null);
  }, []);

  useEffect(() => {
    // 1. Initialize channels and check permissions
    setupNotificationChannelsAndCategories().then(() => {
      refreshPermissions();
      reconcileAllNotifications();
    });

    // 2. Listen to AppState transitions (reconcile when returning to foreground and check alarms)
    const subscription = AppState.addEventListener('change', (nextAppState: AppStateStatus) => {
      if (nextAppState === 'active') {
        refreshPermissions();
        reconcileAllNotifications();

        // If there's an active alarm, verify it is still incomplete
        setActiveAlarmTask((prev) => {
          if (!prev) return null;
          const fresh = getTaskById(prev.id);
          return fresh && !fresh.isCompleted && !fresh.isArchived ? fresh : null;
        });

        // Check if there are overdue tasks with nagging enabled (honoring active snooze windows!)
        try {
          const nowMs = Date.now();
          const allTasks = getAllTasks();
          const overdueNaggingTask = allTasks.find((t) => {
            if (t.isCompleted || t.isArchived || !t.dueDate) return false;
            if (t.reminderIntervalMinutes <= 0 && !t.remindAtDue) return false;
            if (t.snoozeUntil && new Date(t.snoozeUntil).getTime() > nowMs) return false;
            return isTaskOverdue(t.dueDate, t.dueTime);
          });
          if (overdueNaggingTask) {
            setActiveAlarmTask((prev) => prev || overdueNaggingTask);
          }
        } catch {
          // Ignored
        }
      }
    });

    // 3. Listen for incoming notifications in foreground -> trigger full screen alarm
    const receivedListener = Notifications.addNotificationReceivedListener((notification) => {
      const data = notification.request.content.data;
      const taskId = data?.taskId as string | undefined;
      if (taskId) {
        const task = getTaskById(taskId);
        if (task && !task.isCompleted && !task.isArchived) {
          setActiveAlarmTask(task);
        }
      }
    });

    // 4. Handle interactive notification action responses (Mark as Done, Snooze, or Open)
    const responseListener = Notifications.addNotificationResponseReceivedListener(async (response) => {
      const { actionIdentifier, notification } = response;
      const data = notification.request.content.data;
      const taskId = data?.taskId as string | undefined;

      if (!taskId) return;

      const task = getTaskById(taskId);
      if (!task) return;

      const settings = getSettings();

      if (actionIdentifier === ACTION_DONE) {
        // User marked task as complete directly from the lock-screen / notification banner
        await stopAlarmSoundAndSpeech();
        try {
          await Notifications.dismissNotificationAsync(notification.request.identifier);
        } catch {
          // Ignored
        }

        if (task.isRecurring && task.recurrenceRule && task.dueDate) {
          addCompletionHistory({
            id: `history-${Date.now()}`,
            taskId: task.id,
            seriesId: task.seriesId || task.id,
            completedAt: new Date().toISOString(),
            dueDate: task.dueDate,
          });

          const nextDate = calculateNextOccurrence(task.dueDate, task.recurrenceRule);
          const updatedTask = {
            ...task,
            dueDate: nextDate,
            snoozeUntil: null,
            isCompleted: false,
            updatedAt: new Date().toISOString(),
          };
          saveTask(updatedTask);
          notifyDatabaseChanged();
          await scheduleRemindersForTask(updatedTask, settings);
        } else {
          const updatedTask = {
            ...task,
            isCompleted: true,
            completedAt: new Date().toISOString(),
            snoozeUntil: null,
            updatedAt: new Date().toISOString(),
          };
          saveTask(updatedTask);
          notifyDatabaseChanged();
          await cancelRemindersForTask(task.id);
        }
        setActiveAlarmTask(null);
      } else if (
        actionIdentifier === ACTION_SNOOZE ||
        actionIdentifier === ACTION_SNOOZE_15 ||
        actionIdentifier === ACTION_SNOOZE_INLINE
      ) {
        // Quick snooze (+15m) or Inline Snooze Picker directly from notification shade
        await stopAlarmSoundAndSpeech();
        try {
          await Notifications.dismissNotificationAsync(notification.request.identifier);
        } catch {
          // Ignored
        }

        let minutes = 15;
        // Check if user submitted custom minutes via inline notification text input
        if (
          actionIdentifier === ACTION_SNOOZE_INLINE &&
          'userText' in response &&
          typeof (response as any).userText === 'string'
        ) {
          const userEntered = parseInt((response as any).userText.trim(), 10);
          if (!isNaN(userEntered) && userEntered > 0 && userEntered <= 1440) {
            minutes = userEntered;
          }
        }

        const nowIso = new Date().toISOString();
        const snoozeTime = new Date(Date.now() + minutes * 60 * 1000).toISOString();
        const updatedTask = {
          ...task,
          snoozeUntil: snoozeTime,
          snoozeCount: (task.snoozeCount ?? 0) + 1,
          lastSnoozedAt: nowIso,
          updatedAt: nowIso,
        };
        saveTask(updatedTask);
        notifyDatabaseChanged();
        await scheduleRemindersForTask(updatedTask, settings);
        setActiveAlarmTask(null);
      } else if (actionIdentifier === ACTION_DISMISS) {
        // User silenced the alarm tone and dismissed the banner from lock screen
        await stopAlarmSoundAndSpeech();
        setActiveAlarmTask(null);
        try {
          await Notifications.dismissNotificationAsync(notification.request.identifier);
        } catch {
          // Ignored
        }
      } else if (actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) {
        // User tapped the notification -> verify task is still incomplete before opening full screen alarm
        const fresh = getTaskById(task.id);
        if (fresh && !fresh.isCompleted && !fresh.isArchived) {
          setActiveAlarmTask(fresh);
        } else {
          setActiveAlarmTask(null);
        }
      }
    });

    return () => {
      subscription.remove();
      receivedListener.remove();
      responseListener.remove();
    };
  }, [refreshPermissions]);

  return (
    <NotificationContext.Provider
      value={{
        permissionState,
        activeAlarmTask,
        triggerAlarm,
        dismissAlarm,
        requestPermission,
        refreshPermissions,
        reconcile,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = (): NotificationContextValue => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
};
