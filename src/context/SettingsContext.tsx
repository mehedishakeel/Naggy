import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { AppSettings } from '../types';
import { getSettings, saveSettings as saveDbSettings } from '../database';
import { setLanguage } from '../utils/i18n';

interface SettingsContextValue {
  settings: AppSettings;
  updateSettings: (newSettings: Partial<AppSettings>) => void;
  refreshSettings: () => void;
}

const defaultSettings: AppSettings = {
  theme: 'system',
  language: 'en',
  remindersEnabled: true,
  defaultReminderIntervalMinutes: 10,
  defaultSnoozeMinutes: 15,
  quietHoursEnabled: true,
  quietHoursStart: '22:00',
  quietHoursEnd: '07:00',
  escalationEnabled: false,
  missedOccurrencePolicy: 'keep_overdue',
  startOfWeek: 1,
  showCompletedTasks: true,
  soundEnabled: true,
  vibrationEnabled: true,
  alarmTone: 'radar',
  voiceNaggingEnabled: true,
  alarmVolume: 1.0,
  stickyNotificationEnabled: true,
  hasCompletedOnboarding: false,
  nuclearModeEnabled: false,
  nuclearModeType: 'math',
  naggyPersona: 'coach',
};

const SettingsContext = createContext<SettingsContextValue | undefined>(undefined);

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const loaded = getSettings();
      setLanguage(loaded.language || 'en');
      return loaded;
    } catch {
      return defaultSettings;
    }
  });

  useEffect(() => {
    setLanguage(settings.language || 'en');
  }, [settings.language]);

  const refreshSettings = useCallback(() => {
    try {
      const current = getSettings();
      setLanguage(current.language || 'en');
      setSettings(current);
    } catch (e) {
      console.warn('Failed to load settings:', e);
    }
  }, []);

  const updateSettings = (newSettings: Partial<AppSettings>) => {
    try {
      if (newSettings.language) {
        setLanguage(newSettings.language);
      }
      saveDbSettings(newSettings);
      setSettings((prev) => ({ ...prev, ...newSettings }));
    } catch (e) {
      console.warn('Failed to update settings:', e);
    }
  };

  return (
    <SettingsContext.Provider value={{ settings, updateSettings, refreshSettings }}>
      {children}
    </SettingsContext.Provider>
  );
};

export const useSettings = (): SettingsContextValue => {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
};
