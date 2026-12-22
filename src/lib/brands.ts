import { pb } from '@/lib/pocketbase';

export interface BrandRecord {
  id: string;
  owner: string;
  brand: string;
  suffix: string;
  active?: boolean;
  channel?: string;
  schedule_strategy?: string;
  publish_youtube?: boolean;
  publish_instagram?: boolean;
  publish_tiktok?: boolean;
  s3_sync?: boolean;
  instagram_collabs?: unknown;
  generate_copy_or_move?: string;
  naming_export_file_name?: string;
  naming_titulo_final?: string;
  naming_description?: string;
  original_video_duration_min?: number;
  original_video_duration_max?: number;
  cut_off?: number;
  thumbnail_frame_number?: number;
  palavra_chaves?: unknown;
  cleanup?: unknown;
  keep_thumbnails?: unknown;
  resolve_svg_input_orientation?: boolean;
  vinheta_season?: boolean;
  vlog_start_hour?: number;
  playlist_id?: string;
  svg_16x9?: string;
  svg_9x16?: string;
  overlay_16x9?: string;
  overlay_9x16?: string;
  music_default?: string;
  music_by_language?: unknown;
  background_music?: string;
  background_music_volume?: number;
  short_music?: string;
  vinheta_intro?: string;
  vinheta_final?: string;
  vinheta_out?: string;
  vlog_intro_sound?: string;
  start_date?: string;
  end_date?: string;
  required_consistent_meta?: unknown;
  skip_gpt?: boolean;
  skip_transcription?: boolean;
  created?: string;
  updated?: string;
  [key: string]: unknown;
}

export async function listBrands(): Promise<BrandRecord[]> {
  return pb
    .collection('brands')
    .getFullList<BrandRecord>({ sort: 'brand,suffix' });
}

export async function getBrand(id: string): Promise<BrandRecord> {
  return pb.collection('brands').getOne<BrandRecord>(id);
}

/** Partial update: send only the changed fields. */
export async function updateBrand(
  id: string,
  patch: Record<string, unknown>,
): Promise<BrandRecord> {
  return pb.collection('brands').update<BrandRecord>(id, patch);
}
