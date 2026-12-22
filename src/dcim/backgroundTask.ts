import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';

import { STORAGE_KEYS } from '@/constants/config';
import { hasMediaPermission } from '@/dcim/permissions';
import {
  loadBackgroundEnabled,
  loadSyncPaused,
  saveBackgroundEnabled,
  saveBackgroundLastRun,
} from '@/dcim/settings';
import { getSyncState, runDcimSync } from '@/dcim/sync';

const TASK_NAME = 'flowforme-dcim-sync';
/** Android WorkManager minimum is 15 minutes; iOS treats it as a hint. */
const MIN_INTERVAL_MINUTES = 15;

async function currentUser(): Promise<{
  username: string;
  bucket: string;
} | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.session);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      user?: { username?: string; bucket?: string };
    };
    const user = parsed.user;
    if (!user?.username || !user?.bucket) return null;
    return { username: user.username, bucket: user.bucket };
  } catch {
    return null;
  }
}

/**
 * Defined in module scope so it is available when the OS launches the app in
 * the background (headless). It runs a sync pass only when a user is signed in,
 * the user did not pause the backup, and the gallery permission is granted.
 * It never opens the permission prompt.
 */
TaskManager.defineTask(TASK_NAME, async () => {
  try {
    const target = await currentUser();
    if (!target) {
      if (__DEV__) console.log('[dcim-bg] skip: sem sessão');
      return BackgroundTask.BackgroundTaskResult.Success;
    }

    if (await loadSyncPaused()) {
      if (__DEV__) console.log('[dcim-bg] skip: pausado');
      return BackgroundTask.BackgroundTaskResult.Success;
    }
    if (!(await hasMediaPermission())) {
      if (__DEV__) console.log('[dcim-bg] skip: sem permissão de galeria');
      return BackgroundTask.BackgroundTaskResult.Success;
    }

    if (__DEV__) console.log('[dcim-bg] iniciando sync', target.username);
    await runDcimSync(target);
    await saveBackgroundLastRun(Date.now()).catch(() => {});
    if (__DEV__) {
      const state = getSyncState();
      console.log('[dcim-bg] fim', state.phase, {
        uploaded: state.uploaded,
        failed: state.failed,
      });
    }

    return getSyncState().phase === 'error'
      ? BackgroundTask.BackgroundTaskResult.Failed
      : BackgroundTask.BackgroundTaskResult.Success;
  } catch (error) {
    if (__DEV__) console.log('[dcim-bg] erro', error);
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/** Schedules the periodic background sync (idempotent, best-effort). */
export async function registerDcimBackgroundTask(): Promise<void> {
  try {
    if (!(await loadBackgroundEnabled())) return;

    const status = await BackgroundTask.getStatusAsync();
    if (status === BackgroundTask.BackgroundTaskStatus.Restricted) return;

    if (await TaskManager.isTaskRegisteredAsync(TASK_NAME)) return;

    await BackgroundTask.registerTaskAsync(TASK_NAME, {
      minimumInterval: MIN_INTERVAL_MINUTES,
    });
  } catch {
    // Background scheduling is best-effort and must never break the app.
  }
}

export interface SetBackgroundResult {
  ok: boolean;
  message?: string;
}

/**
 * Turns the periodic background sync on/off: persists the choice and
 * (un)registers the WorkManager/BGTaskScheduler task accordingly.
 */
export async function setDcimBackgroundEnabled(
  enabled: boolean,
): Promise<SetBackgroundResult> {
  try {
    await saveBackgroundEnabled(enabled);

    if (!enabled) {
      if (await TaskManager.isTaskRegisteredAsync(TASK_NAME)) {
        await BackgroundTask.unregisterTaskAsync(TASK_NAME);
      }
      return { ok: true };
    }

    const status = await BackgroundTask.getStatusAsync();
    if (status === BackgroundTask.BackgroundTaskStatus.Restricted) {
      return {
        ok: false,
        message: 'O sistema está restringindo tarefas em background neste app.',
      };
    }

    if (!(await TaskManager.isTaskRegisteredAsync(TASK_NAME))) {
      await BackgroundTask.registerTaskAsync(TASK_NAME, {
        minimumInterval: MIN_INTERVAL_MINUTES,
      });
    }
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    };
  }
}

/** Dev helper to run the task immediately (no-op in production builds). */
export async function triggerDcimBackgroundTaskForTesting(): Promise<string> {
  try {
    await registerDcimBackgroundTask();
    const status = await BackgroundTask.getStatusAsync();
    const registered = await TaskManager.isTaskRegisteredAsync(TASK_NAME);
    const triggered = await BackgroundTask.triggerTaskWorkerForTestingAsync();
    return `status=${status} registered=${registered} triggered=${triggered}`;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}
