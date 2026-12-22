import { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { StatusView } from '@/components/StatusView';
import { colors } from '@/constants/theme';
import { listChannels, type ChannelRecord } from '@/lib/channels';
import { pbErrorMessage } from '@/lib/pbErrors';

function channelLines(channel: ChannelRecord): string[] {
  const lines: string[] = [];
  if (channel.youtube_channel_id) {
    lines.push(`YouTube: ${channel.youtube_channel_id}`);
  }
  if (channel.youtube_playlist_id) {
    lines.push(`Playlist: ${channel.youtube_playlist_id}`);
  }
  if (channel.ig_user) lines.push(`IG: ${channel.ig_user}`);
  if (channel.tt_user) lines.push(`TikTok: ${channel.tt_user}`);
  if (channel.email_google) lines.push(`Google: ${channel.email_google}`);
  return lines;
}

export default function ChannelsScreen() {
  const [channels, setChannels] = useState<ChannelRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listChannels()
      .then((result) => {
        if (!active) return;
        setChannels(result);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) setError(pbErrorMessage(err));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    setIsRefreshing(true);
    setError(null);
    try {
      setChannels(await listChannels());
    } catch (err) {
      setError(pbErrorMessage(err));
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  if (isLoading) {
    return <StatusView kind="loading" title="Carregando canais..." />;
  }

  if (error && channels.length === 0) {
    return (
      <StatusView
        kind="error"
        message={error}
        onRetry={() => {
          void refresh();
        }}
      />
    );
  }

  return (
    <FlatList
      data={channels}
      keyExtractor={(item) => item.id}
      style={styles.list}
      contentContainerStyle={
        channels.length === 0 ? styles.emptyContent : styles.content
      }
      ListHeaderComponent={
        <Text style={styles.note}>
          Canais são somente leitura no app. Credenciais/segredos (*_enc) são
          gerenciados pelo backend e não são exibidos aqui.
        </Text>
      }
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={refresh}
          tintColor={colors.textMuted}
          colors={[colors.primary]}
          progressBackgroundColor={colors.surface}
        />
      }
      ListEmptyComponent={
        <StatusView
          kind="empty"
          title="Nenhum canal"
          message="Os canais cadastrados aparecerão aqui."
        />
      }
      renderItem={({ item }) => {
        const lines = channelLines(item);
        return (
          <View style={styles.row}>
            <Text style={styles.name}>
              {item.display_name || item.name || item.id}
            </Text>
            {item.name && item.display_name ? (
              <Text style={styles.meta}>{item.name}</Text>
            ) : null}
            {lines.map((line) => (
              <Text key={line} style={styles.meta} numberOfLines={1}>
                {line}
              </Text>
            ))}
            <Text style={styles.flags}>
              {[
                item.instagram_official ? 'Instagram oficial' : null,
                item.nostp ? 'sem TikTok' : null,
                item.nostk ? 'sem cookie' : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingBottom: 24,
  },
  emptyContent: {
    flexGrow: 1,
  },
  note: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 16,
    backgroundColor: colors.border,
  },
  row: {
    gap: 4,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  name: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  meta: {
    color: colors.textMuted,
    fontSize: 12,
  },
  flags: {
    color: colors.textFaint,
    fontSize: 11,
    marginTop: 2,
  },
});
