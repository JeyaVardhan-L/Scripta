import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { exportBackup, importBackupFromPicker } from '../../services/backupService';
import { deleteTranscribedAudio, formatBytes as formatStorageBytes, storageUsage } from '../../services/resortService';
import { Button, Label, Row } from '../../ui/components';
import { Guide } from '../../ui/Guide';
import { useQuery } from '../../ui/hooks';
import { FONTS, SPACE, usePalette } from '../../ui/theme';

const DATA_GUIDE_STEPS = [
  'Storage shows the space used by saved audio recordings, the local database of transcripts and items, and how many items are in Trash.',
  'Tap "Delete transcribed audio" to free space by removing audio files that already have transcripts; transcripts and items stay intact.',
  'Under Backup, tap "Export" to save items, transcripts, and settings to a JSON file (never audio or your API key), or "Import" to merge an earlier export.',
] as const;

export default function DataSettingsScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const [storageTick, setStorageTick] = useState(0);
  const [storageMsg, setStorageMsg] = useState<string | null>(null);
  const [dataMsg, setDataMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const storage = useQuery(storageUsage, { audioBytes: 0, audioFiles: 0, dbBytes: 0, trashItems: 0 }, [storageTick]);

  useFocusEffect(
    useCallback(() => {
      setStorageTick((n) => n + 1);
    }, []),
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: p.bg }}
      contentContainerStyle={{
        padding: SPACE[4],
        paddingBottom: insets.bottom + SPACE[12],
      }}
      showsVerticalScrollIndicator={false}
      decelerationRate="normal"
    >
      <Guide id="data" steps={DATA_GUIDE_STEPS} style={styles.guide} />
      <View style={styles.section}>
        <Label style={styles.sectionTitle}>Storage</Label>
        <Row>
          <Text style={[styles.smallText, { color: p.muted }]}>Audio recordings</Text>
          <Text style={[styles.monoText, { color: p.ink }]}>
            {formatStorageBytes(storage.audioBytes)} ({storage.audioFiles})
          </Text>
        </Row>
        <Row>
          <Text style={[styles.smallText, { color: p.muted }]}>Database</Text>
          <Text style={[styles.monoText, { color: p.ink }]}>{formatStorageBytes(storage.dbBytes)}</Text>
        </Row>
        <Row onPress={() => router.push('/trash')} last accessibilityLabel="Open trash">
          <Text style={[styles.bodyText, { color: p.ink }]}>Trash ({storage.trashItems})</Text>
          <Ionicons name="arrow-forward" size={16} color={p.muted} />
        </Row>

        <View style={styles.btnRow}>
          <Button
            label="Delete transcribed audio"
            variant="line"
            size="sm"
            danger
            disabled={storage.audioFiles === 0}
            onPress={() => {
              Alert.alert(
                'Delete transcribed audio?',
                'Audio files for captures that already have a transcript will be removed. Transcripts are kept forever.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                      const n = await deleteTranscribedAudio();
                      setStorageMsg(`Deleted ${n} transcribed audio file${n === 1 ? '' : 's'}.`);
                      setStorageTick((t) => t + 1);
                    },
                  },
                ],
              );
            }}
          />
        </View>
        {storageMsg ? <Text style={[styles.smallText, { color: p.ok, marginTop: 8 }]}>{storageMsg}</Text> : null}
      </View>

      <View style={[styles.section, styles.dividerSection, { borderTopColor: p.line }]}>
        <Label style={styles.sectionTitle}>Backup</Label>
        <Text style={[styles.hintText, { color: p.muted }]}>
          Export everything (items, transcripts, settings; not audio, not your API key) to JSON, or merge-import an
          earlier export.
        </Text>
        <View style={styles.btnRow}>
          <Button
            label="Export"
            variant="line"
            size="sm"
            icon="share-outline"
            onPress={async () => {
              try {
                const r = await exportBackup();
                setDataMsg({ ok: true, text: `Exported ${r}.` });
              } catch (e) {
                setDataMsg({ ok: false, text: `Export failed: ${(e as Error).message}` });
              }
            }}
          />
          <Button
            label="Import"
            variant="line"
            size="sm"
            icon="download-outline"
            onPress={async () => {
              try {
                const r = await importBackupFromPicker();
                if (r) setDataMsg({ ok: true, text: r });
              } catch (e) {
                setDataMsg({ ok: false, text: `Import failed: ${(e as Error).message}` });
              }
            }}
          />
        </View>
        {dataMsg ? (
          <Text style={[styles.smallText, { color: dataMsg.ok ? p.ok : p.danger, marginTop: 8 }]}>{dataMsg.text}</Text>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  guide: {
    marginBottom: SPACE[4],
  },
  section: {
    paddingBottom: SPACE[5],
  },
  dividerSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: SPACE[4],
  },
  sectionTitle: {
    marginBottom: SPACE[3],
  },
  bodyText: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    lineHeight: 20,
  },
  smallText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    lineHeight: 18,
  },
  hintText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: SPACE[2],
  },
  monoText: {
    fontFamily: FONTS.mono,
    fontSize: 12,
  },
  btnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACE[2],
    marginTop: SPACE[3],
  },
});
