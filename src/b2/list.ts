import { B2Error, getB2Auth, resolveBucketId } from '@/b2/auth';
import { B2_API_VERSION } from '@/config/b2';

interface ListFileNamesResponse {
  files?: {
    fileName?: string;
    contentLength?: number;
    uploadTimestamp?: number;
  }[];
  nextFileName?: string | null;
}

export interface B2Object {
  fileName: string;
  contentLength: number;
  uploadTimestamp: number;
}

/** Lists every object under `prefix` in `bucket`, paging until exhausted. */
export async function listBucketObjects(
  bucket: string,
  prefix: string,
): Promise<B2Object[]> {
  const auth = await getB2Auth();
  const bucketId = await resolveBucketId(auth, bucket);
  const objects: B2Object[] = [];

  let startFileName: string | undefined;
  for (;;) {
    const response = await fetch(
      `${auth.apiUrl}/b2api/${B2_API_VERSION}/b2_list_file_names`,
      {
        method: 'POST',
        headers: {
          Authorization: auth.token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          bucketId,
          prefix,
          startFileName,
          maxFileCount: 1000,
        }),
      },
    );

    if (!response.ok) {
      throw new B2Error(
        `Falha ao listar arquivos do B2 (HTTP ${response.status}).`,
        response.status,
      );
    }

    const json = (await response.json()) as ListFileNamesResponse;
    for (const file of json.files ?? []) {
      if (!file.fileName) continue;
      objects.push({
        fileName: file.fileName,
        contentLength: file.contentLength ?? -1,
        uploadTimestamp: file.uploadTimestamp ?? 0,
      });
    }

    if (!json.nextFileName) break;
    startFileName = json.nextFileName;
  }

  return objects;
}

/** Name → size map (used by the sync engine to detect already-uploaded files). */
export async function listBucketFiles(
  bucket: string,
  prefix: string,
): Promise<Map<string, number>> {
  const objects = await listBucketObjects(bucket, prefix);
  const result = new Map<string, number>();
  for (const object of objects) {
    result.set(object.fileName, object.contentLength);
  }
  return result;
}

export interface DownloadAuthorization {
  downloadUrl: string;
  token: string;
}

/** Short-lived authorization token to download objects under `fileNamePrefix`. */
export async function getDownloadAuthorization(
  bucket: string,
  fileNamePrefix: string,
  validDurationSeconds = 6 * 60 * 60,
): Promise<DownloadAuthorization> {
  const auth = await getB2Auth();
  const bucketId = await resolveBucketId(auth, bucket);

  const response = await fetch(
    `${auth.apiUrl}/b2api/${B2_API_VERSION}/b2_get_download_authorization`,
    {
      method: 'POST',
      headers: {
        Authorization: auth.token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        bucketId,
        fileNamePrefix,
        validDurationInSeconds: validDurationSeconds,
      }),
    },
  );

  if (!response.ok) {
    throw new B2Error(
      `Falha ao gerar autorização de download (HTTP ${response.status}).`,
      response.status,
    );
  }

  const json = (await response.json()) as { authorizationToken?: string };
  if (!json.authorizationToken) {
    throw new B2Error('Resposta de download do B2 inválida.');
  }

  return {
    downloadUrl: auth.downloadUrl,
    token: json.authorizationToken,
  };
}
