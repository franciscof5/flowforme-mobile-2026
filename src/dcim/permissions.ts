import {
  getPermissionsAsync,
  requestPermissionsAsync,
} from 'expo-media-library/legacy';

const GRANULAR_PERMISSIONS: ('photo' | 'video')[] = ['photo', 'video'];

/** Checks read access without ever prompting the user. */
export async function hasMediaPermission(): Promise<boolean> {
  const permission = await getPermissionsAsync(false, GRANULAR_PERMISSIONS);
  return permission.granted;
}

/**
 * Returns the current media permission. When `prompt` is true and access was
 * not granted yet, asks the user (photo + video, read access).
 */
export async function ensureMediaPermission(prompt: boolean) {
  const current = await getPermissionsAsync(false, GRANULAR_PERMISSIONS);
  if (current.granted || !prompt) return current;
  return requestPermissionsAsync(false, GRANULAR_PERMISSIONS);
}
