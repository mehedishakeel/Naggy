import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import {
  Task,
  AppSettings,
  AlarmTone,
  Priority,
  ScheduledNotificationRecord,
} from '../types';
import {
  combineDateAndTime,
  isTaskOverdue,
  formatDisplayTime,
} from '../utils/date';
import {
  saveScheduledNotification,
  clearScheduledNotificationsForTask,
  clearAllScheduledNotifications,
  getScheduledNotificationsByTask,
  getAllTasks,
  getSettings,
} from '../database';

// Configure notification behavior when app is in foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    priority: Notifications.AndroidNotificationPriority.MAX,
  }),
});

export const NOTIFICATION_CATEGORY_TASK = 'naggy-task-actions';
export const ACTION_DONE = 'ACTION_MARK_DONE';
export const ACTION_SNOOZE_15 = 'ACTION_SNOOZE_15';
export const ACTION_SNOOZE = ACTION_SNOOZE_15; // Backwards-compatible alias
export const ACTION_SNOOZE_INLINE = 'ACTION_SNOOZE_INLINE';
export const ACTION_DISMISS = 'ACTION_DISMISS';

export const FOCUS_CHANNEL_ID = 'naggy-focus-timer';
export const MAX_TOTAL_SCHEDULED_NOTIFICATIONS = 60; // Safe margin below iOS 64-notification hard limit

const TONE_CHANNELS: Record<AlarmTone, { channelId: string; soundFile: string | null; label: string }> = {
  radar: { channelId: 'naggy-persistent-radar', soundFile: 'radar.wav', label: 'Persistent Nag (Radar)' },
  classic: { channelId: 'naggy-persistent-classic', soundFile: 'classic.wav', label: 'Persistent Nag (Digital)' },
  chime: { channelId: 'naggy-persistent-chime', soundFile: 'chime.wav', label: 'Persistent Nag (Chime)' },
  bell: { channelId: 'naggy-persistent-bell', soundFile: 'bell.wav', label: 'Persistent Nag (Bell)' },
  none: { channelId: 'naggy-persistent-silent', soundFile: null, label: 'Persistent Nag (Vibration Only)' },
};

export const getNotificationSoundSpec = (settings: AppSettings): {
  channelId: string;
  sound: string | false;
} => {
  if (!settings.soundEnabled || settings.alarmTone === 'none') {
    return {
      channelId: TONE_CHANNELS.none.channelId,
      sound: false,
    };
  }
  const config = TONE_CHANNELS[settings.alarmTone] || TONE_CHANNELS.radar;
  return {
    channelId: config.channelId,
    sound: config.soundFile || 'default',
  };
};

export interface NotificationPermissionState {
  granted: boolean;
  canAskAgain: boolean;
  status: Notifications.PermissionStatus;
}

/**
 * Configure notification categories (actions like Done, Snooze, Inline Snooze Picker, Dismiss) and Android channels
 */
export const setupNotificationChannelsAndCategories = async (): Promise<void> => {
  try {
    // 1. Android Notification Channels (per alarm tone + focus timer)
    if (Platform.OS === 'android') {
      const alarmAudioAttributes =
        Notifications.AndroidAudioUsage && Notifications.AndroidAudioContentType
          ? {
              usage: Notifications.AndroidAudioUsage.ALARM,
              contentType: Notifications.AndroidAudioContentType.SONIFICATION,
              flags: {
                enforceAudibility: true,
                requestHardwareAudioVideoSynchronization: false,
              },
            }
          : undefined;

      for (const cfg of Object.values(TONE_CHANNELS)) {
        await Notifications.setNotificationChannelAsync(cfg.channelId, {
          name: cfg.label,
          description: 'Persistent nagging alarm reminders for incomplete tasks',
          importance: Notifications.AndroidImportance.MAX,
          vibrationPattern: [0, 500, 250, 500, 250, 500],
          lightColor: '#FF5A45',
          lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
          bypassDnd: true,
          sound: cfg.soundFile,
          audioAttributes: cfg.soundFile ? alarmAudioAttributes : undefined,
          enableLights: true,
          enableVibrate: true,
        });
      }

      await Notifications.setNotificationChannelAsync(FOCUS_CHANNEL_ID, {
        name: 'Focus Sprint Alerts',
        description: 'Alerts when a Pomodoro focus session or break finishes',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 400, 200, 400],
        lightColor: '#FF5A45',
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        sound: 'chime.wav',
        enableLights: true,
        enableVibrate: true,
      });
    }

    // 2. Notification Category with interactive action buttons and inline text response
    await Notifications.setNotificationCategoryAsync(NOTIFICATION_CATEGORY_TASK, [
      {
        identifier: ACTION_DONE,
        buttonTitle: '✓ Complete',
        options: {
          opensAppToForeground: false,
        },
      },
      {
        identifier: ACTION_SNOOZE_15,
        buttonTitle: '+15m Snooze',
        options: {
          opensAppToForeground: false,
        },
      },
      {
        identifier: ACTION_SNOOZE_INLINE,
        buttonTitle: '⏰ Snooze Mins...',
        textInput: {
          submitButtonTitle: 'Snooze',
          placeholder: 'Minutes (e.g. 30)',
        },
        options: {
          opensAppToForeground: false,
        },
      },
      {
        identifier: ACTION_DISMISS,
        buttonTitle: '✕ Silence Nag',
        options: {
          opensAppToForeground: false,
          isDestructive: true,
        },
      },
    ]);
  } catch (err) {
    console.warn('Failed to configure notification channel/category:', err);
  }
};

/**
 * Check current notification permissions
 */
export const checkNotificationPermissions = async (): Promise<NotificationPermissionState> => {
  try {
    const { status, canAskAgain, granted } = await Notifications.getPermissionsAsync();
    return { status, canAskAgain, granted };
  } catch {
    return {
      status: Notifications.PermissionStatus.UNDETERMINED,
      canAskAgain: true,
      granted: false,
    };
  }
};

/**
 * Request notification permissions contextually
 */
export const requestNotificationPermissions = async (): Promise<NotificationPermissionState> => {
  try {
    const { status, canAskAgain, granted } = await Notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: true,
        allowSound: true,
        allowDisplayInCarPlay: true,
      },
    });
    return { status, canAskAgain, granted };
  } catch {
    return {
      status: Notifications.PermissionStatus.DENIED,
      canAskAgain: false,
      granted: false,
    };
  }
};

/**
 * Checks whether a given timestamp falls within configured quiet hours
 */
export const isWithinQuietHours = (
  date: Date,
  quietStart: string, // "22:00"
  quietEnd: string // "07:00"
): boolean => {
  const [startH, startM] = quietStart.split(':').map((v) => parseInt(v, 10));
  const [endH, endM] = quietEnd.split(':').map((v) => parseInt(v, 10));

  const currentH = date.getHours();
  const currentM = date.getMinutes();
  const currentTimeMinutes = currentH * 60 + currentM;

  const startMinutes = startH * 60 + startM;
  const endMinutes = endH * 60 + endM;

  if (startMinutes > endMinutes) {
    // Spans midnight (e.g. 22:00 to 07:00)
    return currentTimeMinutes >= startMinutes || currentTimeMinutes < endMinutes;
  } else {
    // Same day (e.g. 13:00 to 15:00)
    return currentTimeMinutes >= startMinutes && currentTimeMinutes < endMinutes;
  }
};

/**
 * Adjust date to the end of quiet hours if it lands inside quiet hours
 */
export const adjustForQuietHours = (
  targetDate: Date,
  quietStart: string,
  quietEnd: string
): Date => {
  if (!isWithinQuietHours(targetDate, quietStart, quietEnd)) {
    return targetDate;
  }

  const [endH, endM] = quietEnd.split(':').map((v) => parseInt(v, 10));
  const adjusted = new Date(targetDate);
  adjusted.setHours(endH, endM, 0, 0);

  // If adjusted time is already in the past, push to next day's quiet hours end
  if (adjusted.getTime() <= targetDate.getTime()) {
    adjusted.setDate(adjusted.getDate() + 1);
  }

  return adjusted;
};

/**
 * Calculates a rolling window of scheduled notification triggers for a task.
 * Returns up to maxBatch triggers.
 */
export const computeReminderTriggers = (
  task: Task,
  settings: AppSettings,
  now = new Date(),
  maxBatch = 6
): Date[] => {
  // If task is completed or archived or no due date, no reminders
  if (task.isCompleted || task.isArchived || !task.dueDate) {
    return [];
  }

  // If reminders globally disabled or task interval is off and no remindAtDue
  if (!settings.remindersEnabled || (!task.remindAtDue && task.reminderIntervalMinutes <= 0)) {
    return [];
  }

  const triggers: Date[] = [];
  const baseDueDate = combineDateAndTime(task.dueDate, task.dueTime);

  // Check if task has a pending snooze
  let startingTime: Date = baseDueDate;
  if (task.snoozeUntil) {
    const snoozeDate = new Date(task.snoozeUntil);
    if (snoozeDate.getTime() > now.getTime()) {
      startingTime = snoozeDate;
    }
  }

  // If the initial trigger is in the future
  if (startingTime.getTime() > now.getTime()) {
    let initialTrigger = startingTime;
    if (settings.quietHoursEnabled) {
      initialTrigger = adjustForQuietHours(
        initialTrigger,
        settings.quietHoursStart,
        settings.quietHoursEnd
      );
    }
    triggers.push(initialTrigger);
  } else {
    // Starting time is right now or in the past (task is already due/overdue!)
    // Start nagging immediately so user receives a notification right away
    const immediateTrigger = new Date(now.getTime() + 2000);
    let candidate = immediateTrigger;
    if (settings.quietHoursEnabled) {
      candidate = adjustForQuietHours(
        immediateTrigger,
        settings.quietHoursStart,
        settings.quietHoursEnd
      );
    }
    triggers.push(candidate);
  }

  // If persistent nagging is enabled (interval > 0)
  const baseInterval = task.reminderIntervalMinutes || settings.defaultReminderIntervalMinutes;
  if (baseInterval > 0) {
    // Generate nagging repeat sequence
    let cursor = new Date(triggers[0].getTime());

    while (triggers.length < maxBatch) {
      let interval = baseInterval;

      // Escalation: if task is overdue by > 60m and escalation is enabled
      if (task.escalateReminders || settings.escalationEnabled) {
        const overdueMinutes = (cursor.getTime() - baseDueDate.getTime()) / (1000 * 60);
        if (overdueMinutes > 60) {
          interval = Math.max(1, Math.floor(baseInterval / 2));
        }
      }

      const nextTrigger = new Date(cursor.getTime() + interval * 60 * 1000);

      // Apply quiet hours if enabled
      let candidate = nextTrigger;
      if (settings.quietHoursEnabled) {
        candidate = adjustForQuietHours(
          nextTrigger,
          settings.quietHoursStart,
          settings.quietHoursEnd
        );
      }

      // Avoid duplicate triggers within 30 seconds
      if (!triggers.some((t) => Math.abs(t.getTime() - candidate.getTime()) < 30000)) {
        triggers.push(candidate);
      }

      cursor = candidate;
    }
  }

  return triggers;
};

/**
 * Schedules persistent reminders for a single task.
 * Idempotently cancels obsolete reminders and registers new rolling batch.
 */
export const scheduleRemindersForTask = async (
  task: Task,
  settings: AppSettings,
  maxBatch = 5
): Promise<number> => {
  try {
    // 1. Cancel existing notifications registered for this task
    await cancelRemindersForTask(task.id);

    // If task is completed, archived, or lacks due date, stop
    if (task.isCompleted || task.isArchived || !task.dueDate || maxBatch <= 0) {
      return 0;
    }

    if (!settings.remindersEnabled) {
      return 0;
    }

    // 2. Compute future triggers
    const triggers = computeReminderTriggers(task, settings, new Date(), maxBatch);
    if (triggers.length === 0) {
      return 0;
    }

    const now = new Date();
    const { channelId, sound } = getNotificationSoundSpec(settings);
    let scheduledCount = 0;

    // 3. Schedule each trigger
    for (let i = 0; i < triggers.length; i++) {
      const triggerDate = triggers[i];
      if (triggerDate.getTime() <= now.getTime()) {
        continue;
      }

      const isSubsequentNag = i > 0 || isTaskOverdue(task.dueDate, task.dueTime, now);
      const title = isSubsequentNag ? `🔔 Still pending: ${task.title}` : `⏰ Due: ${task.title}`;
      const body = isSubsequentNag
        ? `We nag. You get things done! Mark complete when done.`
        : task.notes
        ? `${task.notes}`
        : `Scheduled for ${task.dueTime ? formatDisplayTime(task.dueTime) : 'today'}.`;

      const isSticky = isSubsequentNag || task.priority === 'urgent' || settings.stickyNotificationEnabled;

      const notificationId = await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          data: {
            taskId: task.id,
            dueDate: task.dueDate,
            dueTime: task.dueTime,
            nagIndex: i,
          },
          categoryIdentifier: NOTIFICATION_CATEGORY_TASK,
          sound,
          vibrate: settings.vibrationEnabled ? [0, 250, 250, 250] : undefined,
          priority: Notifications.AndroidNotificationPriority.MAX,
          sticky: isSticky,
          autoDismiss: false,
          ...(Platform.OS === 'ios' ? { interruptionLevel: task.priority === 'urgent' ? 'timeSensitive' : 'active' } : {}),
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: triggerDate,
          channelId,
        },
      });

      // Record in local database registry
      const record: ScheduledNotificationRecord = {
        id: `notif-${task.id}-${triggerDate.getTime()}`,
        notificationId,
        taskId: task.id,
        occurrenceDate: task.dueDate,
        triggerTime: triggerDate.toISOString(),
        createdAt: now.toISOString(),
      };
      saveScheduledNotification(record);
      scheduledCount++;
    }

    return scheduledCount;
  } catch (err) {
    console.warn(`Failed to schedule reminders for task ${task.id}:`, err);
    return 0;
  }
};

/**
 * Cancels all scheduled reminders for a specific task and dismisses any
 * already delivered notifications sitting in the notification tray/shade.
 */
export const cancelRemindersForTask = async (taskId: string): Promise<void> => {
  try {
    // 1. Cancel from our database registry
    const records = getScheduledNotificationsByTask(taskId);
    for (const r of records) {
      try {
        await Notifications.cancelScheduledNotificationAsync(r.notificationId);
      } catch {
        // Notification might already have fired or been removed by OS
      }
    }
    clearScheduledNotificationsForTask(taskId);

    // 2. Query all scheduled notifications directly from OS to catch any unregistered triggers
    try {
      const allScheduled = await Notifications.getAllScheduledNotificationsAsync();
      for (const notif of allScheduled) {
        const notifTaskId = notif.content?.data?.taskId as string | undefined;
        if (notifTaskId === taskId) {
          await Notifications.cancelScheduledNotificationAsync(notif.identifier);
        }
      }
    } catch {
      // Ignored
    }

    // 3. Immediately dismiss any delivered notification currently visible in the system tray
    try {
      const presented = await Notifications.getPresentedNotificationsAsync();
      for (const p of presented) {
        const pTaskId = p.request?.content?.data?.taskId as string | undefined;
        if (pTaskId === taskId) {
          await Notifications.dismissNotificationAsync(p.request.identifier);
        }
      }
    } catch {
      // Ignored
    }
  } catch (err) {
    console.warn(`Failed to cancel notifications for task ${taskId}:`, err);
  }
};

const PRIORITY_RANK: Record<Priority, number> = {
  urgent: 4,
  high: 3,
  normal: 2,
  low: 1,
  none: 0,
};

/**
 * Sort active tasks so overdue, higher-priority, and sooner-due tasks receive OS notification quota first
 */
export const prioritizeTasksForNotifications = (tasks: Task[], now = new Date()): Task[] => {
  return [...tasks].sort((a, b) => {
    const aOverdue = isTaskOverdue(a.dueDate, a.dueTime, now) ? 1 : 0;
    const bOverdue = isTaskOverdue(b.dueDate, b.dueTime, now) ? 1 : 0;
    if (aOverdue !== bOverdue) return bOverdue - aOverdue;

    const aPrio = PRIORITY_RANK[a.priority] ?? 0;
    const bPrio = PRIORITY_RANK[b.priority] ?? 0;
    if (aPrio !== bPrio) return bPrio - aPrio;

    const aTime = a.dueDate ? combineDateAndTime(a.dueDate, a.dueTime).getTime() : Number.MAX_SAFE_INTEGER;
    const bTime = b.dueDate ? combineDateAndTime(b.dueDate, b.dueTime).getTime() : Number.MAX_SAFE_INTEGER;
    return aTime - bTime;
  });
};

/**
 * Reconciles all pending tasks against scheduled notifications.
 * Crucial for app launch, foreground return, reboot recovery, and settings changes.
 * Guarantees idempotency and stays within iOS 64-notification limit.
 * Purges any orphan notifications for tasks that have been completed or deleted.
 */
export const reconcileAllNotifications = async (): Promise<void> => {
  try {
    const settings = getSettings();
    if (!settings.remindersEnabled) {
      // If disabled globally, clear all scheduled and active notifications
      await Notifications.cancelAllScheduledNotificationsAsync();
      try {
        await Notifications.dismissAllNotificationsAsync();
      } catch {
        // Ignored
      }
      clearAllScheduledNotifications();
      return;
    }

    const tasks = getAllTasks();
    const activeTasks = tasks.filter(
      (t) => !t.isCompleted && !t.isArchived && t.dueDate
    );
    const activeTaskIds = new Set(activeTasks.map((t) => t.id));

    // 1. Purge scheduled notifications for completed, archived, or deleted tasks
    try {
      const allScheduled = await Notifications.getAllScheduledNotificationsAsync();
      for (const notif of allScheduled) {
        const notifTaskId = notif.content?.data?.taskId as string | undefined;
        if (notifTaskId && !activeTaskIds.has(notifTaskId)) {
          await Notifications.cancelScheduledNotificationAsync(notif.identifier);
          clearScheduledNotificationsForTask(notifTaskId);
        }
      }
    } catch {
      // Ignored
    }

    // 2. Dismiss any presented notifications in the tray for completed or deleted tasks
    try {
      const presented = await Notifications.getPresentedNotificationsAsync();
      for (const p of presented) {
        const pTaskId = p.request?.content?.data?.taskId as string | undefined;
        if (pTaskId && !activeTaskIds.has(pTaskId)) {
          await Notifications.dismissNotificationAsync(p.request.identifier);
        }
      }
    } catch {
      // Ignored
    }

    // 3. Sort tasks by urgency/due time and allocate rolling triggers strictly under iOS 64-cap
    const prioritizedTasks = prioritizeTasksForNotifications(activeTasks);
    let remainingBudget = MAX_TOTAL_SCHEDULED_NOTIFICATIONS;

    for (const task of prioritizedTasks) {
      if (remainingBudget <= 0) break;
      const batchLimit = Math.min(5, remainingBudget);
      const count = await scheduleRemindersForTask(task, settings, batchLimit);
      remainingBudget -= count;
    }
  } catch (err) {
    console.warn('Failed to reconcile notifications:', err);
  }
};
