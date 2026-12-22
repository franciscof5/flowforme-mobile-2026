import { base64Encode } from '@/b2/base64';
import {
  B2_API_BASE,
  B2_API_VERSION,
  B2_APP_KEY,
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
  /** Known bucket name → id pairs (populated from a restricted key, cached). */
  bucketIds: Map<string, string>;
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

  const bucketIds = new Map<string, string>();
  for (const bucket of storage?.allowed?.buckets ?? []) {
    if (bucket?.name && bucket?.id) bucketIds.set(bucket.name, bucket.id);
  }

  return {
    apiUrl,
    downloadUrl: storage?.downloadUrl ?? '',
    token,
    accountId,
    bucketIds,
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

async function listBucketId(auth: B2Auth, bucketName: string): Promise<string> {
  const response = await fetch(
    `${auth.apiUrl}/b2api/${B2_API_VERSION}/b2_list_buckets`,
    {
      method: 'POST',
      headers: {
        Authorization: auth.token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ accountId: auth.accountId, bucketName }),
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
  const bucket = json.buckets?.find((item) => item.bucketName === bucketName);
  if (!bucket) {
    throw new B2Error(`Bucket "${bucketName}" não encontrado no B2.`);
  }
  return bucket.bucketId;
}

/** Resolves a bucket name to its id (per-user bucket), caching the lookup. */
export async function resolveBucketId(
  auth: B2Auth,
  bucketName: string,
): Promise<string> {
  const known = auth.bucketIds.get(bucketName);
  if (known) return known;

  const bucketId = await listBucketId(auth, bucketName);
  auth.bucketIds.set(bucketName, bucketId);
  return bucketId;
}
