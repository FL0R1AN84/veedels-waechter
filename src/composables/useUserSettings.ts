import { ref } from 'vue';
import type { Ref } from 'vue';
import type { Location, MobilityRadius, MobilityType, Street } from '../types';
import { inCologne } from '../utils/location';

const storageKey = 'veedels-waechter-settings-v1';

export interface Settings {
  location: Location | null;
  wasteStreet: Street | null;
  wasteStreetManual: boolean;
  radius: MobilityRadius;
  selectedMobilityTypes: MobilityType[];
  excludedMobilityProviders: string[];
  theme: 'light' | 'dark' | 'system';
  themeSystemDark: boolean | null;
}

const defaultSettings = (): Settings => ({
  location: null,
  wasteStreet: null,
  wasteStreetManual: false,
  radius: 500,
  selectedMobilityTypes: ['bike', 'scooter', 'car'],
  excludedMobilityProviders: [],
  theme: 'system',
  themeSystemDark: null,
});

export function useUserSettings(): {
  settings: Ref<Settings>;
  storageError: Ref<string>;
  isDark: Ref<boolean>;
  themeQuery: MediaQueryList | null;
  saveSettings: () => void;
  restoreSettings: () => void;
  applyTheme: () => void;
  toggleTheme: () => void;
  onSystemThemeChange: () => void;
} {
  const settings = ref<Settings>(defaultSettings());
  const storageError = ref('');
  const isDark = ref(false);
  const themeQuery = typeof window === 'undefined' ? null : window.matchMedia('(prefers-color-scheme: dark)');

  function applyTheme() {
    isDark.value = settings.value.theme === 'system' ? (themeQuery?.matches ?? false) : settings.value.theme === 'dark';
    if (typeof document !== 'undefined') document.documentElement.classList.toggle('dark', isDark.value);
  }

  function saveSettings() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings.value));
      storageError.value = '';
    } catch {
      storageError.value = 'Deine Einstellungen konnten in diesem Browser nicht gespeichert werden.';
    }
  }

  function restoreSettings() {
    try {
      const saved = localStorage.getItem(storageKey);
      if (!saved) return;
      const value: unknown = JSON.parse(saved);
      if (!value || typeof value !== 'object') throw new Error('Invalid settings');
      const parsed = value as Partial<Settings>;
      const stored = parsed.location;
      if (
        stored &&
        typeof stored.lat === 'number' &&
        typeof stored.lon === 'number' &&
        typeof stored.label === 'string' &&
        typeof stored.street === 'string' &&
        typeof stored.number === 'string' &&
        typeof stored.addition === 'string' &&
        inCologne(stored.lat, stored.lon)
      ) {
        settings.value.location = stored;
      }
      if (
        parsed.wasteStreet &&
        typeof parsed.wasteStreet.street_code === 'string' &&
        typeof parsed.wasteStreet.building_number === 'string' &&
        typeof parsed.wasteStreet.user_street_name === 'string' &&
        typeof parsed.wasteStreet.user_building_number === 'string'
      )
        settings.value.wasteStreet = parsed.wasteStreet;
      settings.value.wasteStreetManual = parsed.wasteStreetManual === true;
      if (parsed.radius === 500 || parsed.radius === 750 || parsed.radius === 1000)
        settings.value.radius = parsed.radius;
      if (
        Array.isArray(parsed.selectedMobilityTypes) &&
        parsed.selectedMobilityTypes.every((type) => type === 'bike' || type === 'scooter' || type === 'car')
      )
        settings.value.selectedMobilityTypes = parsed.selectedMobilityTypes;
      if (
        Array.isArray(parsed.excludedMobilityProviders) &&
        parsed.excludedMobilityProviders.every((provider) => typeof provider === 'string')
      )
        settings.value.excludedMobilityProviders = parsed.excludedMobilityProviders;
      if (
        (parsed.theme === 'light' || parsed.theme === 'dark') &&
        typeof parsed.themeSystemDark === 'boolean' &&
        parsed.themeSystemDark === (themeQuery?.matches ?? false)
      ) {
        settings.value.theme = parsed.theme;
        settings.value.themeSystemDark = parsed.themeSystemDark;
      } else if (parsed.theme === 'light' || parsed.theme === 'dark') {
        saveSettings();
      }
    } catch {
      storageError.value = 'Gespeicherte Einstellungen konnten nicht gelesen werden.';
    }
  }

  function toggleTheme() {
    settings.value.theme = isDark.value ? 'light' : 'dark';
    settings.value.themeSystemDark = themeQuery?.matches ?? false;
    applyTheme();
    saveSettings();
  }

  function onSystemThemeChange() {
    if (settings.value.theme !== 'system') {
      settings.value.theme = 'system';
      settings.value.themeSystemDark = null;
      saveSettings();
    }
    applyTheme();
  }

  return {
    settings,
    storageError,
    isDark,
    themeQuery,
    saveSettings,
    restoreSettings,
    applyTheme,
    toggleTheme,
    onSystemThemeChange,
  };
}
