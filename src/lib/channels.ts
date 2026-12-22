import { pb } from '@/lib/pocketbase';

export interface ChannelRecord {
  id: string;
  name?: string;
  display_name?: string;
  youtube_channel_id?: string;
  youtube_playlist_id?: string;
  ig_user?: string;
  ig_session_username?: string;
  instagram_official?: boolean;
  instagram_business_account_id?: string;
  tt_user?: string;
  email_google?: string;
  nostp?: boolean;
  nostk?: boolean;
}

/** Secret `*_enc` fields are intentionally not requested by the app. */
const CHANNEL_FIELDS =
  'id,name,display_name,youtube_channel_id,youtube_playlist_id,' +
  'ig_user,ig_session_username,instagram_official,' +
  'instagram_business_account_id,tt_user,email_google,nostp,nostk';

export async function listChannels(): Promise<ChannelRecord[]> {
  return pb
    .collection('channels')
    .getFullList<ChannelRecord>({ sort: 'name', fields: CHANNEL_FIELDS });
}
