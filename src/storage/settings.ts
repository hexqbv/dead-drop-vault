import AsyncStorage from '@react-native-async-storage/async-storage';

export type ShakeSensitivity = 'low' | 'medium' | 'high';
export type AutoLockOption = 'background' | '30s' | '60s' | 'never' | 'immediate' | '1m' | '5m';

export interface VaultSettings {
  sensitivity: ShakeSensitivity;
  minGapMs: number;
  maxGapMs: number;
  cooldownMs: number;
  requireSecondFactor: boolean;
  autoLock: AutoLockOption;
}

export const DEFAULT_SETTINGS: VaultSettings = {
  sensitivity: 'medium',
  minGapMs: 220,
  maxGapMs: 1200,
  cooldownMs: 800,
  requireSecondFactor: true,
  autoLock: 'background',
};

const SETTINGS_STORAGE_KEY = '@dead_drop_vault_settings';

type SettingsListener = (settings: VaultSettings) => void;
const settingsListeners = new Set<SettingsListener>();

export function subscribeSettings(listener: SettingsListener): () => void {
  settingsListeners.add(listener);
  return () => {
    settingsListeners.delete(listener);
  };
}

export async function getSettings(): Promise<VaultSettings> {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_SETTINGS };
    }
    const parsed = JSON.parse(raw) as Partial<VaultSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch (error) {
    console.error('Failed to load vault settings:', error);
    return { ...DEFAULT_SETTINGS };
  }
}

export async function updateSettings(
  updates: Partial<VaultSettings>
): Promise<VaultSettings> {
  try {
    const current = await getSettings();
    const updated: VaultSettings = {
      ...current,
      ...updates,
    };
    await AsyncStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(updated));
    settingsListeners.forEach((listener) => {
      try {
        listener(updated);
      } catch (err) {
        console.error('Settings listener notification error:', err);
      }
    });
    return updated;
  } catch (error) {
    console.error('Failed to update vault settings:', error);
    throw error;
  }
}
