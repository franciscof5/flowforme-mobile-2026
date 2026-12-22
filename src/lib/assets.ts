import { pb } from '@/lib/pocketbase';

export interface VideoAsset {
  id: string;
  owner?: string;
  name?: string;
  type?: string;
  active?: boolean;
  file?: string;
  preview?: string;
  b2_bucket?: string;
  b2_key?: string;
  svg_text?: string;
  orientation?: string;
  kind?: string;
  duration_seconds?: number;
  mime_type?: string;
  metadata?: unknown;
}

export const ASSET_TYPES = [
  'svg_template',
  'video_overlay',
  'music',
  'brand_video',
] as const;

export async function listVideoAssets(): Promise<VideoAsset[]> {
  return pb
    .collection('video_assets')
    .getFullList<VideoAsset>({ sort: 'type,name' });
}
