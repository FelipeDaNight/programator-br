import { getBrowserStorage, loadSave, writeSave, type KeyValueStorage } from '@core/save';
import {
  defaultSettings,
  settingsSaveSpec,
  SETTINGS_LIMITS,
  type Settings,
  type Shortcut,
} from '@core/saveSpecs';
import { createStore, useStore } from 'zustand';

export interface SettingsState {
  settings: Settings;
  setMouseSensitivity: (value: number) => void;
  setFov: (value: number) => void;
  setExitFocusShortcut: (shortcut: Shortcut) => void;
  setVolume: (value: number) => void;
  resetSettings: () => void;
}

const clamp = (value: number, { min, max }: { min: number; max: number }) =>
  Math.min(max, Math.max(min, value));

export function createSettingsStore(storage: KeyValueStorage | null) {
  const store = createStore<SettingsState>()((set) => ({
    settings: loadSave(storage, settingsSaveSpec).value,
    setMouseSensitivity: (value) => {
      set((s) => ({
        settings: {
          ...s.settings,
          mouseSensitivity: clamp(value, SETTINGS_LIMITS.mouseSensitivity),
        },
      }));
    },
    setFov: (value) => {
      set((s) => ({ settings: { ...s.settings, fov: clamp(value, SETTINGS_LIMITS.fov) } }));
    },
    setExitFocusShortcut: (shortcut) => {
      set((s) => ({ settings: { ...s.settings, exitFocusShortcut: shortcut } }));
    },
    setVolume: (value) => {
      set((s) => ({
        settings: { ...s.settings, volume: clamp(value, SETTINGS_LIMITS.volume) },
      }));
    },
    resetSettings: () => {
      set({ settings: defaultSettings() });
    },
  }));

  store.subscribe((state, previous) => {
    if (state.settings !== previous.settings) writeSave(storage, settingsSaveSpec, state.settings);
  });

  return store;
}

export const settingsStore = createSettingsStore(getBrowserStorage());

export function useSettings<T>(selector: (state: SettingsState) => T): T {
  return useStore(settingsStore, selector);
}
