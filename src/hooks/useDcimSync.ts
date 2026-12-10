import { addListener as addMediaLibraryListener } from 'expo-media-library/legacy';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { hasMediaPermission } from '@/dcim/permissions';
import {
  cancelDcimSync,
  getSyncState,
  runDcimSync,
  subscribeSyncState,
  type SyncState,
} from '@/dcim/sync';

/** Subscribes to the DCIM sync state and exposes manual `start`/`cancel`. */
export function useDcimSync(username: string | undefined): {
  state: SyncState;
  start: () => Promise<void>;
  cancel: () => void;
} {
  const [state, setState] = useState<SyncState>(() => getSyncState());

  useEffect(() => subscribeSyncState(() => setState(getSyncState())), []);

  const start = useCallback(() => {
    if (!username) return Promise.resolve();
    // Manual runs request media permission (if needed) and clear the pause.
    return runDcimSync(username, { force: true });
  }, [username]);

  const cancel = useCallback(() => {
    cancelDcimSync();
  }, []);

  return { state, start, cancel };
}

/**
 * Runs the sync automatically, but only when permission was already granted
 * (never prompts on its own). It fires on mount, when returning to the
 * foreground and whenever the media library changes (i.e. a new photo/video
 * was just taken). The permission prompt happens only on the Sincronizar tap.
 */
export function useDcimAutoSync(username: string | undefined): void {
  const start = useCallback(() => {
    if (username) void runDcimSync(username);
  }, [username]);

  useEffect(() => {
    if (!username) return;

    let active = true;

    const runIfGranted = async () => {
      try {
        if (active && (await hasMediaPermission())) start();
      } catch {
        // Permission check failures are non-fatal; the manual button retries.
      }
    };

    void runIfGranted();

    const appSubscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void runIfGranted();
    });
    const mediaSubscription = addMediaLibraryListener(() => {
      void runIfGranted();
    });

    return () => {
      active = false;
      appSubscription.remove();
      mediaSubscription.remove();
    };
  }, [username, start]);
}
