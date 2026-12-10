import { base64Encode } from '@/b2/base64';
import {
  B2_API_BASE,
  B2_API_VERSION,
  B2_APP_KEY,
  B2_BUCKET,
  B2_KEY_ID,
} from '@/config/b2';

export class B2Error extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'B2Error';
    this.status = status;
  }
}

export interface B2Auth {
  apiUrl: string;
  downloadUrl: string;
  token: string;
  accountId: string;
  /** Resolved when the key is restricted to `B2_BUCKET`. */
  bucketId: string | null;
  expiresAt: number;
}

interface AuthorizeResponse {
  accountId?: string;
  authorizationToken?: string;
  apiInfo?: {
    storageApi?: {
      apiUrl?: string;
      downloadUrl?: string;
      allowed?: {
        buckets?: { id?: string; name?: string }[] | null;
      };
    };
  };
}

/** Tokens are valid for 24h; refresh well before that. */
const TOKEN_TTL_MS = 6 * 60 * 60 * 1000;

let cached: B2Auth | null = null;
let inflight: Promise<B2Auth> | null = null;

async function requestAuthorize(): Promise<B2Auth> {
  if (!B2_KEY_ID || !B2_APP_KEY) {
    throw new B2Error('Credenciais do B2 não configuradas.');
  }

  const credentials = base64Encode(`${B2_KEY_ID}:${B2_APP_KEY}`);
  const response = await fetch(
    `${B2_API_BASE}/b2api/${B2_API_VERSION}/b2_authorize_account`,
    { headers: { Authorization: `Basic ${credentials}` } },
  );

  if (!response.ok) {
    throw new B2Error(
      `Falha ao autenticar no B2 (HTTP ${response.status}).`,
      response.status,
    );
  }

  const json = (await response.json()) as AuthorizeResponse;
  const storage = json.apiInfo?.storageApi;
  const token = json.authorizationToken;
  const apiUrl = storage?.apiUrl;
  const accountId = json.accountId;

  if (!token || !apiUrl || !accountId) {
    throw new B2Error('Resposta de autorização do B2 inválida.');
  }

  const allowedBuckets = storage?.allowed?.buckets ?? null;
  const bucketId =
    allowedBuckets?.find((bucket) => bucket.name === B2_BUCKET)?.id ?? null;

  return {
    apiUrl,
    downloadUrl: storage?.downloadUrl ?? '',
    token,
    accountId,
    bucketId,
    expiresAt: Date.now() + TOKEN_TTL_MS,
  };
}

export function getB2Auth(): Promise<B2Auth> {
  if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached);
  if (inflight) return inflight;

  inflight = requestAuthorize()
    .then((auth) => {
      cached = auth;
      return auth;
    })
    .finally(() => {
      inflight = null;
    });

  return inflight;
}

export function clearB2AuthCache(): void {
  cached = null;
}

async function listBucketId(auth: B2Auth): Promise<string> {
  const response = await fetch(
    `${auth.apiUrl}/b2api/${B2_API_VERSION}/b2_list_buckets`,
    {
      method: 'POST',
      headers: {
        Authorization: auth.token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ accountId: auth.accountId, bucketName: B2_BUCKET }),
    },
  );

  if (!response.ok) {
    throw new B2Error(
      `Falha ao listar buckets do B2 (HTTP ${response.status}).`,
      response.status,
    );
  }

  const json = (await response.json()) as {
    buckets?: { bucketId: string; bucketName: string }[];
  };
  const bucket = json.buckets?.find((item) => item.bucketName === B2_BUCKET);
  if (!bucket) {
    throw new B2Error(
      `Bucket "${B2_BUCKET}" não encontrado. Crie-o no console do B2.`,
    );
  }
  return bucket.bucketId;
}

/** Resolves the configured bucket id, caching it on the auth object. */
export async function resolveBucketId(auth: B2Auth): Promise<string> {
  if (auth.bucketId) return auth.bucketId;
  const bucketId = await listBucketId(auth);
  auth.bucketId = bucketId;
  return bucketId;
}
