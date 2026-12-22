import { File, UploadType } from 'expo-file-system';

import { B2Error, getB2Auth, resolveBucketId } from '@/b2/auth';
import { B2_API_VERSION } from '@/config/b2';

interface UploadUrlResponse {
  uploadUrl?: string;
  authorizationToken?: string;
}

async function getUploadUrl(
  apiUrl: string,
  token: string,
  bucketId: string,
): Promise<{ uploadUrl: string; authorizationToken: string }> {
  const response = await fetch(
    `${apiUrl}/b2api/${B2_API_VERSION}/b2_get_upload_url`,
    {
      method: 'POST',
      headers: {
        Authorization: token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ bucketId }),
    },
  );

  if (!response.ok) {
    throw new B2Error(
      `Falha ao preparar o upload no B2 (HTTP ${response.status}).`,
      response.status,
    );
  }

  const json = (await response.json()) as UploadUrlResponse;
  if (!json.uploadUrl || !json.authorizationToken) {
    throw new B2Error('Resposta de upload do B2 inválida.');
  }
  return {
    uploadUrl: json.uploadUrl,
    authorizationToken: json.authorizationToken,
  };
}

/** B2 expects the file name URL-encoded, keeping the `/` separators. */
function encodeFileName(key: string): string {
  return key.split('/').map(encodeURIComponent).join('/');
}

export interface UploadFileToB2Input {
  bucket: string;
  key: string;
  uri: string;
  contentType: string;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

/**
 * Uploads a single file straight to B2 using the native API:
 * authorize → get_upload_url → POST the raw bytes. Uses `do_not_verify` for
 * the SHA1 so we never have to hash large media in JS.
 */
export async function uploadFileToB2(input: UploadFileToB2Input): Promise<void> {
  const auth = await getB2Auth();
  const bucketId = await resolveBucketId(auth, input.bucket);
  const upload = await getUploadUrl(auth.apiUrl, auth.token, bucketId);

  const file = new File(input.uri);
  const task = file.createUploadTask(upload.uploadUrl, {
    httpMethod: 'POST',
    uploadType: UploadType.BINARY_CONTENT,
    headers: {
      Authorization: upload.authorizationToken,
      'X-Bz-File-Name': encodeFileName(input.key),
      'X-Bz-Content-Sha1': 'do_not_verify',
      'Content-Type': input.contentType || 'application/octet-stream',
    },
    onProgress: ({ bytesSent, totalBytes }) => {
      if (totalBytes > 0) {
        input.onProgress?.(Math.round((bytesSent / totalBytes) * 100));
      }
    },
    signal: input.signal,
  });

  const result = await task.uploadAsync();

  if (result.status < 200 || result.status >= 300) {
    const detail = result.body ? result.body.slice(0, 300) : '';
    throw new B2Error(
      `Falha ao enviar o arquivo (HTTP ${result.status}). ${detail}`.trim(),
      result.status,
    );
  }
}
