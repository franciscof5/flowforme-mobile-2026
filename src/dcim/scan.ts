import { File } from 'expo-file-system';
import {
  getAlbumAsync,
  getAssetInfoAsync,
  getAssetsAsync,
  MediaType,
} from 'expo-media-library/legacy';

import { DCIM_ALBUM_TITLES, DCIM_PAGE_SIZE } from '@/config/b2';

export type DcimMediaType = 'photo' | 'video';

export interface DcimAsset {
  id: string;
  filename: string;
  mediaType: DcimMediaType;
  creationTime: number | null;
  modificationTime: number | null;
  durationMs: number | null;
}

/**
 * Lists every photo/video in the `Camera` album, paged through the media store
 * (legacy API — available in Expo Go). When the album does not exist (e.g. iOS,
 * which has no "Camera" album) it falls back to the whole library.
 */
export async function scanCameraAlbum(): Promise<DcimAsset[]> {
  let album = null;
  for (const title of DCIM_ALBUM_TITLES) {
    try {
      album = await getAlbumAsync(title);
    } catch {
      album = null;
    }
    if (album) break;
  }

  const assets: DcimAsset[] = [];
  let after: string | undefined;

  for (;;) {
    const page = await getAssetsAsync({
      first: DCIM_PAGE_SIZE,
      after,
      album: album ?? undefined,
      mediaType: [MediaType.photo, MediaType.video],
      sortBy: 'creationTime',
    });

    for (const item of page.assets) {
      if (item.mediaType !== 'photo' && item.mediaType !== 'video') continue;
      assets.push({
        id: item.id,
        filename: item.filename ?? '',
        mediaType: item.mediaType,
        creationTime: item.creationTime ?? null,
        modificationTime: item.modificationTime ?? null,
        durationMs:
          typeof item.duration === 'number' ? item.duration * 1000 : null,
      });
    }

    if (!page.hasNextPage || !page.endCursor) break;
    after = page.endCursor;
  }

  return assets;
}

export interface AssetFile {
  uri: string;
  size: number;
  contentType: string;
  isInCloud: boolean;
}

const EXTENSION_CONTENT_TYPE: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  heic: 'image/heic',
  heif: 'image/heif',
  webp: 'image/webp',
  gif: 'image/gif',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  m4v: 'video/x-m4v',
  '3gp': 'video/3gpp',
  avi: 'video/x-msvideo',
};

export function guessContentType(
  filename: string,
  mediaType: DcimMediaType,
): string {
  const extension = filename.split('.').pop()?.toLowerCase() ?? '';
  return (
    EXTENSION_CONTENT_TYPE[extension] ??
    (mediaType === 'video' ? 'video/mp4' : 'image/jpeg')
  );
}

/**
 * Resolves a readable local URI for the asset (preferring `localUri`, which is
 * what actually works with scoped storage) plus its size/content type.
 */
export async function readAssetFile(asset: DcimAsset): Promise<AssetFile> {
  const info = await getAssetInfoAsync(asset.id, {
    shouldDownloadFromNetwork: false,
  });
  const uri = info.localUri ?? info.uri;
  const file = new File(uri);

  return {
    uri,
    size: file.size,
    contentType: file.type || guessContentType(asset.filename, asset.mediaType),
    isInCloud: info.isNetworkAsset === true,
  };
}
