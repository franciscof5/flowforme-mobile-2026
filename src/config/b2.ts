function boolFromEnv(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return value === 'true' || value === '1';
}

/**
 * Backblaze B2 configuration. Read from `EXPO_PUBLIC_B2_*` env vars.
 *
 * NOTE: with no backend the app talks to B2 directly, so these values are
 * bundled into the app and are extractable. This is acceptable for a
 * single-user/test setup; a real deployment must move B2 credentials and the
 * bucket provisioning to a server.
 */
export const B2_KEY_ID = process.env.EXPO_PUBLIC_B2_KEY_ID ?? '';
export const B2_APP_KEY = process.env.EXPO_PUBLIC_B2_APP_KEY ?? '';
export const B2_BUCKET = process.env.EXPO_PUBLIC_B2_BUCKET ?? '';

/** Root B2 host used only to authorize an account (returns the region apiUrl). */
export const B2_API_BASE = 'https://api.backblazeb2.com';
/** Native B2 API version. v4 is the one this account accepts for authorize. */
export const B2_API_VERSION = 'v4';

export const DCIM_SYNC_ENABLED = boolFromEnv(
  process.env.EXPO_PUBLIC_DCIM_SYNC,
  true,
);

/** Album names tried in order. Falls back to the whole library when none match. */
export const DCIM_ALBUM_TITLES = ['Camera', 'Câmera', 'DCIM'];

/** Page size used while paging through the media store. */
export const DCIM_PAGE_SIZE = 100;

export function isB2Configured(): boolean {
  return Boolean(B2_KEY_ID && B2_APP_KEY && B2_BUCKET);
}
