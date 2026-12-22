import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { isB2Configured } from '@/config/b2';
import { STORAGE_KEYS } from '@/constants/config';
import { colors } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import {
  loadBackgroundEnabled,
  loadBackgroundLastRun,
  loadSyncSince,
  saveSyncSince,
} from '@/dcim/settings';
import type { SyncState } from '@/dcim/sync';
import { setDcimBackgroundEnabled } from '@/dcim/backgroundTask';
import { useDcimSync } from '@/hooks/useDcimSync';

const SINCE_PRESETS: { label: string; days: number | null }[] = [
  { label: '1 dia', days: 1 },
  { label: '1 semana', days: 7 },
  { label: '1 mês', days: 30 },
  { label: 'Tudo', days: null },
];

function formatDate(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
}

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

function formatDateTime(ms: number): string {
  const date = new Date(ms);
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}/${month} ${hours}:${minutes}`;
}

function backupSummary(state: SyncState): { title: string; subtitle: string } {
  if (state.running) {
    if (state.phase === 'permission') {
      return {
        title: 'Solicitando permissão...',
        subtitle: 'Autorize o acesso à galeria.',
      };
    }
    if (state.phase === 'scanning') {
      return {
        title: 'Varrendo DCIM/Camera...',
        subtitle: 'Procurando fotos e vídeos.',
      };
    }
    const processed = Math.min(state.uploaded + state.failed + 1, state.total);
    return {
      title: `Enviando ${processed}/${state.total}`,
      subtitle: `${state.progress}% · ${state.currentName ?? ''}`,
    };
  }

  if (state.phase === 'done') {
    return {
      title: 'Backup concluído',
      subtitle: `${state.uploaded} enviados · ${state.failed} falhas · ${state.skipped} já sincronizados`,
    };
  }

  if (state.phase === 'error') {
    return {
      title: 'Backup com erro',
      subtitle: state.lastError ?? 'Tente novamente.',
    };
  }

  if (state.phase === 'disabled') {
    return {
      title: 'Backup desativado',
      subtitle: state.lastError ?? 'Ative em .env.local.',
    };
  }

  if (state.phase === 'paused') {
    return {
      title: 'Backup pausado',
      subtitle: 'Toque em Sincronizar para retomar.',
    };
  }

  return {
    title: 'Backup DCIM → B2',
    subtitle: 'Toque em Sincronizar para enviar suas fotos e vídeos.',
  };
}

export default function SettingsScreen() {
  const { user, signOut } = useAuth();
  const { state: syncState, start: startSync, cancel: cancelSync } =
    useDcimSync(user);
  const [wifiOnly, setWifiOnly] = useState(false);
  const [sinceDate, setSinceDate] = useState<Date | null>(null);
  const [bgEnabled, setBgEnabled] = useState(true);
  const [bgLastRun, setBgLastRun] = useState<number | null>(null);

  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  const backup = backupSummary(syncState);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEYS.wifiOnly).then((value) => {
      if (active) setWifiOnly(value === 'true');
    });
    loadSyncSince().then((value) => {
      if (active) setSinceDate(value ? new Date(value) : null);
    });
    loadBackgroundEnabled().then((value) => {
      if (active) setBgEnabled(value);
    });
    loadBackgroundLastRun().then((value) => {
      if (active) setBgLastRun(value);
    });
    return () => {
      active = false;
    };
  }, []);

  function handleWifiToggle(value: boolean) {
    setWifiOnly(value);
    void AsyncStorage.setItem(STORAGE_KEYS.wifiOnly, value ? 'true' : 'false');
  }

  async function commitSince(date: Date | null, sync: boolean) {
    setSinceDate(date);
    await saveSyncSince(date ? date.getTime() : null);
    if (sync) void startSync();
  }

  function handlePreset(days: number | null) {
    if (days == null) {
      void commitSince(null, false);
      return;
    }
    void commitSince(daysAgo(days), true);
  }

  async function toggleBackground() {
    const next = !bgEnabled;
    setBgEnabled(next);
    const result = await setDcimBackgroundEnabled(next);
    if (!result.ok) {
      setBgEnabled(!next);
      Alert.alert(
        'Sync em background',
        result.message ?? 'Não foi possível alterar.',
      );
    }
  }

  function handleLogout() {
    Alert.alert('Sair da conta', 'Deseja realmente sair?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Sair',
        style: 'destructive',
        onPress: () => {
          void signOut();
        },
      },
    ]);
  }

  const initial = (user?.username ?? '?').charAt(0).toUpperCase();

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.sectionLabel}>Conta</Text>
      <View style={styles.card}>
        <View style={styles.avatar}>
          <Text style={styles.avatarLabel}>{initial}</Text>
        </View>
        <View style={styles.accountInfo}>
          <Text style={styles.username}>{user?.username ?? 'Desconhecido'}</Text>
          <Text style={styles.bucket}>Bucket: {user?.bucket ?? '—'}</Text>
        </View>
      </View>

      <Text style={styles.sectionLabel}>Preferências</Text>
      <View style={styles.card}>
        <View style={styles.rowIcon}>
          <Ionicons name="wifi" size={18} color={colors.primary} />
        </View>
        <View style={styles.rowText}>
          <Text style={styles.rowTitle}>Somente Wi-Fi</Text>
          <Text style={styles.rowSubtitle}>
            Ainda sem efeito nesta versão.
          </Text>
        </View>
        <Switch
          value={wifiOnly}
          onValueChange={handleWifiToggle}
          trackColor={{ false: colors.surfaceAlt, true: colors.primaryMuted }}
          thumbColor={wifiOnly ? colors.primary : colors.textFaint}
          ios_backgroundColor={colors.surfaceAlt}
        />
      </View>

      <Text style={styles.sectionLabel}>Backup</Text>
      <View style={styles.card}>
        <View style={styles.rowIcon}>
          <Ionicons name="cloud-upload-outline" size={18} color={colors.primary} />
        </View>
        <View style={styles.rowText}>
          <Text style={styles.rowTitle}>{backup.title}</Text>
          <Text style={styles.rowSubtitle} numberOfLines={2}>
            {!isB2Configured()
              ? 'B2 não configurado (verifique o .env.local).'
              : backup.subtitle}
          </Text>
        </View>
        {syncState.running ? (
          <TouchableOpacity
            style={[styles.syncButton, styles.stopButton]}
            activeOpacity={0.85}
            onPress={cancelSync}
          >
            <Text style={styles.stopButtonLabel}>Parar</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[
              styles.syncButton,
              (!isB2Configured() || !user) && styles.disabled,
            ]}
            activeOpacity={0.85}
            disabled={!isB2Configured() || !user}
            onPress={() => {
              void startSync();
            }}
          >
            <Text style={styles.syncButtonLabel}>Sincronizar</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.card}>
        <View style={styles.rowIcon}>
          <Ionicons name="calendar-outline" size={18} color={colors.primary} />
        </View>
        <View style={styles.rowText}>
          <Text style={styles.rowTitle}>Sincronizar a partir de</Text>
          <Text style={styles.rowSubtitle}>
            {sinceDate ? formatDate(sinceDate) : 'Tudo (sem limite de data)'}
          </Text>
        </View>
      </View>

      <View style={styles.presetRow}>
        {SINCE_PRESETS.map((preset) => (
          <TouchableOpacity
            key={preset.label}
            style={styles.preset}
            activeOpacity={0.85}
            onPress={() => handlePreset(preset.days)}
          >
            <Text style={styles.presetLabel}>{preset.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity
        style={[styles.bgButton, bgEnabled ? styles.bgOn : styles.bgOff]}
        activeOpacity={0.85}
        onPress={() => {
          void toggleBackground();
        }}
      >
        <Ionicons
          name={bgEnabled ? 'cloud-done-outline' : 'cloud-offline-outline'}
          size={18}
          color={bgEnabled ? colors.success : colors.primary}
        />
        <Text
          style={[
            styles.bgLabel,
            bgEnabled ? styles.bgOnLabel : styles.bgOffLabel,
          ]}
        >
          {bgEnabled ? 'Desligar sync' : 'Ligar sync'}
        </Text>
      </TouchableOpacity>

      <Text style={styles.bgHint}>
        {bgLastRun
          ? `Última execução em background: ${formatDateTime(bgLastRun)}`
          : 'Ainda não executou em background.'}
      </Text>

      <Text style={styles.sectionLabel}>Gestão</Text>
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.8}
        onPress={() => router.push('/brands-config')}
      >
        <View style={styles.rowIcon}>
          <Ionicons name="pricetag-outline" size={18} color={colors.primary} />
        </View>
        <View style={styles.rowText}>
          <Text style={styles.rowTitle}>Brands</Text>
          <Text style={styles.rowSubtitle}>
            Editar configurações das brands (redes, agenda, naming, assets)
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.card, styles.cardSpaced]}
        activeOpacity={0.8}
        onPress={() => router.push('/assets')}
      >
        <View style={styles.rowIcon}>
          <Ionicons name="folder-open-outline" size={18} color={colors.primary} />
        </View>
        <View style={styles.rowText}>
          <Text style={styles.rowTitle}>Biblioteca de assets</Text>
          <Text style={styles.rowSubtitle}>
            SVGs, overlays, músicas e vinhetas
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.card, styles.cardSpaced]}
        activeOpacity={0.8}
        onPress={() => router.push('/channels')}
      >
        <View style={styles.rowIcon}>
          <Ionicons name="tv-outline" size={18} color={colors.primary} />
        </View>
        <View style={styles.rowText}>
          <Text style={styles.rowTitle}>Canais</Text>
          <Text style={styles.rowSubtitle}>Contas e canais disponíveis</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
      </TouchableOpacity>

      <Text style={styles.sectionLabel}>Sessão</Text>
      <TouchableOpacity
        style={styles.logoutButton}
        activeOpacity={0.85}
        onPress={handleLogout}
      >
        <Ionicons name="log-out-outline" size={20} color={colors.danger} />
        <Text style={styles.logoutLabel}>Sair da conta</Text>
      </TouchableOpacity>

      <View style={styles.footer}>
        <Text style={styles.footerText}>FlowForMe</Text>
        <Text style={styles.footerText}>Versão {appVersion}</Text>
      </View>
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
    paddingBottom: 40,
  },
  sectionLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: 16,
    marginBottom: 8,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  cardSpaced: {
    marginTop: 10,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLabel: {
    color: colors.primary,
    fontSize: 20,
    fontWeight: '800',
  },
  accountInfo: {
    flex: 1,
    gap: 2,
  },
  username: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  bucket: {
    color: colors.textMuted,
    fontSize: 13,
  },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  rowSubtitle: {
    color: colors.textMuted,
    fontSize: 12,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 15,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 107, 107, 0.1)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 107, 107, 0.4)',
  },
  logoutLabel: {
    color: colors.danger,
    fontSize: 15,
    fontWeight: '700',
  },
  syncButton: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: colors.primaryMuted,
  },
  syncButtonLabel: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  stopButton: {
    backgroundColor: 'rgba(255, 107, 107, 0.16)',
  },
  stopButtonLabel: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '700',
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  preset: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  presetLabel: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  bgButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  bgOn: {
    backgroundColor: 'rgba(74, 222, 128, 0.14)',
    borderColor: 'rgba(74, 222, 128, 0.5)',
  },
  bgOff: {
    backgroundColor: colors.primaryMuted,
    borderColor: colors.primary,
  },
  bgLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  bgOnLabel: {
    color: colors.success,
  },
  bgOffLabel: {
    color: colors.primary,
  },
  bgHint: {
    color: colors.textMuted,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 8,
  },
  disabled: {
    opacity: 0.4,
  },
  footer: {
    alignItems: 'center',
    gap: 2,
    marginTop: 32,
  },
  footerText: {
    color: colors.textFaint,
    fontSize: 12,
  },
});
