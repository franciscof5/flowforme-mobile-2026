import { Ionicons } from '@expo/vector-icons';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { colors } from '@/constants/theme';
import { formatBytes, formatDate, formatDuration } from '@/lib/format';
import type { VideoObject } from '@/types/video';

export type VideoBadgeTone = 'success' | 'warning' | 'danger' | 'muted';

export interface VideoBadge {
  label: string;
  tone: VideoBadgeTone;
}

export interface VideoRowAction {
  label: string;
  busy?: boolean;
  onPress: () => void;
}

interface VideoListItemProps {
  video: VideoObject;
  displayName?: string;
  sourceDate?: string | null;
  showEditedBadge?: boolean;
  badges?: VideoBadge[];
  action?: VideoRowAction;
  onPress: (video: VideoObject) => void;
}

const BADGE_TONES: Record<
  VideoBadgeTone,
  { backgroundColor: string; borderColor: string; color: string }
> = {
  success: {
    backgroundColor: 'rgba(74, 222, 128, 0.14)',
    borderColor: 'rgba(74, 222, 128, 0.5)',
    color: colors.success,
  },
  warning: {
    backgroundColor: 'rgba(251, 191, 36, 0.14)',
    borderColor: 'rgba(251, 191, 36, 0.5)',
    color: colors.warning,
  },
  danger: {
    backgroundColor: 'rgba(255, 107, 107, 0.14)',
    borderColor: 'rgba(255, 107, 107, 0.5)',
    color: colors.danger,
  },
  muted: {
    backgroundColor: colors.surfaceAlt,
    borderColor: colors.border,
    color: colors.textMuted,
  },
};

const IMAGE_EXTENSION = /\.(jpe?g|png|gif|webp|bmp|heic|heif)$/i;

export function VideoListItem({
  video,
  displayName,
  sourceDate,
  showEditedBadge,
  badges,
  action,
  onPress,
}: VideoListItemProps) {
  const isImage = IMAGE_EXTENSION.test(video.name);
  const isVerticalThumb = video.thumbnailOrientation === '9x16';
  const thumbnailSource = video.thumbnailUrl
    ? { uri: video.thumbnailUrl }
    : isImage
      ? { uri: video.url }
      : null;

  return (
    <TouchableOpacity
      style={styles.row}
      activeOpacity={0.7}
      onPress={() => onPress(video)}
    >
      <View style={[styles.thumbnail, isVerticalThumb && styles.thumbnailVertical]}>
        {!thumbnailSource ? (
          <Ionicons name="videocam" size={22} color={colors.textFaint} />
        ) : null}
        {thumbnailSource ? (
          <Image source={thumbnailSource} style={StyleSheet.absoluteFill} />
        ) : null}
        {video.durationMs != null ? (
          <View style={styles.durationBadge}>
            <Text style={styles.durationLabel}>
              {formatDuration(video.durationMs)}
            </Text>
          </View>
        ) : null}
        <View style={styles.playBadge}>
          <Ionicons name="play" size={12} color={colors.text} />
        </View>
      </View>

      <View style={styles.info}>
        <View style={styles.titleRow}>
          <Text style={styles.name} numberOfLines={2}>
            {displayName || video.name}
          </Text>
          {showEditedBadge ? (
            <View style={styles.badge}>
              <Text style={styles.badgeLabel}>Editado</Text>
            </View>
          ) : null}
        </View>

        <Text style={styles.meta} numberOfLines={1}>
          {formatDate(sourceDate || video.lastModified)} · {formatBytes(video.size)}
          {video.durationMs != null
            ? ` · ${formatDuration(video.durationMs)}`
            : ''}
        </Text>

        {badges && badges.length > 0 ? (
          <View style={styles.badgeRow}>
            {badges.map((item) => {
              const tone = BADGE_TONES[item.tone];
              return (
                <View
                  key={item.label}
                  style={[
                    styles.badge,
                    {
                      backgroundColor: tone.backgroundColor,
                      borderColor: tone.borderColor,
                    },
                  ]}
                >
                  <Text style={[styles.badgeLabel, { color: tone.color }]}>
                    {item.label}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}
      </View>

      {action ? (
        <TouchableOpacity
          style={[styles.actionButton, action.busy && styles.actionBusy]}
          activeOpacity={0.85}
          disabled={action.busy}
          onPress={action.onPress}
        >
          <Text style={styles.actionLabel}>
            {action.busy ? '...' : action.label}
          </Text>
        </TouchableOpacity>
      ) : (
        <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.background,
  },
  thumbnail: {
    width: 96,
    height: 56,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbnailVertical: {
    width: 54,
    height: 96,
  },
  playBadge: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
  },
  durationBadge: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: colors.overlay,
  },
  durationLabel: {
    color: colors.text,
    fontSize: 10,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  info: {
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
    fontWeight: '600',
  },
  meta: {
    color: colors.textMuted,
    fontSize: 12,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 2,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(74, 222, 128, 0.14)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(74, 222, 128, 0.5)',
  },
  badgeLabel: {
    color: colors.success,
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  actionButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.primaryMuted,
  },
  actionBusy: {
    opacity: 0.5,
  },
  actionLabel: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
});
