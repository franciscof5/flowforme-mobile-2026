import { ApiError, type FlowApi, type PresignedUpload } from '@/api/FlowApi';
import {
  getDownloadAuthorization,
  listBucketObjects,
} from '@/b2/list';
import type { VideoObject } from '@/types/video';

const DOWNLOAD_TTL_SECONDS = 6 * 60 * 60;

function encodePath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/');
}

/**
 * Lists the user's B2 bucket directly (no backend needed). Download URLs use a
 * short-lived B2 download authorization token.
 */
export class B2Api implements FlowApi {
  constructor(private readonly bucket: string) {}

  async presignUpload(): Promise<PresignedUpload> {
    throw new ApiError(
      'server',
      'Upload presign não é usado aqui: o app envia direto para o B2.',
    );
  }

  async listVideos(): Promise<VideoObject[]> {
    // Originais = camera backup only; brands live under `exports/`.
    const prefix = 'dcim/Camera/';
    const [objects, download] = await Promise.all([
      listBucketObjects(this.bucket, prefix),
      getDownloadAuthorization(this.bucket, prefix, DOWNLOAD_TTL_SECONDS),
    ]);

    const base = download.downloadUrl.replace(/\/+$/, '');
    return objects.map((object) => ({
      key: object.fileName,
      name: object.fileName.split('/').pop() ?? object.fileName,
      size: object.contentLength,
      lastModified: new Date(
        object.uploadTimestamp || Date.now(),
      ).toISOString(),
      url: `${base}/file/${encodeURIComponent(
        this.bucket,
      )}/${encodePath(object.fileName)}?Authorization=${encodeURIComponent(
        download.token,
      )}`,
    }));
  }
}
