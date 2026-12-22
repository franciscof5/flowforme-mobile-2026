import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { StatusView } from '@/components/StatusView';
import { colors } from '@/constants/theme';
import {
  ASSET_TYPES,
  listVideoAssets,
  type VideoAsset,
} from '@/lib/assets';
import { pbErrorMessage } from '@/lib/pbErrors';

function assetMeta(asset: VideoAsset): string {
  const parts: string[] = [];
  if (asset.type) parts.push(asset.type);
  if (asset.orientation) parts.push(asset.orientation);
  if (asset.kind) parts.push(asset.kind);
  if (typeof asset.duration_seconds === 'number' && asset.duration_seconds > 0) {
    parts.push(`${Math.round(asset.duration_seconds)}s`);
  }
  parts.push(asset.owner ? 'meu' : 'universal');
  return parts.join(' · ');
}

export default function AssetsScreen() {
  const [assets, setAssets] = useState<VideoAsset[]>([]);
  const [typeFilter, setTypeFilter] = useState<string | null>(null);
  const [activeOnly, setActiveOnly] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listVideoAssets()
      .then((result) => {
        if (!active) return;
        setAssets(result);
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
      setAssets(await listVideoAssets());
    } catch (err) {
      setError(pbErrorMessage(err));
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  const filtered = useMemo(
    () =>
      assets.filter(
        (asset) =>
          (typeFilter === null || asset.type === typeFilter) &&
          (!activeOnly || asset.active !== false),
      ),
    [assets, typeFilter, activeOnly],
  );

  if (isLoading) {
    return <StatusView kind="loading" title="Carregando assets..." />;
  }

  if (error && assets.length === 0) {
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
        style={styles.filterScroll}
        contentContainerStyle={styles.filterRow}
      >
        <TouchableOpacity
          style={[styles.chip, typeFilter === null && styles.chipActive]}
          onPress={() => setTypeFilter(null)}
        >
          <Text
            style={[
              styles.chipLabel,
              typeFilter === null && styles.chipLabelActive,
            ]}
          >
            Todos
          </Text>
        </TouchableOpacity>
        {ASSET_TYPES.map((type) => {
          const selected = typeFilter === type;
          return (
            <TouchableOpacity
              key={type}
              style={[styles.chip, selected && styles.chipActive]}
              onPress={() => setTypeFilter(type)}
            >
              <Text
                style={[styles.chipLabel, selected && styles.chipLabelActive]}
              >
                {type}
              </Text>
            </TouchableOpacity>
          );
        })}
        <TouchableOpacity
          style={[styles.chip, activeOnly && styles.chipActive]}
          onPress={() => setActiveOnly((value) => !value)}
        >
          <Text
            style={[styles.chipLabel, activeOnly && styles.chipLabelActive]}
          >
            Só ativos
          </Text>
        </TouchableOpacity>
      </ScrollView>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        style={styles.list}
        contentContainerStyle={
          filtered.length === 0 ? styles.emptyContent : styles.content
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
            title="Nenhum asset"
            message="Nada na biblioteca com esses filtros."
          />
        }
        renderItem={({ item }) => (
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.name} numberOfLines={1}>
                {item.name || item.id}
              </Text>
              <Text style={styles.meta} numberOfLines={1}>
                {assetMeta(item)}
              </Text>
            </View>
            {item.active !== false ? (
              <View style={styles.activeDot} />
            ) : (
              <Text style={styles.inactive}>inativo</Text>
            )}
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  filterScroll: {
    flexGrow: 0,
    flexShrink: 0,
  },
  filterRow: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.primaryMuted,
    borderColor: colors.primary,
  },
  chipLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  chipLabelActive: {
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
    marginLeft: 16,
    backgroundColor: colors.border,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  rowText: {
    flex: 1,
    gap: 4,
  },
  name: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  meta: {
    color: colors.textMuted,
    fontSize: 12,
  },
  activeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.success,
  },
  inactive: {
    color: colors.textFaint,
    fontSize: 11,
  },
});
