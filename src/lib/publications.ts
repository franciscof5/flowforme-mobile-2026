import { pb } from '@/lib/pocketbase';

export type PublicationStatus = 'published' | 'publishing' | 'pending' | 'failed';

export type PublishNetwork = 'youtube' | 'instagram' | 'tiktok';

export interface NetworkState {
  network: PublishNetwork;
  status: string;
  publishedAt: string | null;
}

export interface PublicationSummary {
  id: string;
  status: PublicationStatus;
  /** Latest `<network>_published_at` among the published networks. */
  publishedAt: string | null;
  brand: string;
  title: string;
  sourceDate: string;
  created: string;
  b2Key: string;
  videoFilename: string;
  videoKey: string;
  networks: NetworkState[];
}

interface PublicationRecord {
  id: string;
  brand?: string;
  title?: string;
  source_date?: string;
  created?: string;
  b2_key?: string;
  video_key?: string;
  video_filename?: string;
  networks?: unknown;
  [key: string]: unknown;
}

const DEFAULT_NETWORKS: PublishNetwork[] = [
  'youtube',
  'instagram',
  'tiktok',
];

const FIELDS =
  'id,brand,title,source_date,created,b2_key,video_key,video_filename,networks,' +
  'youtube_status,youtube_published_at,' +
  'instagram_status,instagram_published_at,' +
  'tiktok_status,tiktok_published_at';

function summarize(record: PublicationRecord): PublicationSummary {
  const rawNetworks = Array.isArray(record.networks)
    ? record.networks.filter(
        (n): n is PublishNetwork =>
          n === 'youtube' || n === 'instagram' || n === 'tiktok',
      )
    : [];
  const networks = rawNetworks.length > 0 ? rawNetworks : DEFAULT_NETWORKS;

  const allStates: NetworkState[] = networks.map((network) => ({
    network,
    status: String(record[`${network}_status`] ?? 'pending'),
    publishedAt: String(record[`${network}_published_at`] ?? '') || null,
  }));
  const states = allStates.filter((state) => state.status !== '');

  const statuses = states.map((state) => state.status);
  const publishedDates = states
    .map((state) => state.publishedAt ?? '')
    .filter(Boolean)
    .sort();

  let status: PublicationStatus;
  if (statuses.length > 0 && statuses.every((s) => s === 'published')) {
    status = 'published';
  } else if (statuses.some((s) => s === 'publishing')) {
    status = 'publishing';
  } else if (statuses.some((s) => s === 'pending')) {
    status = 'pending';
  } else if (statuses.some((s) => s === 'failed')) {
    status = 'failed';
  } else {
    status = 'pending';
  }

  return {
    id: record.id,
    status,
    publishedAt: publishedDates.at(-1) ?? null,
    brand: record.brand ?? '',
    title: record.title ?? '',
    sourceDate: record.source_date ?? '',
    created: record.created ?? '',
    b2Key: record.b2_key ?? '',
    videoFilename: record.video_filename ?? '',
    videoKey: record.video_key ?? '',
    networks: states,
  };
}

/**
 * Loads the signed-in user's publications and indexes them by B2 key (plus
 * filename/key fallbacks) so the Brands list can show each video's status.
 */
export async function fetchPublicationMap(): Promise<
  Map<string, PublicationSummary>
> {
  const records = await pb
    .collection('publications')
    .getFullList<PublicationRecord>({ fields: FIELDS });

  const map = new Map<string, PublicationSummary>();
  for (const record of records) {
    const summary = summarize(record);
    if (record.b2_key) map.set(record.b2_key, summary);
    if (record.video_key) map.set(record.video_key, summary);
    if (record.brand && record.video_filename) {
      map.set(`exports/${record.brand}/${record.video_filename}`, summary);
    }
  }
  return map;
}

/**
 * Puts the given networks back in the publisher's queue (`pending`), resetting
 * attempt counters/errors. The publisher picks them up per the brand schedule.
 */
export async function requeueNetworks(
  publicationId: string,
  networks: PublishNetwork[],
): Promise<void> {
  const patch: Record<string, unknown> = {};
  for (const network of networks) {
    patch[`${network}_status`] = 'pending';
    patch[`${network}_attempts`] = 0;
    patch[`${network}_started_at`] = '';
    patch[`${network}_last_error`] = '';
  }
  await pb.collection('publications').update(publicationId, patch);
}
