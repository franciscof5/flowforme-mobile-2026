import { getDownloadAuthorization, listBucketObjects } from '@/b2/list';
import type { VideoObject } from '@/types/video';

const BRANDS_PREFIX = 'exports/';

const VIDEO_EXTENSION = /\.(mp4|mov|m4v|webm|mkv|avi)$/i;

function encodePath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/');
}

/** Brand folders = the `<brand>` segments of `exports/<brand>/...` in B2. */
export async function listBrandFolders(bucket: string): Promise<string[]> {
  const objects = await listBucketObjects(bucket, BRANDS_PREFIX);
  const brands = new Set<string>();
  for (const object of objects) {
    const rest = object.fileName.slice(BRANDS_PREFIX.length);
    const slash = rest.indexOf('/');
    const brand = slash > 0 ? rest.slice(0, slash) : '';
    if (brand) brands.add(brand);
  }
  return [...brands].sort((a, b) => a.localeCompare(b));
}

/** Lists the files of a brand (`exports/<brand>/...`) with download URLs. */
export async function listBrandFiles(
  bucket: string,
  brand: string,
): Promise<VideoObject[]> {
  const prefix = `${BRANDS_PREFIX}${brand}/`;
  const [objects, download] = await Promise.all([
    listBucketObjects(bucket, prefix),
    getDownloadAuthorization(bucket, prefix),
  ]);

  const base = download.downloadUrl.replace(/\/+$/, '');
  const objectKeys = new Set(objects.map((object) => object.fileName));
  const urlFor = (key: string) =>
    `${base}/file/${encodeURIComponent(bucket)}/${encodePath(
      key,
    )}?Authorization=${encodeURIComponent(download.token)}`;

  const thumbFor = (
    videoKey: string,
  ): { key: string; orientation: '9x16' | '16x9' } | undefined => {
    const fileName = videoKey.split('/').pop() ?? '';
    const stem = fileName.replace(/\.[^.]+$/, '');
    const stemNoSuffix = stem.replace(/_(short|full|full_horizontal|full_vertical)$/i, '');
    for (const orientation of ['16x9', '9x16'] as const) {
      for (const candidateStem of new Set([stem, stemNoSuffix])) {
        for (const ext of ['jpg', 'png']) {
          const key = `${prefix}${candidateStem}_${orientation}_thumb.${ext}`;
          if (objectKeys.has(key)) return { key, orientation };
        }
      }
    }
    return undefined;
  };

  return objects
    .filter((object) => VIDEO_EXTENSION.test(object.fileName))
    .map((object) => {
      const thumbnail = thumbFor(object.fileName);
      return {
        key: object.fileName,
        name: object.fileName.split('/').pop() ?? object.fileName,
        size: object.contentLength,
        lastModified: new Date(
          object.uploadTimestamp || Date.now(),
        ).toISOString(),
        url: urlFor(object.fileName),
        thumbnailUrl: thumbnail ? urlFor(thumbnail.key) : undefined,
        thumbnailOrientation: thumbnail?.orientation,
      };
    });
}
