import { listBucketFiles } from '@/b2/list';
import { uploadFileToB2 } from '@/b2/upload';
import { DCIM_SYNC_ENABLED, isB2Configured } from '@/config/b2';
import { buildDcimAltKey, buildDcimKey } from '@/dcim/key';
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

export interface SyncTarget {
  username: string;
  /** B2 bucket for this user (their PocketBase user id). */
  bucket: string;
}

export interface RunDcimSyncOptions {
  /** Manual runs ignore the "paused" flag and resume the auto-sync. */
  force?: boolean;
  /** Whether the run may open the media permission prompt (off in background). */
  allowPrompt?: boolean;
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
  target: SyncTarget,
  options: RunDcimSyncOptions = {},
): Promise<void> {
  if (inflight) return inflight;
  inflight = execute(target, options).finally(() => {
    inflight = null;
  });
  return inflight;
}

async function execute(
  target: SyncTarget,
  options: RunDcimSyncOptions,
): Promise<void> {
  const { username, bucket } = target;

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

  if (!username || !bucket) {
    setState({
      phase: 'error',
      running: false,
      lastError: 'Sessão sem usuário/bucket para sincronizar.',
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
    const permission = await ensureMediaPermission(
      options.allowPrompt ?? false,
    );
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

    let remote: Map<string, number> | null = null;
    try {
      remote = await listBucketFiles(bucket, 'dcim/Camera/');
    } catch {
      // No remote listing → fall back to the local ledger for dedupe.
      remote = null;
    }

    type PendingItem = {
      asset: (typeof assets)[number];
      ledgerKey: string;
      objectKey: string;
    };
    const pending: PendingItem[] = [];

    for (const asset of assets) {
      if (since != null) {
        const when = asset.creationTime ?? asset.modificationTime;
        if (when == null || when < since) continue;
      }

      const ledgerKey = ledgerKeyFor(
        asset.id,
        VARIANT,
        asset.modificationTime ?? asset.creationTime,
      );
      const baseKey = buildDcimKey(asset);
      const entry = ledger[ledgerKey];

      if (!remote) {
        if (entry?.status === 'done') continue;
        pending.push({ asset, ledgerKey, objectKey: baseKey });
        continue;
      }

      // Already uploaded and still present in B2.
      if (entry?.status === 'done' && entry.key && remote.has(entry.key)) {
        continue;
      }

      const remoteSize = remote.get(baseKey);
      if (remoteSize === undefined) {
        // Missing in B2 → upload under the original name.
        pending.push({ asset, ledgerKey, objectKey: baseKey });
        continue;
      }

      // An object with this name already exists. If it is the same file (same
      // size) just record it; otherwise upload under a suffixed key so we do
      // not overwrite it.
      let localSize = -1;
      try {
        localSize = (await readAssetFile(asset)).size;
      } catch {
        localSize = -1;
      }
      const modifiedTime = asset.modificationTime ?? asset.creationTime;

      if (localSize >= 0 && remoteSize === localSize) {
        ledger[ledgerKey] = {
          assetId: asset.id,
          variant: VARIANT,
          modifiedTime,
          size: localSize,
          key: baseKey,
          status: 'done',
          uploadedAt: Date.now(),
        };
        await saveLedger(username, ledger).catch(() => {});
        continue;
      }

      const altKey = buildDcimAltKey(asset);
      if (remote.has(altKey)) {
        ledger[ledgerKey] = {
          assetId: asset.id,
          variant: VARIANT,
          modifiedTime,
          size: localSize >= 0 ? localSize : (ledger[ledgerKey]?.size ?? 0),
          key: altKey,
          status: 'done',
          uploadedAt: Date.now(),
        };
        await saveLedger(username, ledger).catch(() => {});
        continue;
      }

      pending.push({ asset, ledgerKey, objectKey: altKey });
    }

    setState({
      phase: 'uploading',
      total: pending.length,
      skipped: assets.length - pending.length,
    });

    let uploaded = 0;
    let failed = 0;

    for (const { asset, ledgerKey, objectKey } of pending) {
      if (cancelRequested) break;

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
          bucket,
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
