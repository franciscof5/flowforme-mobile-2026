import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { listBrandFiles, listBrandFolders } from '@/b2/brands';
import { StatusView } from '@/components/StatusView';
import {
  VideoListItem,
  type VideoBadge,
} from '@/components/VideoListItem';
import { colors } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import { pbErrorMessage } from '@/lib/pbErrors';
import {
  fetchPublicationMap,
  requeueNetworks,
  type PublicationSummary,
} from '@/lib/publications';
import type { VideoObject } from '@/types/video';

function messageFrom(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Não foi possível carregar os brands.';
}

function shortDate(iso: string | null): string {
  if (!iso) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return match ? `${match[3]}/${match[2]}` : '';
}

const NETWORK_SHORT: Record<string, string> = {
  youtube: 'YT',
  instagram: 'IG',
  tiktok: 'TT',
};

function badgesFor(summary: PublicationSummary | undefined): VideoBadge[] {
  if (!summary) return [];
  const badges: VideoBadge[] = [];
  for (const state of summary.networks) {
    const short = NETWORK_SHORT[state.network] ?? state.network;
    if (state.status === 'published') {
      const date = shortDate(state.publishedAt);
      badges.push({
        label: date ? `${short} ${date}` : `${short} ok`,
        tone: 'success',
      });
    } else if (state.status === 'publishing') {
      badges.push({ label: `${short} publicando`, tone: 'warning' });
    } else if (state.status === 'failed') {
      badges.push({ label: `${short} falhou`, tone: 'danger' });
    } else if (state.status === 'needs_review') {
      badges.push({ label: `${short} revisar`, tone: 'danger' });
    } else if (state.status === 'pending') {
      badges.push({ label: `${short} pendente`, tone: 'muted' });
    } else {
      badges.push({ label: `${short} ${state.status}`, tone: 'muted' });
    }
  }
  return badges;
}

function summaryForVideo(
  video: VideoObject,
  brand: string | null,
  publications: Map<string, PublicationSummary>,
): PublicationSummary | undefined {
  return (
    publications.get(video.key) ??
    (brand ? publications.get(`exports/${brand}/${video.name}`) : undefined)
  );
}

function sourceDateFromName(name: string): string {
  const match = /(\d{4}-\d{2}-\d{2})/.exec(name);
  return match ? match[1] : '';
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function friendlyTitle(raw: string, brand: string | null): string {
  const cleaned = raw
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/_(short|full|full_horizontal|full_vertical)$/i, '')
    .trim();
  const dateIso = sourceDateFromName(cleaned);
  const parts = cleaned
    .split(/\s+-\s+/)
    .map((part) => part.replace(/^[-\s]+|[-\s]+$/g, '').trim())
    .filter(Boolean);
  const brandNorm = normalizeText((brand ?? '').replace(/_/g, ' '));
  if (parts.length > 1 && normalizeText(parts[0]) === brandNorm) parts.shift();
  const meaningful = parts.filter(
    (part) =>
      part !== dateIso &&
      !/^[a-z]{2}$/i.test(part),
  );
  if (meaningful.length > 0) return meaningful.join(' · ');
  if (dateIso) return `Vídeo ${dateIso.split('-').reverse().join('/')}`;
  return cleaned;
}

/** Mesma ordem do flowforme_publisher: source_date, created (ascendente). */
function sortFilesByPublisher(
  files: VideoObject[],
  brand: string | null,
  publications: Map<string, PublicationSummary>,
): VideoObject[] {
  return [...files].sort((a, b) => {
    const sa = summaryForVideo(a, brand, publications);
    const sb = summaryForVideo(b, brand, publications);
    const aSource = sa?.sourceDate || sourceDateFromName(a.name);
    const bSource = sb?.sourceDate || sourceDateFromName(b.name);
    if (aSource !== bSource) return aSource.localeCompare(bSource);
    const aCreated = sa?.created || '';
    const bCreated = sb?.created || '';
    if (aCreated !== bCreated) return aCreated.localeCompare(bCreated);
    return a.name.localeCompare(b.name);
  });
}

interface LoadedData {
  folders: string[];
  pubMap: Map<string, PublicationSummary>;
}

export default function BrandsScreen() {
  const { user } = useAuth();
  const bucket = user?.bucket;

  const [brands, setBrands] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [files, setFiles] = useState<VideoObject[]>([]);
  const [publications, setPublications] = useState<
    Map<string, PublicationSummary>
  >(new Map());
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingFiles, setIsLoadingFiles] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadAll = useCallback(async (): Promise<LoadedData | null> => {
    if (!bucket) return null;
    const [folders, pubMap] = await Promise.all([
      listBrandFolders(bucket),
      fetchPublicationMap().catch(() => new Map<string, PublicationSummary>()),
    ]);
    return { folders, pubMap };
  }, [bucket]);

  useEffect(() => {
    if (!bucket) return;
    let active = true;

    loadAll()
      .then((data) => {
        if (!active || !data) return;
        setBrands(data.folders);
        setPublications(data.pubMap);
        setError(null);
        if (data.folders.length === 0) {
          setSelected(null);
          setFiles([]);
          setIsLoadingFiles(false);
        } else {
          setSelected((current) =>
            current && data.folders.includes(current)
              ? current
              : data.folders[0],
          );
        }
        setIsLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(messageFrom(err));
        setIsLoading(false);
        setIsLoadingFiles(false);
      });

    return () => {
      active = false;
    };
  }, [bucket, loadAll]);

  useEffect(() => {
    if (!bucket || !selected) return;
    let active = true;

    listBrandFiles(bucket, selected)
      .then((result) => {
        if (!active) return;
        setFiles(result);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) setError(messageFrom(err));
      })
      .finally(() => {
        if (active) setIsLoadingFiles(false);
      });

    return () => {
      active = false;
    };
  }, [bucket, selected]);

  const selectBrand = useCallback(
    (brand: string) => {
      if (brand === selected) return;
      setIsLoadingFiles(true);
      setFiles([]);
      setSelected(brand);
    },
    [selected],
  );

  const refresh = useCallback(async () => {
    if (!bucket) return;
    setIsRefreshing(true);
    setError(null);
    try {
      const data = await loadAll();
      if (!data) return;
      setBrands(data.folders);
      setPublications(data.pubMap);
      const next =
        selected && data.folders.includes(selected)
          ? selected
          : data.folders[0] ?? null;
      setSelected(next);
      if (next) {
        setFiles(await listBrandFiles(bucket, next));
      } else {
        setFiles([]);
      }
    } catch (err) {
      setError(messageFrom(err));
    } finally {
      setIsRefreshing(false);
    }
  }, [bucket, loadAll, selected]);

  const openPlayer = useCallback((video: VideoObject) => {
    router.push({
      pathname: '/player',
      params: { url: video.url, title: video.name },
    });
  }, []);

  const handlePublish = useCallback(
    async (summary: PublicationSummary) => {
      const retryable = summary.networks
        .filter((n) => n.status === 'failed' || n.status === 'needs_review')
        .map((n) => n.network);
      if (retryable.length === 0) {
        Alert.alert(
          'Publicação',
          'Já está na fila de publicação. O publisher publica conforme a agenda (schedule_strategy).',
        );
        return;
      }
      if (busyId) return;
      setBusyId(summary.id);
      try {
        await requeueNetworks(summary.id, retryable);
        setPublications(await fetchPublicationMap());
        const names = retryable.map((n) => NETWORK_SHORT[n] ?? n).join(', ');
        Alert.alert(
          'Publicação',
          `Reenviado para a fila: ${names}. O publisher publica conforme a agenda (schedule_strategy).`,
        );
      } catch (err) {
        Alert.alert('Erro ao publicar', pbErrorMessage(err));
      } finally {
        setBusyId(null);
      }
    },
    [busyId],
  );

  const sortedFiles = useMemo(
    () => sortFilesByPublisher(files, selected, publications),
    [files, selected, publications],
  );

  if (isLoading) {
    return <StatusView kind="loading" title="Carregando brands..." />;
  }

  if (error && brands.length === 0) {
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
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.brandScroll}
        contentContainerStyle={styles.brandRow}
      >
        {brands.map((brand) => {
          const active = brand === selected;
          return (
            <TouchableOpacity
              key={brand}
              style={[styles.brandChip, active && styles.brandChipActive]}
              activeOpacity={0.85}
              onPress={() => selectBrand(brand)}
            >
              <Text
                style={[
                  styles.brandChipLabel,
                  active && styles.brandChipLabelActive,
                ]}
              >
                {brand}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {isLoadingFiles && files.length === 0 ? (
        <StatusView kind="loading" title="Carregando arquivos..." />
      ) : (
        <FlatList
          data={sortedFiles}
          keyExtractor={(item) => item.key}
          renderItem={({ item }) => {
            const summary = summaryForVideo(item, selected, publications);
            const allPublished = Boolean(
              summary &&
                summary.networks.length > 0 &&
                summary.networks.every((n) => n.status === 'published'),
            );
            const anyPublishing = Boolean(
              summary?.networks.some((n) => n.status === 'publishing'),
            );
            const action =
              summary && !allPublished && !anyPublishing
                ? {
                    label: 'Publicar',
                    busy: busyId === summary.id,
                    onPress: () => {
                      void handlePublish(summary);
                    },
                  }
                : undefined;
            const displaySource = summary?.title || item.name;
            return (
              <VideoListItem
                video={item}
                displayName={friendlyTitle(displaySource, selected)}
                sourceDate={summary?.sourceDate ? summary.sourceDate.replace(' ', 'T') : null}
                badges={badgesFor(summary)}
                action={action}
                onPress={openPlayer}
              />
            );
          }}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          style={styles.list}
          contentContainerStyle={
            files.length === 0 ? styles.emptyContent : styles.content
          }
          ListHeaderComponent={
            files.length > 0 ? (
              <Text style={styles.counter}>
                {files.length} {files.length === 1 ? 'arquivo' : 'arquivos'} ·{' '}
                {selected}
              </Text>
            ) : null
          }
          ListEmptyComponent={
            <StatusView
              kind="empty"
              title={
                brands.length === 0
                  ? 'Nenhum brand encontrado'
                  : 'Nenhum arquivo neste brand'
              }
              message={
                brands.length === 0
                  ? 'As pastas exports/<brand> do B2 aparecerão aqui.'
                  : `Nada em exports/${selected ?? ''}/ ainda.`
              }
            />
          }
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={refresh}
              tintColor={colors.textMuted}
              colors={[colors.primary]}
              progressBackgroundColor={colors.surface}
            />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  brandScroll: {
    flexGrow: 0,
    flexShrink: 0,
  },
  brandRow: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  brandChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  brandChipActive: {
    backgroundColor: colors.primaryMuted,
    borderColor: colors.primary,
  },
  brandChipLabel: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  brandChipLabelActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  list: {
    flex: 1,
  },
  content: {
    paddingBottom: 24,
  },
  emptyContent: {
    flexGrow: 1,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 124,
    backgroundColor: colors.border,
  },
  counter: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 8,
  },
});
