import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatBytes as formatStorageBytes, storageUsage } from '../../services/resortService';
import { updateSettings, useSettings } from '../../services/settingsService';
import { useSyncStatus } from '../../services/syncService';
import { useUpdate } from '../../services/updater';
import { Label, Row } from '../../ui/components';
import { useQuery } from '../../ui/hooks';
import { FONTS, RADIUS, SPACE, usePalette } from '../../ui/theme';

const APPEARANCE_OPTIONS: { value: 'paper' | 'night' | 'system'; label: string }[] = [
  { value: 'paper', label: 'Paper' },
  { value: 'night', label: 'Night' },
  { value: 'system', label: 'System' },
];

export default function SettingsScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const s = useSettings();
  const sync = useSyncStatus();
  const upd = useUpdate();
  const [storageTick, setStorageTick] = useState(0);

  const storage = useQuery(storageUsage, { audioBytes: 0, audioFiles: 0, dbBytes: 0, trashItems: 0 }, [storageTick]);

  useFocusEffect(
    useCallback(() => {
      setStorageTick((n) => n + 1);
    }, []),
  );

  const syncSummary = !sync.configured
    ? 'Not connected'
    : sync.phase === 'error'
      ? 'Sync error, tap for details'
      : sync.phase === 'syncing'
        ? 'Syncing…'
        : sync.phase === 'offline'
          ? 'Offline, will sync when online'
          : (sync.repoLabel ?? 'Connected');

  const digestSummary = s.digestEnabled
    ? `${String(s.digestHour).padStart(2, '0')}:${String(s.digestMinute).padStart(2, '0')}`
    : 'Off';

  const storageSummary = `${formatStorageBytes(storage.audioBytes + storage.dbBytes)}, ${storage.trashItems} in trash`;

  const rows: {
    title: string;
    summary: string;
    summaryDanger?: boolean;
    badge?: string;
    route: string;
  }[] = [
    { title: 'Setup guide', summary: 'First-run walk-through', route: '/welcome' },
    { title: 'Sync', summary: syncSummary, summaryDanger: sync.phase === 'error', route: '/sync' },
    { title: 'AI provider', summary: s.model, route: '/settings/ai' },
    { title: 'Speech', summary: s.whisperModel, route: '/settings/speech' },
    { title: 'Evening digest', summary: digestSummary, route: '/settings/digest' },
    { title: 'AI re-sort', summary: 'Re-classify notes', route: '/settings/resort' },
    { title: 'Storage and backup', summary: storageSummary, route: '/settings/data' },
    {
      title: 'Updates',
      summary: `v${upd.current} (${upd.currentCode})`,
      badge: upd.phase === 'available' ? 'Update available' : undefined,
      route: '/settings/updates',
    },
  ];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: p.bg }}
      contentContainerStyle={{
        paddingTop: insets.top + SPACE[2],
        paddingHorizontal: SPACE[4],
        paddingBottom: insets.bottom + SPACE[12],
      }}
      showsVerticalScrollIndicator={false}
      decelerationRate="normal"
    >
      <Text style={[styles.pageTitle, { color: p.ink }]}>Settings</Text>

      <View style={[styles.section, { borderTopColor: p.line }]}>
        <Label style={styles.sectionTitle}>Appearance</Label>
        <View style={[styles.segmented, { backgroundColor: p.panel, borderColor: p.lineStrong }]}>
          {APPEARANCE_OPTIONS.map((opt) => {
            const active = s.appearance === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => void updateSettings({ appearance: opt.value })}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                style={[styles.segBtn, active && { backgroundColor: p.tally }]}
              >
                <Text style={[styles.segText, { color: active ? p.onTally : p.muted }]}>{opt.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={[styles.listWrap, { borderTopColor: p.line }]}>
        {rows.map((row, idx) => (
          <Row
            key={row.route}
            onPress={() => router.push(row.route as '/welcome')}
            last={idx === rows.length - 1}
            accessibilityLabel={row.title}
          >
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: p.ink }]}>{row.title}</Text>
              <Text style={[styles.rowSummary, { color: row.summaryDanger ? p.danger : p.muted }]} numberOfLines={1}>
                {row.summary}
                {row.badge ? <Text style={[styles.rowBadge, { color: p.ink }]}>, {row.badge}</Text> : null}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={p.faint} />
          </Row>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pageTitle: {
    fontFamily: FONTS.serif,
    fontSize: 30,
    letterSpacing: -0.5,
    marginBottom: SPACE[3],
  },
  section: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: SPACE[4],
    paddingBottom: SPACE[4],
  },
  sectionTitle: {
    marginBottom: SPACE[3],
  },
  segmented: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    padding: 2,
  },
  segBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: RADIUS.xs,
  },
  segText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  listWrap: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  rowText: {
    flex: 1,
    paddingRight: SPACE[3],
    gap: 2,
  },
  rowTitle: {
    fontFamily: FONTS.medium,
    fontSize: 15,
    lineHeight: 20,
  },
  rowSummary: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    lineHeight: 18,
  },
  rowBadge: {
    fontFamily: FONTS.medium,
  },
});
