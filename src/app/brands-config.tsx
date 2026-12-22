import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { StatusView } from '@/components/StatusView';
import { colors } from '@/constants/theme';
import { listBrands, type BrandRecord } from '@/lib/brands';
import { pbErrorMessage } from '@/lib/pbErrors';

function networksLabel(record: BrandRecord): string {
  const nets: string[] = [];
  if (record.publish_youtube) nets.push('YouTube');
  if (record.publish_instagram) nets.push('Instagram');
  if (record.publish_tiktok) nets.push('TikTok');
  return nets.length > 0 ? nets.join(' · ') : 'Sem redes';
}

export default function BrandsConfigScreen() {
  const [items, setItems] = useState<BrandRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listBrands()
      .then((result) => {
        if (!active) return;
        setItems(result);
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
      setItems(await listBrands());
    } catch (err) {
      setError(pbErrorMessage(err));
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  if (isLoading) {
    return <StatusView kind="loading" title="Carregando brands..." />;
  }

  if (error && items.length === 0) {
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
      data={items}
      keyExtractor={(item) => item.id}
      style={styles.list}
      contentContainerStyle={
        items.length === 0 ? styles.emptyContent : styles.content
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
          title="Nenhuma brand configurada"
          message="As configurações da collection brands aparecerão aqui."
        />
      }
      renderItem={({ item }) => (
        <TouchableOpacity
          style={styles.row}
          activeOpacity={0.7}
          onPress={() =>
            router.push({ pathname: '/brand/[id]', params: { id: item.id } })
          }
        >
          <View style={styles.rowText}>
            <View style={styles.titleRow}>
              <Text style={styles.name} numberOfLines={1}>
                {item.brand}
              </Text>
              {item.active ? <View style={styles.activeDot} /> : null}
            </View>
            <Text style={styles.meta} numberOfLines={1}>
              {item.suffix || '—'} · {networksLabel(item)} ·{' '}
              {item.schedule_strategy || 'sem agenda'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
        </TouchableOpacity>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingVertical: 8,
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
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  name: {
    flexShrink: 1,
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  activeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.success,
  },
  meta: {
    color: colors.textMuted,
    fontSize: 12,
  },
});
