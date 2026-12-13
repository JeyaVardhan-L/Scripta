import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WHISPER_MODELS, type WhisperModelId } from '../../core/settings';
import { retryAll } from '../../services/pipeline';
import { updateSettings, useSettings } from '../../services/settingsService';
import {
  deleteModel,
  downloadModel,
  getDownloadState,
  isModelDownloaded,
  usableModel,
  onDownloadState,
  type DownloadState,
} from '../../services/whisper';
import { Chip, Label } from '../../ui/components';
import { Guide } from '../../ui/Guide';
import { FONTS, RADIUS, SPACE, usePalette } from '../../ui/theme';

const SPEECH_GUIDE_STEPS = [
  'Tap the download icon beside a speech model once (Wi-Fi recommended). Whisper then transcribes your voice on the phone without internet.',
  'English-only models are faster and more accurate for English; pick "base" if you speak other languages.',
  'Recording stops automatically after the "Stop after silence" time, and "Delete audio after" cleans up old audio files while keeping transcripts.',
] as const;

export default function SpeechSettingsScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const s = useSettings();

  const [dl, setDl] = useState<DownloadState>(getDownloadState());
  const [, force] = useState(0);
  const [retention, setRetention] = useState(String(s.audioRetentionDays));

  const [synced, setSynced] = useState(s);
  if (synced !== s) {
    setSynced(s);
    setRetention(String(s.audioRetentionDays));
  }

  useEffect(() => {
    return onDownloadState((d) => {
      setDl(d);
      if (!d.active) force((n) => n + 1);
    });
  }, []);

  const inputStyle = [styles.input, { color: p.ink, backgroundColor: p.panel, borderColor: p.lineStrong }];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: p.bg }}
      contentContainerStyle={{
        padding: SPACE[4],
        paddingBottom: insets.bottom + SPACE[12],
      }}
      showsVerticalScrollIndicator={false}
      decelerationRate="normal"
      keyboardShouldPersistTaps="handled"
    >
      <Guide id="speech" steps={SPEECH_GUIDE_STEPS} style={styles.guide} />
      <View style={styles.section}>
        <Label style={styles.sectionTitle}>Speech model</Label>
        <Text style={[styles.hintText, { color: p.muted }]}>
          Speech is transcribed on your phone by Whisper. Downloaded once from Hugging Face (Wi-Fi recommended).
        </Text>
        {(Object.keys(WHISPER_MODELS) as WhisperModelId[]).map((id, idx, arr) => {
          const have = isModelDownloaded(id);
          const selected = s.whisperModel === id;
          const downloading = dl.active && dl.model === id;
          const last = idx === arr.length - 1;
          return (
            <View
              key={id}
              style={[
                styles.modelRow,
                !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.line },
              ]}
            >
              <Pressable
                onPress={() => void updateSettings({ whisperModel: id })}
                style={styles.modelLeft}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
              >
                <Ionicons
                  name={selected ? 'radio-button-on' : 'radio-button-off'}
                  size={18}
                  color={selected ? p.ink : p.faint}
                />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.bodyText, { color: p.ink }]}>{WHISPER_MODELS[id].label}</Text>
                  <Text style={[styles.smallText, { color: have ? p.ok : p.faint, marginTop: 2 }]}>
                    {downloading ? (
                      <>
                        Downloading <Text style={styles.monoText}>{Math.round(dl.progress * 100)}%</Text>
                      </>
                    ) : have ? (
                      'Downloaded'
                    ) : (
                      'Not downloaded'
                    )}
                  </Text>
                  {downloading ? (
                    <View style={[styles.progressTrack, { backgroundColor: p.line }]}>
                      <View
                        style={[
                          styles.progressFill,
                          { width: `${Math.round(dl.progress * 100)}%`, backgroundColor: p.ink },
                        ]}
                      />
                    </View>
                  ) : null}
                </View>
              </Pressable>
              {have ? (
                <Pressable
                  onPress={() => {
                    deleteModel(id);
                    force((n) => n + 1);
                  }}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${id} model`}
                >
                  <Ionicons name="trash-outline" size={18} color={p.faint} />
                </Pressable>
              ) : (
                <Pressable
                  onPress={async () => {
                    await updateSettings({ whisperModel: id });
                    if (await downloadModel(id)) void retryAll();
                  }}
                  disabled={dl.active}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={`Download ${id} model`}
                >
                  <Ionicons name="cloud-download-outline" size={20} color={dl.active ? p.faint : p.ink} />
                </Pressable>
              )}
            </View>
          );
        })}
        {dl.error ? <Text style={[styles.smallText, { color: p.danger, marginTop: 8 }]}>{dl.error}</Text> : null}
        {(() => {
          const using = usableModel(s.whisperModel);
          return using && using !== s.whisperModel ? (
            <Text style={[styles.smallText, { color: p.ink, marginTop: 8 }]}>
              {`${s.whisperModel} is not downloaded yet, so ${using} is used until it is.`}
            </Text>
          ) : null;
        })()}
        <Text style={[styles.hintText, { color: p.muted, marginTop: SPACE[2], marginBottom: 0 }]}>
          {'English-only models are faster and more accurate for English. Pick "base" if you speak other languages.'}
        </Text>
      </View>

      <View style={[styles.section, styles.dividerSection, { borderTopColor: p.line }]}>
        <Label style={styles.sectionTitle}>Recording</Label>
        <Label style={styles.fieldLabel}>Stop after silence</Label>
        <View style={styles.chipRow}>
          {[2, 3, 4, 6, 8].map((n) => (
            <Chip
              key={n}
              label={`${n}s`}
              active={s.silenceSeconds === n}
              onPress={() => void updateSettings({ silenceSeconds: n })}
            />
          ))}
        </View>

        <Label style={styles.fieldLabel}>Delete audio after (days, 0 = never)</Label>
        <TextInput
          value={retention}
          onChangeText={setRetention}
          onEndEditing={() => {
            const n = Math.max(0, Math.min(3650, parseInt(retention, 10) || 0));
            setRetention(String(n));
            void updateSettings({ audioRetentionDays: n });
          }}
          keyboardType="number-pad"
          style={[inputStyle, { width: 100 }]}
        />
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
  fieldLabel: {
    marginTop: SPACE[3],
    marginBottom: SPACE[1],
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
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACE[3],
    paddingVertical: 9,
    fontFamily: FONTS.regular,
    fontSize: 15,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: SPACE[1],
  },
  progressTrack: {
    height: 3,
    borderRadius: RADIUS.xs,
    marginTop: SPACE[2],
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: RADIUS.xs,
  },
  modelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACE[3],
    gap: SPACE[3],
  },
  modelLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[3],
    flex: 1,
  },
});
