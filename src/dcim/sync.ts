import { uploadFileToB2 } from '@/b2/upload';
import { DCIM_SYNC_ENABLED, isB2Configured } from '@/config/b2';
import { buildDcimKey } from '@/dcim/key';
import {
  ledgerKeyFor,
  loadLedger,
  saveLedger,
  type Ledger,
} from '@/dcim/ledger';
import { ensureMediaPermission } from '@/dcim/permissions';
import { readAssetFile, scanCameraAlbum } from '@/dcim/scan';
import {
  loadSyncPaused,
  loadSyncSince,
  saveSyncPaused,
} from '@/dcim/settings';

export type SyncPhase =
  | 'idle'
  | 'disabled'
  | 'paused'
  | 'permission'
  | 'scanning'
  | 'uploading'
  | 'done'
  | 'error';

export interface SyncState {
  phase: SyncPhase;
  running: boolean;
  total: number;
  uploaded: number;
  failed: number;
  skipped: number;
  currentName: string | null;
  /** Progress (0-100) of the file currently being uploaded. */
  progress: number;
  lastError: string | null;
  lastRunAt: number | null;
}

/** Bump this (e.g. `compressed-v1`) to re-upload everything with compression. */
const VARIANT = 'original';

function initialState(): SyncState {
  return {
    phase: 'idle',
    running: false,
    total: 0,
    uploaded: 0,
    failed: 0,
    skipped: 0,
    currentName: null,
    progress: 0,
    lastError: null,
    lastRunAt: null,
  };
}

let state: SyncState = initialState();
const listeners = new Set<() => void>();

export function getSyncState(): SyncState {
  return state;
}

export function subscribeSyncState(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function setState(patch: Partial<SyncState>): void {
  state = { ...state, ...patch };
  for (const listener of [...listeners]) listener();
}

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : 'Falha desconhecida.';
}

let inflight: Promise<void> | null = null;
let cancelRequested = false;
let currentAbort: AbortController | null = null;

export interface RunDcimSyncOptions {
  /** Manual runs ignore the "paused" flag and resume the auto-sync. */
  force?: boolean;
}

/**
 * Stops the current run and persists the "paused" state so the auto-sync does
 * not resume by itself when the app is reopened. Sincronizar clears the pause.
 */
export function cancelDcimSync(): void {
  cancelRequested = true;
  currentAbort?.abort();
  void saveSyncPaused(true);
  setState({ phase: 'paused', running: false, currentName: null });
}

/** Runs a full scan + upload pass. Concurrent calls share the same run. */
export function runDcimSync(
  username: string,
  options: RunDcimSyncOptions = {},
): Promise<void> {
  if (inflight) return inflight;
  inflight = execute(username, options).finally(() => {
    inflight = null;
  });
  return inflight;
}

async function execute(
  username: string,
  options: RunDcimSyncOptions,
): Promise<void> {
  if (!DCIM_SYNC_ENABLED) {
    setState({
      phase: 'disabled',
      running: false,
      lastError: 'Sincronização do DCIM desativada.',
    });
    return;
  }

  if (!isB2Configured()) {
    setState({
      phase: 'error',
      running: false,
      lastError: 'B2 não configurado (verifique o .env.local).',
    });
    return;
  }

  if (!options.force && (await loadSyncPaused())) {
    setState({ phase: 'paused', running: false, currentName: null });
    return;
  }

  if (options.force) {
    await saveSyncPaused(false);
  }

  cancelRequested = false;
  currentAbort = new AbortController();
  const signal = currentAbort.signal;

  setState({
    running: true,
    phase: 'permission',
    lastError: null,
    progress: 0,
    currentName: null,
    total: 0,
    uploaded: 0,
    failed: 0,
    skipped: 0,
  });

  try {
    const permission = await ensureMediaPermission(true);
    if (!permission.granted) {
      setState({
        phase: 'error',
        running: false,
        lastError: 'Permissão de acesso à galeria negada.',
      });
      return;
    }

    setState({ phase: 'scanning' });
    const assets = await scanCameraAlbum();
    const ledger = await loadLedger(username);
    const since = await loadSyncSince();

    const pending = assets.filter((asset) => {
      if (since != null) {
        const when = asset.creationTime ?? asset.modificationTime;
        if (when == null || when < since) return false;
      }
      const key = ledgerKeyFor(
        asset.id,
        VARIANT,
        asset.modificationTime ?? asset.creationTime,
      );
      return ledger[key]?.status !== 'done';
    });

    setState({
      phase: 'uploading',
      total: pending.length,
      skipped: assets.length - pending.length,
    });

    let uploaded = 0;
    let failed = 0;

    for (const asset of pending) {
      if (cancelRequested) break;

      const ledgerKey = ledgerKeyFor(
        asset.id,
        VARIANT,
        asset.modificationTime ?? asset.creationTime,
      );
      const objectKey = buildDcimKey(asset);
      setState({ currentName: asset.filename || objectKey, progress: 0 });

      try {
        const file = await readAssetFile(asset);
        if (file.isInCloud) {
          throw new Error('Arquivo somente no iCloud (não baixado).');
        }

        const entry = {
          assetId: asset.id,
          variant: VARIANT,
          modifiedTime: asset.modificationTime ?? asset.creationTime,
          size: file.size,
          key: objectKey,
        };

        ledger[ledgerKey] = { ...entry, status: 'uploading' };
        await saveLedger(username, ledger);

        await uploadFileToB2({
          key: objectKey,
          uri: file.uri,
          contentType: file.contentType,
          onProgress: (progress) => setState({ progress }),
          signal,
        });

        ledger[ledgerKey] = { ...entry, status: 'done', uploadedAt: Date.now() };
        await saveLedger(username, ledger);
        uploaded += 1;
      } catch (error) {
        if (cancelRequested) {
          const previous = ledger[ledgerKey];
          if (previous) {
            ledger[ledgerKey] = { ...previous, status: 'pending' };
            await saveLedger(username, ledger).catch(() => {});
          }
          break;
        }
        const errorMessage = messageFrom(error);
        ledger[ledgerKey] = {
          assetId: asset.id,
          variant: VARIANT,
          modifiedTime: asset.modificationTime ?? asset.creationTime,
          size: ledger[ledgerKey]?.size ?? 0,
          key: objectKey,
          status: 'error',
          error: errorMessage,
        };
        await saveLedger(username, ledger).catch(() => {});
        failed += 1;
      }

      setState({ uploaded, failed });
    }

    if (cancelRequested) {
      setState({
        phase: 'paused',
        running: false,
        currentName: null,
        uploaded,
        failed,
        lastRunAt: Date.now(),
      });
      return;
    }

    setState({
      phase: 'done',
      running: false,
      currentName: null,
      progress: 100,
      uploaded,
      failed,
      lastRunAt: Date.now(),
    });
  } catch (error) {
    if (cancelRequested) {
      setState({ phase: 'paused', running: false, currentName: null });
    } else {
      setState({
        phase: 'error',
        running: false,
        lastError: messageFrom(error),
        lastRunAt: Date.now(),
      });
    }
  } finally {
    currentAbort = null;
    cancelRequested = false;
  }
}

/** Number of objects successfully backed up for the user (from the ledger). */
export async function countSynced(username: string): Promise<number> {
  const ledger: Ledger = await loadLedger(username);
  return Object.values(ledger).filter((entry) => entry.status === 'done').length;
}
