import AsyncStorage from '@react-native-async-storage/async-storage';

import { STORAGE_KEYS } from '@/constants/config';

export type LedgerStatus = 'pending' | 'uploading' | 'done' | 'error';

export interface LedgerEntry {
  assetId: string;
  /** `original` today; a new value (e.g. `compressed-v1`) forces a re-upload. */
  variant: string;
  modifiedTime: number | null;
  size: number;
  key: string;
  status: LedgerStatus;
  uploadedAt?: number;
  error?: string;
}

export type Ledger = Record<string, LedgerEntry>;

function storageKey(username: string): string {
  return `${STORAGE_KEYS.dcimLedgerPrefix}/${username}`;
}

function isLedgerEntry(value: unknown): value is LedgerEntry {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Record<string, unknown>;
  return typeof entry.key === 'string' && typeof entry.status === 'string';
}

export async function loadLedger(username: string): Promise<Ledger> {
  const raw = await AsyncStorage.getItem(storageKey(username));
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return {};
    const ledger: Ledger = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (isLedgerEntry(value)) ledger[key] = value;
    }
    return ledger;
  } catch {
    return {};
  }
}

export async function saveLedger(
  username: string,
  ledger: Ledger,
): Promise<void> {
  await AsyncStorage.setItem(storageKey(username), JSON.stringify(ledger));
}

/**
 * Identity of a file version: the OS asset id + variant + modification time.
 * Retrying a partial upload keeps the same key (status flips to `done` only
 * after a 2xx), while a future compression changes `variant` and re-uploads.
 */
export function ledgerKeyFor(
  assetId: string,
  variant: string,
  versionTime: number | null,
): string {
  return `${assetId}|${variant}|${versionTime ?? ''}`;
}
