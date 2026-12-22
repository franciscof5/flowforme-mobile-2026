import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { StatusView } from '@/components/StatusView';
import { colors } from '@/constants/theme';
import { listVideoAssets, type VideoAsset } from '@/lib/assets';
import {
  getBrand,
  updateBrand,
  type BrandRecord,
} from '@/lib/brands';
import { listChannels, type ChannelRecord } from '@/lib/channels';
import { pbErrorMessage } from '@/lib/pbErrors';
import { listSchedulerDays, type SchedulerDay } from '@/lib/scheduler';

type FieldKind =
  | 'bool'
  | 'text'
  | 'number'
  | 'json'
  | 'channel'
  | 'asset'
  | 'choice';

interface FieldDef {
  key: string;
  label: string;
  kind: FieldKind;
  hint?: string;
  multiline?: boolean;
  choices?: string[];
  assetTypes?: string[];
  orientation?: string;
}

interface SectionDef {
  title: string;
  note?: string;
  fields: FieldDef[];
}

const SECTIONS: SectionDef[] = [
  {
    title: 'Geral',
    fields: [
      { key: 'active', label: 'Ativa', kind: 'bool' },
      { key: 'brand', label: 'Brand', kind: 'text' },
      { key: 'suffix', label: 'Suffix', kind: 'text' },
      { key: 'channel', label: 'Canal', kind: 'channel' },
      {
        key: 'generate_copy_or_move',
        label: 'generate_copy_or_move',
        kind: 'choice',
        choices: ['render', 'copy', 'move'],
      },
      {
        key: 'start_date',
        label: 'start_date',
        kind: 'text',
        hint: 'YYYY-MM-DD ou vazio',
      },
      {
        key: 'end_date',
        label: 'end_date',
        kind: 'text',
        hint: 'YYYY-MM-DD ou vazio',
      },
      { key: 'resolve_svg_input_orientation', label: 'resolve_svg_input_orientation', kind: 'bool' },
      { key: 'vinheta_season', label: 'vinheta_season', kind: 'bool' },
      { key: 'skip_gpt', label: 'skip_gpt', kind: 'bool' },
      { key: 'skip_transcription', label: 'skip_transcription', kind: 'bool' },
    ],
  },
  {
    title: 'Agenda',
    note: 'schedule_strategy usa o formato Nxday-Hh[-Hh...] (ex.: 3xday-9h-15h-20h). A mudança entra em vigor na próxima meia-noite do publisher.',
    fields: [
      {
        key: 'schedule_strategy',
        label: 'schedule_strategy',
        kind: 'text',
        hint: 'Ex.: 1xday-23h',
      },
      { key: 'playlist_id', label: 'playlist_id', kind: 'text' },
      { key: 'vlog_start_hour', label: 'vlog_start_hour', kind: 'number' },
    ],
  },
  {
    title: 'Redes',
    fields: [
      { key: 'publish_youtube', label: 'publish_youtube', kind: 'bool' },
      { key: 'publish_instagram', label: 'publish_instagram', kind: 'bool' },
      { key: 'publish_tiktok', label: 'publish_tiktok', kind: 'bool' },
      { key: 's3_sync', label: 's3_sync', kind: 'bool' },
      {
        key: 'instagram_collabs',
        label: 'instagram_collabs',
        kind: 'json',
        multiline: true,
        hint: 'JSON array, ex.: ["user1","user2"]',
      },
    ],
  },
  {
    title: 'Naming e duração',
    fields: [
      {
        key: 'naming_export_file_name',
        label: 'naming_export_file_name',
        kind: 'text',
        hint: 'template mustache',
      },
      {
        key: 'naming_titulo_final',
        label: 'naming_titulo_final',
        kind: 'text',
        hint: 'template mustache',
      },
      {
        key: 'naming_description',
        label: 'naming_description',
        kind: 'text',
        multiline: true,
        hint: 'template mustache',
      },
      {
        key: 'original_video_duration_min',
        label: 'original_video_duration_min',
        kind: 'number',
      },
      {
        key: 'original_video_duration_max',
        label: 'original_video_duration_max',
        kind: 'number',
      },
      { key: 'cut_off', label: 'cut_off', kind: 'number' },
      { key: 'thumbnail_frame_number', label: 'thumbnail_frame_number', kind: 'number' },
      {
        key: 'palavra_chaves',
        label: 'palavra_chaves',
        kind: 'json',
        multiline: true,
        hint: 'JSON array',
      },
      {
        key: 'required_consistent_meta',
        label: 'required_consistent_meta',
        kind: 'json',
        multiline: true,
        hint: 'JSON array',
      },
      {
        key: 'cleanup',
        label: 'cleanup',
        kind: 'json',
        multiline: true,
      },
      {
        key: 'keep_thumbnails',
        label: 'keep_thumbnails',
        kind: 'json',
        multiline: true,
      },
    ],
  },
  {
    title: 'Assets e vinhetas',
    fields: [
      {
        key: 'svg_16x9',
        label: 'svg_16x9',
        kind: 'asset',
        assetTypes: ['svg_template'],
        orientation: '16x9',
      },
      {
        key: 'svg_9x16',
        label: 'svg_9x16',
        kind: 'asset',
        assetTypes: ['svg_template'],
        orientation: '9x16',
      },
      {
        key: 'overlay_16x9',
        label: 'overlay_16x9',
        kind: 'asset',
        assetTypes: ['video_overlay'],
        orientation: '16x9',
      },
      {
        key: 'overlay_9x16',
        label: 'overlay_9x16',
        kind: 'asset',
        assetTypes: ['video_overlay'],
        orientation: '9x16',
      },
      {
        key: 'music_default',
        label: 'music_default',
        kind: 'asset',
        assetTypes: ['music'],
      },
      {
        key: 'background_music',
        label: 'background_music',
        kind: 'asset',
        assetTypes: ['music'],
      },
      { key: 'background_music_volume', label: 'background_music_volume', kind: 'number' },
      {
        key: 'short_music',
        label: 'short_music',
        kind: 'asset',
        assetTypes: ['music'],
      },
      {
        key: 'music_by_language',
        label: 'music_by_language',
        kind: 'json',
        multiline: true,
        hint: 'JSON objeto idioma → asset_id',
      },
      {
        key: 'vinheta_intro',
        label: 'vinheta_intro',
        kind: 'asset',
        assetTypes: ['brand_video'],
      },
      {
        key: 'vinheta_final',
        label: 'vinheta_final',
        kind: 'asset',
        assetTypes: ['brand_video'],
      },
      {
        key: 'vinheta_out',
        label: 'vinheta_out',
        kind: 'asset',
        assetTypes: ['brand_video'],
      },
      {
        key: 'vlog_intro_sound',
        label: 'vlog_intro_sound',
        kind: 'asset',
        assetTypes: ['brand_video', 'music'],
      },
    ],
  },
];

const ALL_FIELDS = SECTIONS.flatMap((section) => section.fields);

type Draft = Record<string, string | boolean>;

function toDraftValue(kind: FieldKind, value: unknown): string | boolean {
  if (kind === 'bool') return Boolean(value);
  if (kind === 'json') {
    if (value === null || value === undefined) return '';
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return '';
    }
  }
  if (value === null || value === undefined) return '';
  return String(value);
}

function buildDraft(record: BrandRecord): Draft {
  const draft: Draft = {};
  for (const field of ALL_FIELDS) {
    draft[field.key] = toDraftValue(field.kind, record[field.key]);
  }
  return draft;
}

function buildPatch(record: BrandRecord, draft: Draft): Record<string, unknown> {
  const patch: Record<string, unknown> = {};

  for (const field of ALL_FIELDS) {
    const key = field.key;
    const original = record[key];
    const draftValue = draft[key];

    if (field.kind === 'bool') {
      const next = Boolean(draftValue);
      if (next !== Boolean(original)) patch[key] = next;
      continue;
    }

    if (field.kind === 'number') {
      const raw = String(draftValue ?? '').trim();
      const next = raw === '' ? 0 : Number(raw);
      if (!Number.isFinite(next)) {
        throw new Error(`Número inválido em "${field.label}".`);
      }
      const originalNumber =
        typeof original === 'number' ? original : Number(original ?? 0);
      if (next !== originalNumber) patch[key] = next;
      continue;
    }

    if (field.kind === 'json') {
      const raw = String(draftValue ?? '').trim();
      let next: unknown;
      if (raw === '') {
        if (original === null || original === undefined) continue;
        next = Array.isArray(original) ? [] : null;
      } else {
        try {
          next = JSON.parse(raw);
        } catch {
          throw new Error(`JSON inválido em "${field.label}".`);
        }
      }
      if (JSON.stringify(next) !== JSON.stringify(original ?? null)) {
        patch[key] = next;
      }
      continue;
    }

    const next = String(draftValue ?? '');
    const current =
      original === null || original === undefined ? '' : String(original);
    if (next !== current) patch[key] = next;
  }

  return patch;
}

export default function BrandEditorScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';

  const [record, setRecord] = useState<BrandRecord | null>(null);
  const [draft, setDraft] = useState<Draft>({});
  const [channels, setChannels] = useState<ChannelRecord[]>([]);
  const [assets, setAssets] = useState<VideoAsset[]>([]);
  const [days, setDays] = useState<SchedulerDay[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let active = true;
    Promise.all([
      getBrand(id),
      listChannels().catch(() => [] as ChannelRecord[]),
      listVideoAssets().catch(() => [] as VideoAsset[]),
      listSchedulerDays(id).catch(() => [] as SchedulerDay[]),
    ])
      .then(([brand, channelList, assetList, dayList]) => {
        if (!active) return;
        setRecord(brand);
        setDraft(buildDraft(brand));
        setChannels(channelList);
        setAssets(assetList);
        setDays(dayList);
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
  }, [id]);

  const setField = useCallback((key: string, value: string | boolean) => {
    setDraft((current) => ({ ...current, [key]: value }));
  }, []);

  const save = useCallback(async () => {
    if (!record || saving) return;

    let patch: Record<string, unknown>;
    try {
      patch = buildPatch(record, draft);
    } catch (err) {
      Alert.alert(
        'Validação',
        err instanceof Error ? err.message : 'Valores inválidos.',
      );
      return;
    }

    if (Object.keys(patch).length === 0) {
      Alert.alert('Sem alterações', 'Nada foi alterado.');
      return;
    }

    setSaving(true);
    try {
      const updated = await updateBrand(record.id, patch);
      setRecord(updated);
      setDraft(buildDraft(updated));
      const note =
        'schedule_strategy' in patch
          ? '\n\nA nova agenda (schedule_strategy) entra em vigor na próxima meia-noite do publisher.'
          : '';
      Alert.alert('Salvo', `Configuração atualizada.${note}`);
    } catch (err) {
      const friendly = pbErrorMessage(err);
      const detail =
        err instanceof Error && err.message && !friendly.includes(err.message)
          ? `\n${err.message}`
          : '';
      Alert.alert('Erro ao salvar', friendly + detail);
    } finally {
      setSaving(false);
    }
  }, [record, draft, saving]);

  if (isLoading) {
    return <StatusView kind="loading" title="Carregando brand..." />;
  }

  if (error && !record) {
    return <StatusView kind="error" message={error} />;
  }

  if (!record) {
    return (
      <StatusView
        kind="empty"
        title="Brand não encontrada"
        message="O registro não foi encontrado."
      />
    );
  }

  const renderField = (field: FieldDef) => {
    const value = draft[field.key];

    if (field.kind === 'bool') {
      return (
        <View key={field.key} style={styles.switchRow}>
          <Text style={styles.fieldLabel}>{field.label}</Text>
          <Switch
            value={Boolean(value)}
            onValueChange={(next) => setField(field.key, next)}
            trackColor={{ false: colors.surfaceAlt, true: colors.primaryMuted }}
            thumbColor={Boolean(value) ? colors.primary : colors.textFaint}
            ios_backgroundColor={colors.surfaceAlt}
          />
        </View>
      );
    }

    if (field.kind === 'choice' && field.choices) {
      const current = String(value ?? '');
      return (
        <View key={field.key} style={styles.fieldBlock}>
          <Text style={styles.fieldLabel}>{field.label}</Text>
          <View style={styles.chipsWrap}>
            {field.choices.map((option) => {
              const selected = current === option;
              return (
                <TouchableOpacity
                  key={option}
                  style={[styles.chip, selected && styles.chipActive]}
                  onPress={() => setField(field.key, option)}
                >
                  <Text
                    style={[styles.chipLabel, selected && styles.chipLabelActive]}
                  >
                    {option}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      );
    }

    if (field.kind === 'channel') {
      const selectedId = String(value ?? '');
      return (
        <View key={field.key} style={styles.fieldBlock}>
          <Text style={styles.fieldLabel}>{field.label}</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.pickerScroll}
            contentContainerStyle={styles.chipsWrap}
          >
            <TouchableOpacity
              style={[styles.chip, selectedId === '' && styles.chipActive]}
              onPress={() => setField(field.key, '')}
            >
              <Text
                style={[
                  styles.chipLabel,
                  selectedId === '' && styles.chipLabelActive,
                ]}
              >
                —
              </Text>
            </TouchableOpacity>
            {channels.map((channel) => {
              const selected = selectedId === channel.id;
              return (
                <TouchableOpacity
                  key={channel.id}
                  style={[styles.chip, selected && styles.chipActive]}
                  onPress={() => setField(field.key, channel.id)}
                >
                  <Text
                    style={[styles.chipLabel, selected && styles.chipLabelActive]}
                    numberOfLines={1}
                  >
                    {channel.display_name || channel.name || channel.id}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      );
    }

    if (field.kind === 'asset') {
      const selectedId = String(value ?? '');
      const options = assets.filter((asset) => {
        if (
          field.assetTypes &&
          (!asset.type || !field.assetTypes.includes(asset.type))
        ) {
          return false;
        }
        if (
          field.orientation &&
          asset.orientation &&
          asset.orientation !== field.orientation
        ) {
          return false;
        }
        return asset.active !== false || asset.id === selectedId;
      });
      return (
        <View key={field.key} style={styles.fieldBlock}>
          <Text style={styles.fieldLabel}>{field.label}</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.pickerScroll}
            contentContainerStyle={styles.chipsWrap}
          >
            <TouchableOpacity
              style={[styles.chip, selectedId === '' && styles.chipActive]}
              onPress={() => setField(field.key, '')}
            >
              <Text
                style={[
                  styles.chipLabel,
                  selectedId === '' && styles.chipLabelActive,
                ]}
              >
                —
              </Text>
            </TouchableOpacity>
            {options.map((asset) => {
              const selected = selectedId === asset.id;
              return (
                <TouchableOpacity
                  key={asset.id}
                  style={[styles.chip, selected && styles.chipActive]}
                  onPress={() => setField(field.key, asset.id)}
                >
                  <Text
                    style={[styles.chipLabel, selected && styles.chipLabelActive]}
                    numberOfLines={1}
                  >
                    {asset.name || asset.id}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      );
    }

    return (
      <View key={field.key} style={styles.fieldBlock}>
        <Text style={styles.fieldLabel}>{field.label}</Text>
        <TextInput
          style={[styles.input, field.multiline && styles.inputMultiline]}
          value={String(value ?? '')}
          onChangeText={(text) => setField(field.key, text)}
          multiline={Boolean(field.multiline)}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType={field.kind === 'number' ? 'numeric' : 'default'}
          placeholder={field.hint ?? ''}
          placeholderTextColor={colors.textFaint}
        />
        {field.hint && field.kind !== 'number' ? (
          <Text style={styles.hint}>{field.hint}</Text>
        ) : null}
      </View>
    );
  };

  const renderDays = () => (
    <View style={styles.daysBox}>
      <Text style={styles.daysTitle}>Agenda gerada (somente leitura)</Text>
      {days.length === 0 ? (
        <Text style={styles.hint}>
          Nenhum dia agendado pelo publisher ainda.
        </Text>
      ) : (
        days.slice(0, 14).map((day) => {
          const slots = Array.isArray(day.slots) ? day.slots : [];
          return (
            <View key={day.id} style={styles.dayRow}>
              <Text style={styles.dayDate}>{day.date}</Text>
              <Text style={styles.dayMeta} numberOfLines={2}>
                {day.timezone ? `${day.timezone} · ` : ''}
                {day.strategy ?? ''}
              </Text>
              {slots.map((slot, index) => (
                <Text
                  key={`${day.id}-${slot.publication_id ?? index}`}
                  style={styles.hint}
                  numberOfLines={2}
                >
                  {slot.time ?? '--:--'} · {slot.title ?? slot.publication_id ?? ''}
                </Text>
              ))}
            </View>
          );
        })
      )}
    </View>
  );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {record.brand}
            {record.suffix}
          </Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {record.id}
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.saveButton, saving && styles.disabled]}
          disabled={saving}
          onPress={() => {
            void save();
          }}
        >
          <Ionicons name="save-outline" size={16} color={colors.primary} />
          <Text style={styles.saveLabel}>{saving ? 'Salvando...' : 'Salvar'}</Text>
        </TouchableOpacity>
      </View>

      {SECTIONS.map((section) => (
        <View key={section.title} style={styles.section}>
          <Text style={styles.sectionTitle}>{section.title}</Text>
          {section.note ? (
            <Text style={styles.sectionNote}>{section.note}</Text>
          ) : null}
          {section.fields.map(renderField)}
          {section.title === 'Agenda' ? renderDays() : null}
        </View>
      ))}

      <TouchableOpacity
        style={[styles.saveButtonWide, saving && styles.disabled]}
        disabled={saving}
        onPress={() => {
          void save();
        }}
      >
        <Ionicons name="save-outline" size={18} color={colors.primary} />
        <Text style={styles.saveLabel}>
          {saving ? 'Salvando...' : 'Salvar alterações'}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: 16,
    paddingBottom: 48,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 8,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  headerTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
  },
  headerSubtitle: {
    color: colors.textFaint,
    fontSize: 11,
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.primaryMuted,
  },
  saveButtonWide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: colors.primaryMuted,
  },
  saveLabel: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.5,
  },
  section: {
    marginTop: 18,
    gap: 10,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    paddingBottom: 6,
  },
  sectionNote: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  fieldBlock: {
    gap: 6,
  },
  fieldLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 2,
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 14,
  },
  inputMultiline: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  hint: {
    color: colors.textFaint,
    fontSize: 11,
    lineHeight: 15,
  },
  chipsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pickerScroll: {
    flexGrow: 0,
    flexShrink: 0,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    maxWidth: 220,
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
  daysBox: {
    marginTop: 4,
    padding: 12,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    gap: 6,
  },
  daysTitle: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
  },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  dayDate: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
    width: 88,
  },
  dayMeta: {
    flex: 1,
    color: colors.textMuted,
    fontSize: 11,
  },
});
