import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatDateTime } from '../../core/dates';
import { testConnection } from '../../core/llmClient';
import type { ResortPlan } from '../../core/resort';
import { DEFAULT_BASE_URL, DEFAULT_MODEL, WHISPER_MODELS, type WhisperModelId } from '../../core/settings';
import { exportBackup, importBackupFromPicker } from '../../services/backupService';
import { ensureNotificationPermission, rescheduleDigest } from '../../services/digest';
import { retryAll } from '../../services/pipeline';
import {
  applyResort,
  copyForAi,
  deleteTranscribedAudio,
  exportForAi,
  formatBytes as formatStorageBytes,
  previewResort,
  readResortFromClipboard,
  readResortFromFile,
  storageUsage,
} from '../../services/resortService';
import { getApiKey, setApiKey, updateSettings, useSettings } from '../../services/settingsService';
import { useSyncStatus } from '../../services/syncService';
import { checkForUpdate, downloadAndInstall, formatBytes as formatUpdateBytes, useUpdate } from '../../services/updater';
import {
  deleteModel,
  downloadModel,
  getDownloadState,
  isModelDownloaded,
  onDownloadState,
  type DownloadState,
} from '../../services/whisper';
import { Button, Chip, Label, Panel, Row, TypeIcon } from '../../ui/components';
import { useQuery } from '../../ui/hooks';
import { FONTS, RADIUS, SPACE, TYPE_META, usePalette } from '../../ui/theme';

const PRESETS = [
  { label: 'NVIDIA NIM', url: DEFAULT_BASE_URL, model: DEFAULT_MODEL },
  { label: 'Groq', url: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
  { label: 'OpenRouter', url: 'https://openrouter.ai/api/v1', model: 'meta-llama/llama-3.3-70b-instruct' },
  { label: 'Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash' },
];

export default function SettingsScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const s = useSettings();
  const sync = useSyncStatus();
  const upd = useUpdate();

  const [baseUrl, setBaseUrl] = useState(s.baseUrl);
  const [model, setModel] = useState(s.model);
  const [keyInput, setKeyInput] = useState('');
  const [savedKeyHint, setSavedKeyHint] = useState<string | null>(null);
  const [test, setTest] = useState<{ busy: boolean; msg: string | null; ok: boolean }>({
    busy: false,
    msg: null,
    ok: false,
  });

  const [resortPlan, setResortPlan] = useState<ResortPlan | null>(null);
  const [resortBusy, setResortBusy] = useState(false);
  const [resortMsg, setResortMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [dl, setDl] = useState<DownloadState>(getDownloadState());
  const [, force] = useState(0);
  const [retention, setRetention] = useState(String(s.audioRetentionDays));
  const [digestTime, setDigestTime] = useState(
    `${String(s.digestHour).padStart(2, '0')}:${String(s.digestMinute).padStart(2, '0')}`,
  );
  const [storageTick, setStorageTick] = useState(0);
  const [storageMsg, setStorageMsg] = useState<string | null>(null);
  const [dataMsg, setDataMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const storage = useQuery(
    storageUsage,
    { audioBytes: 0, audioFiles: 0, dbBytes: 0, trashItems: 0 },
    [storageTick],
  );

  useFocusEffect(
    useCallback(() => {
      setStorageTick((n) => n + 1);
    }, []),
  );

  const [synced, setSynced] = useState(s);
  if (synced !== s) {
    setSynced(s);
    setBaseUrl(s.baseUrl);
    setModel(s.model);
    setRetention(String(s.audioRetentionDays));
    setDigestTime(`${String(s.digestHour).padStart(2, '0')}:${String(s.digestMinute).padStart(2, '0')}`);
  }

  useEffect(() => {
    getApiKey().then((k) => setSavedKeyHint(k ? `••••${k.slice(-4)}` : null));
    return onDownloadState((d) => {
      setDl(d);
      if (!d.active) force((n) => n + 1);
    });
  }, []);

  const aiDirty = baseUrl.trim() !== s.baseUrl || model.trim() !== s.model || keyInput.trim().length > 0;

  const saveAi = async () => {
    await updateSettings({ baseUrl: baseUrl.trim() || DEFAULT_BASE_URL, model: model.trim() || DEFAULT_MODEL });
    if (keyInput.trim()) {
      await setApiKey(keyInput);
      setSavedKeyHint(`••••${keyInput.trim().slice(-4)}`);
      setKeyInput('');
    }
    setTest({ busy: false, msg: 'Saved. Re-trying anything that was waiting…', ok: true });
    void retryAll();
  };

  const runTest = async () => {
    setTest({ busy: true, msg: null, ok: false });
    try {
      const key = keyInput.trim() || (await getApiKey());
      const reply = await testConnection({ baseUrl: baseUrl.trim(), model: model.trim(), apiKey: key });
      setTest({ busy: false, msg: `Connected (model replied “${reply}”)`, ok: true });
    } catch (e) {
      setTest({ busy: false, msg: (e as Error).message, ok: false });
    }
  };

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

  const syncStatusLine = !sync.configured
    ? 'Not connected. Sync your encrypted vault to a private GitHub repo.'
    : sync.phase === 'error'
      ? `Error (${sync.repoLabel}): ${sync.lastError ?? 'sync failed'}`
      : sync.phase === 'syncing'
        ? `Syncing ${sync.repoLabel}…`
        : sync.phase === 'offline'
          ? `Offline (${sync.repoLabel})`
          : `${sync.repoLabel}${sync.lastSyncAt ? `, last synced ${formatDateTime(sync.lastSyncAt)}` : ', ready'}`;

  const inputStyle = [styles.input, { color: p.ink, borderBottomColor: p.lineStrong }];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: p.bg }}
      contentContainerStyle={{
        paddingTop: insets.top + SPACE[2],
        paddingHorizontal: SPACE[4],
        paddingBottom: insets.bottom + SPACE[12],
      }}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={[styles.pageTitle, { color: p.ink }]}>Settings</Text>

      {/* 1. Sync panel */}
      <Label style={styles.sectionLabel}>Sync</Label>
      <Panel>
        <View style={styles.panelRowBetween}>
          <View style={{ flex: 1, paddingRight: SPACE[3] }}>
            <Text style={[styles.bodyText, { color: sync.phase === 'error' ? p.danger : p.ink }]}>
              {syncStatusLine}
            </Text>
          </View>
          <Button
            label={sync.configured ? 'Manage' : 'Set up sync'}
            variant={sync.configured ? 'line' : 'solid'}
            size="sm"
            onPress={() => router.push('/sync')}
          />
        </View>
      </Panel>

      {/* 2. Updates panel */}
      <Label style={styles.sectionLabel}>Updates</Label>
      <Panel>
        <View style={styles.panelRowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.smallText, { color: p.ink }]}>
              Current <Text style={styles.monoText}>v{upd.current} ({upd.currentCode})</Text>
            </Text>
            {upd.phase === 'none' ? (
              <Text style={[styles.smallText, { color: p.ok, marginTop: 4 }]}>Up to date</Text>
            ) : null}
            {upd.phase === 'error' && upd.error ? (
              <Text style={[styles.smallText, { color: p.danger, marginTop: 4 }]}>{upd.error}</Text>
            ) : null}
          </View>
          <Button
            label={upd.phase === 'checking' ? 'Checking…' : 'Check for updates'}
            variant="line"
            size="sm"
            loading={upd.phase === 'checking'}
            disabled={upd.phase === 'checking' || upd.phase === 'downloading'}
            onPress={() => void checkForUpdate({ force: true })}
          />
        </View>

        {(upd.phase === 'available' || upd.phase === 'downloading' || upd.phase === 'installing') && upd.latest ? (
          <View style={[styles.updateBox, { borderTopColor: p.line }]}>
            <Text style={[styles.monoBoldText, { color: p.ok }]}>
              v{upd.latest.version} ({formatUpdateBytes(upd.latest.sizeBytes)})
            </Text>
            {upd.latest.notes.trim() ? (
              <Text style={[styles.smallText, { color: p.muted, marginTop: 4 }]} numberOfLines={4}>
                {upd.latest.notes.trim()}
              </Text>
            ) : null}
            {upd.phase === 'downloading' || upd.phase === 'installing' ? (
              <View style={[styles.progressTrack, { backgroundColor: p.panelHi }]}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${Math.round(upd.progress * 100)}%`, backgroundColor: p.ok },
                  ]}
                />
              </View>
            ) : null}
            <View style={styles.btnRow}>
              <Button
                label={
                  upd.phase === 'downloading'
                    ? `Downloading ${Math.round(upd.progress * 100)}%`
                    : upd.phase === 'installing'
                      ? 'Installing…'
                      : 'Download & install'
                }
                variant="solid"
                size="sm"
                loading={upd.phase === 'downloading' || upd.phase === 'installing'}
                disabled={upd.phase === 'downloading' || upd.phase === 'installing'}
                onPress={() => void downloadAndInstall()}
              />
            </View>
            <Text style={[styles.hintText, { color: p.faint, marginTop: 8 }]}>
              Android asks once to allow installs from Idea Bucket.
            </Text>
          </View>
        ) : null}
      </Panel>

      {/* 3. AI provider */}
      <Label style={styles.sectionLabel}>AI provider</Label>
      <Panel>
        <Text style={[styles.hintText, { color: p.muted }]}>
          Any OpenAI-compatible chat completions endpoint.
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.presetScroll}>
          {PRESETS.map((pr) => (
            <Chip
              key={pr.label}
              label={pr.label}
              active={baseUrl.trim() === pr.url}
              onPress={() => {
                setBaseUrl(pr.url);
                setModel(pr.model);
              }}
            />
          ))}
        </ScrollView>

        <Label style={styles.fieldLabel}>Base URL</Label>
        <TextInput
          value={baseUrl}
          onChangeText={setBaseUrl}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          placeholderTextColor={p.faint}
          style={inputStyle}
        />

        <Label style={styles.fieldLabel}>
          API key {savedKeyHint ? `(saved ${savedKeyHint})` : '(not set)'}
        </Label>
        <TextInput
          value={keyInput}
          onChangeText={setKeyInput}
          placeholder={savedKeyHint ? 'Enter a new key to replace' : 'Paste your API key'}
          placeholderTextColor={p.faint}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          style={inputStyle}
        />

        <Label style={styles.fieldLabel}>Model</Label>
        <TextInput
          value={model}
          onChangeText={setModel}
          autoCapitalize="none"
          autoCorrect={false}
          placeholderTextColor={p.faint}
          style={inputStyle}
        />

        <View style={styles.btnRow}>
          <Button
            label="Test connection"
            variant="line"
            size="sm"
            icon="pulse"
            loading={test.busy}
            disabled={test.busy}
            onPress={() => void runTest()}
          />
          <Button
            label="Save"
            variant="solid"
            size="sm"
            disabled={!aiDirty}
            onPress={() => void saveAi()}
          />
        </View>

        {test.msg ? (
          <Text style={[styles.smallText, { color: test.ok ? p.ok : p.danger, marginTop: SPACE[2] }]}>
            {test.msg}
          </Text>
        ) : null}

        {savedKeyHint ? (
          <View style={styles.btnRow}>
            <Button
              label="Remove saved key"
              variant="quiet"
              danger
              size="sm"
              onPress={async () => {
                await setApiKey('');
                setSavedKeyHint(null);
              }}
            />
          </View>
        ) : null}
      </Panel>

      {/* 4. AI re-sort panel */}
      <Label style={styles.sectionLabel}>AI re-sort</Label>
      <Panel>
        <Text style={[styles.hintText, { color: p.muted }]}>
          If sorting looks wrong, let a bigger AI redo it: export, paste the file into ChatGPT/Claude/Gemini, then import its answer. Old items go to the trash.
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
                    setStorageTick((n) => n + 1);
                  } catch (e) {
                    setResortMsg({ ok: false, text: (e as Error).message });
                  } finally {
                    setResortBusy(false);
                  }
                }}
              />
              <Button
                label="Cancel"
                variant="quiet"
                size="sm"
                onPress={() => setResortPlan(null)}
              />
            </View>
          </View>
        ) : null}

        {resortMsg ? (
          <Text style={[styles.smallText, { color: resortMsg.ok ? p.ok : p.danger, marginTop: SPACE[2] }]}>
            {resortMsg.text}
          </Text>
        ) : null}
      </Panel>

      {/* 5. Speech model */}
      <Label style={styles.sectionLabel}>Speech model (on device)</Label>
      <Panel>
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
                    <View style={[styles.progressTrack, { backgroundColor: p.panelHi }]}>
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
                  <Ionicons
                    name="cloud-download-outline"
                    size={20}
                    color={dl.active ? p.faint : p.ink}
                  />
                </Pressable>
              )}
            </View>
          );
        })}
        {dl.error ? <Text style={[styles.smallText, { color: p.danger, marginTop: 8 }]}>{dl.error}</Text> : null}
      </Panel>

      {/* 6. Recording */}
      <Label style={styles.sectionLabel}>Recording</Label>
      <Panel>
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
      </Panel>

      {/* 7. Evening digest */}
      <Label style={styles.sectionLabel}>Evening digest</Label>
      <Panel>
        <View style={styles.panelRowBetween}>
          <Text style={[styles.smallText, { color: p.muted, flex: 1, paddingRight: SPACE[3] }]}>
            Daily summary notification with today’s counts and the top recurring thought.
          </Text>
          <Switch
            value={s.digestEnabled}
            trackColor={{ false: p.lineStrong, true: p.ok }}
            onValueChange={async (v) => {
              if (v && !(await ensureNotificationPermission())) {
                Alert.alert(
                  'Notifications are off',
                  'Allow notifications for Idea Bucket in Android settings to get the digest.',
                );
                return;
              }
              await updateSettings({ digestEnabled: v });
              void rescheduleDigest();
            }}
          />
        </View>
        <Label style={styles.fieldLabel}>Time (24h, HH:MM)</Label>
        <TextInput
          value={digestTime}
          onChangeText={setDigestTime}
          onEndEditing={async () => {
            const m = digestTime.trim().match(/^(\d{1,2})[:.](\d{2})$/);
            const h = m ? Number(m[1]) : NaN;
            const min = m ? Number(m[2]) : NaN;
            if (!m || h > 23 || min > 59) {
              setDigestTime(`${String(s.digestHour).padStart(2, '0')}:${String(s.digestMinute).padStart(2, '0')}`);
              return;
            }
            await updateSettings({ digestHour: h, digestMinute: min });
            if (s.digestEnabled) await ensureNotificationPermission();
            void rescheduleDigest();
          }}
          keyboardType="numbers-and-punctuation"
          style={[inputStyle, { width: 100 }]}
        />
      </Panel>

      {/* 8. Storage */}
      <Label style={styles.sectionLabel}>Storage</Label>
      <Panel>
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
      </Panel>

      {/* 9. Backup */}
      <Label style={styles.sectionLabel}>Backup</Label>
      <Panel>
        <Text style={[styles.hintText, { color: p.muted }]}>
          Export everything (items, transcripts, settings; not audio, not your API key) to JSON, or merge-import an earlier export.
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
          <Text style={[styles.smallText, { color: dataMsg.ok ? p.ok : p.danger, marginTop: 8 }]}>
            {dataMsg.text}
          </Text>
        ) : null}
      </Panel>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pageTitle: {
    fontFamily: FONTS.display,
    fontSize: 30,
    marginBottom: SPACE[2],
  },
  sectionLabel: {
    marginTop: SPACE[5],
    marginBottom: SPACE[2],
  },
  fieldLabel: {
    marginTop: SPACE[3],
    marginBottom: SPACE[1],
  },
  panelRowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE[2],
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
  monoBoldText: {
    fontFamily: FONTS.monoBold,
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
  presetScroll: {
    marginBottom: SPACE[2],
  },
  input: {
    borderBottomWidth: 1,
    paddingVertical: 8,
    fontFamily: FONTS.regular,
    fontSize: 15,
  },
  btnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACE[2],
    marginTop: SPACE[3],
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: SPACE[1],
  },
  updateBox: {
    marginTop: SPACE[3],
    paddingTop: SPACE[3],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    marginTop: SPACE[2],
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
  previewBox: {
    marginTop: SPACE[3],
    padding: SPACE[3],
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  previewItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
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
