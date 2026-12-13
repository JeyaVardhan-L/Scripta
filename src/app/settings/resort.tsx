import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ResortPlan } from '../../core/resort';
import {
  applyResort,
  copyForAi,
  exportForAi,
  previewResort,
  readResortFromClipboard,
  readResortFromFile,
} from '../../services/resortService';
import { Button, TypeIcon } from '../../ui/components';
import { FONTS, RADIUS, SPACE, TYPE_META, usePalette } from '../../ui/theme';

export default function ResortSettingsScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();

  const [resortPlan, setResortPlan] = useState<ResortPlan | null>(null);
  const [resortBusy, setResortBusy] = useState(false);
  const [resortMsg, setResortMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const previewFromText = async (raw: string | null) => {
    if (raw === null) return;
    if (!raw.trim()) {
      setResortMsg({ ok: false, text: 'Clipboard or file was empty.' });
      return;
    }
    setResortBusy(true);
    setResortMsg(null);
    try {
      const plan = await previewResort(raw);
      setResortPlan(plan);
    } catch (e) {
      setResortPlan(null);
      setResortMsg({ ok: false, text: (e as Error).message });
    } finally {
      setResortBusy(false);
    }
  };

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
      <Text style={[styles.hintText, { color: p.muted }]}>
        If sorting looks wrong, let a bigger AI redo it: export, paste the file into ChatGPT/Claude/Gemini, then import
        its answer. Old items go to the trash.
      </Text>
      <View style={styles.btnRow}>
        <Button
          label="Export for AI"
          variant="line"
          size="sm"
          icon="share-outline"
          disabled={resortBusy}
          onPress={async () => {
            setResortBusy(true);
            try {
              const msg = await exportForAi();
              setResortMsg({ ok: true, text: msg });
            } catch (e) {
              setResortMsg({ ok: false, text: (e as Error).message });
            } finally {
              setResortBusy(false);
            }
          }}
        />
        <Button
          label="Copy for AI"
          variant="line"
          size="sm"
          icon="copy-outline"
          disabled={resortBusy}
          onPress={async () => {
            setResortBusy(true);
            try {
              await copyForAi();
              setResortMsg({ ok: true, text: 'Copied export JSON to clipboard.' });
            } catch (e) {
              setResortMsg({ ok: false, text: (e as Error).message });
            } finally {
              setResortBusy(false);
            }
          }}
        />
        <Button
          label="Import from file"
          variant="line"
          size="sm"
          icon="document-outline"
          disabled={resortBusy}
          onPress={async () => {
            try {
              await previewFromText(await readResortFromFile());
            } catch (e) {
              setResortMsg({ ok: false, text: (e as Error).message });
            }
          }}
        />
        <Button
          label="Paste answer"
          variant="line"
          size="sm"
          icon="clipboard-outline"
          disabled={resortBusy}
          onPress={async () => {
            try {
              await previewFromText(await readResortFromClipboard());
            } catch (e) {
              setResortMsg({ ok: false, text: (e as Error).message });
            }
          }}
        />
      </View>

      {resortPlan ? (
        <View style={[styles.previewBox, { borderColor: p.lineStrong, backgroundColor: p.panelHi }]}>
          <View style={styles.previewStatsRow}>
            <Text style={[styles.previewStatsTitle, { color: p.ink }]}>Preview</Text>
            <Text style={[styles.smallText, { color: p.ok }]}>
              <Text style={styles.monoText}>{resortPlan.items.length}</Text> new
            </Text>
            <Text style={[styles.smallText, { color: p.warn }]}>
              <Text style={styles.monoText}>{resortPlan.trashIds.length}</Text> to trash
            </Text>
          </View>
          {resortPlan.warnings.map((w, i) => (
            <Text key={i} style={[styles.smallText, { color: p.warn, marginTop: 4 }]}>
              • {w}
            </Text>
          ))}
          <View style={{ marginTop: SPACE[2] }}>
            {resortPlan.items.slice(0, 5).map((it) => (
              <View key={it.id} style={[styles.previewItem, { borderTopColor: p.line }]}>
                <TypeIcon type={it.type} size={13} />
                <Text style={[styles.smallText, { color: p.ink, flex: 1 }]} numberOfLines={1}>
                  [{TYPE_META[it.type].label}] {it.text}
                </Text>
              </View>
            ))}
            {resortPlan.items.length > 5 ? (
              <Text style={[styles.smallText, { color: p.faint, marginTop: 6 }]}>
                <Text style={styles.monoText}>+{resortPlan.items.length - 5}</Text> more
              </Text>
            ) : null}
          </View>
          <View style={styles.btnRow}>
            <Button
              label="Apply"
              variant="solid"
              size="sm"
              disabled={resortBusy}
              onPress={async () => {
                setResortBusy(true);
                try {
                  const msg = await applyResort(resortPlan);
                  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                  setResortPlan(null);
                  setResortMsg({ ok: true, text: msg });
                } catch (e) {
                  setResortMsg({ ok: false, text: (e as Error).message });
                } finally {
                  setResortBusy(false);
                }
              }}
            />
            <Button label="Cancel" variant="quiet" size="sm" onPress={() => setResortPlan(null)} />
          </View>
        </View>
      ) : null}

      {resortMsg ? (
        <Text style={[styles.smallText, { color: resortMsg.ok ? p.ok : p.danger, marginTop: SPACE[2] }]}>
          {resortMsg.text}
        </Text>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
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
  previewStatsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACE[3],
  },
  previewStatsTitle: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
  },
  btnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACE[2],
    marginTop: SPACE[3],
  },
  previewBox: {
    marginTop: SPACE[3],
    padding: SPACE[3],
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  previewItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
