import AsyncStorage from '@react-native-async-storage/async-storage';

import { STORAGE_KEYS } from '@/constants/config';

/** `null` means "sync everything". */
export async function loadSyncSince(): Promise<number | null> {
  const raw = await AsyncStorage.getItem(STORAGE_KEYS.dcimSyncSince);
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export async function saveSyncSince(value: number | null): Promise<void> {
  if (value == null) {
    await AsyncStorage.removeItem(STORAGE_KEYS.dcimSyncSince);
    return;
  }
  await AsyncStorage.setItem(STORAGE_KEYS.dcimSyncSince, String(value));
}

/** When paused, the auto-sync stays off until the user taps Sincronizar. */
export async function loadSyncPaused(): Promise<boolean> {
  return (await AsyncStorage.getItem(STORAGE_KEYS.dcimSyncPaused)) === 'true';
}

export async function saveSyncPaused(value: boolean): Promise<void> {
  if (!value) {
    await AsyncStorage.removeItem(STORAGE_KEYS.dcimSyncPaused);
    return;
  }
  await AsyncStorage.setItem(STORAGE_KEYS.dcimSyncPaused, 'true');
}

/** Background sync is enabled by default; only an explicit "false" turns it off. */
export async function loadBackgroundEnabled(): Promise<boolean> {
  const raw = await AsyncStorage.getItem(STORAGE_KEYS.dcimBackgroundEnabled);
  return raw !== 'false';
}

export async function saveBackgroundEnabled(value: boolean): Promise<void> {
  await AsyncStorage.setItem(
    STORAGE_KEYS.dcimBackgroundEnabled,
    value ? 'true' : 'false',
  );
}

export async function loadBackgroundLastRun(): Promise<number | null> {
  const raw = await AsyncStorage.getItem(STORAGE_KEYS.dcimBackgroundLastRun);
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export async function saveBackgroundLastRun(value: number): Promise<void> {
  await AsyncStorage.setItem(
    STORAGE_KEYS.dcimBackgroundLastRun,
    String(value),
  );
}
