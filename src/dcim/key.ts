import type { DcimAsset, DcimMediaType } from '@/dcim/scan';

function shortHash(value: string): string {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash.toString(36);
}

function extensionOf(filename: string, mediaType: DcimMediaType): string {
  const dot = filename.lastIndexOf('.');
  if (dot > 0 && dot < filename.length - 1) {
    return filename.slice(dot + 1).toLowerCase();
  }
  return mediaType === 'video' ? 'mp4' : 'jpg';
}

/**
 * Object key that preserves the original filename, flat under `dcim/Camera/`,
 * mirroring the phone: `dcim/Camera/{originalName}`. Same name → same key, so
 * retries overwrite instead of duplicating. When the asset has no filename a
 * deterministic fallback (`asset-{hash}.{ext}`) is used.
 */
export function buildDcimKey(asset: DcimAsset): string {
  const original = asset.filename.trim().replace(/[\\/]+/g, '-');
  if (original) {
    return `dcim/Camera/${original}`;
  }
  const extension = extensionOf(asset.filename, asset.mediaType);
  return `dcim/Camera/asset-${shortHash(asset.id)}.${extension}`;
}

/**
 * Alternative key used when a *different* object already exists with the
 * original name: appends `-{hash(assetId)}` so we never overwrite it.
 * `IMG_1.jpg` → `IMG_1-<hash>.jpg`.
 */
export function buildDcimAltKey(asset: DcimAsset): string {
  const original = asset.filename.trim().replace(/[\\/]+/g, '-');
  if (!original) return buildDcimKey(asset);

  const dot = original.lastIndexOf('.');
  if (dot > 0 && dot < original.length - 1) {
    const base = original.slice(0, dot);
    const extension = original.slice(dot + 1);
    return `dcim/Camera/${base}-${shortHash(asset.id)}.${extension}`;
  }
  return `dcim/Camera/${original}-${shortHash(asset.id)}`;
}
