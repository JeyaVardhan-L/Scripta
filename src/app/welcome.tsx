import { Ionicons } from '@expo/vector-icons';
import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync } from 'expo-audio';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { testConnection } from '../core/llmClient';
import { DEFAULT_BASE_URL, DEFAULT_MODEL, WHISPER_MODELS, type WhisperModelId } from '../core/settings';
import { retryAll } from '../services/pipeline';
import { getApiKey, setApiKey, updateSettings, useSettings } from '../services/settingsService';
import { useSyncStatus } from '../services/syncService';
import {
  downloadModel,
  getDownloadState,
  isModelDownloaded,
  onDownloadState,
  type DownloadState,
} from '../services/whisper';
import { Button, Label } from '../ui/components';
import { Logo } from '../ui/Logo';
import { FONTS, RADIUS, SPACE, usePalette } from '../ui/theme';

const STEPS = ['intro', 'ai', 'speech', 'permissions', 'sync'] as const;
type StepId = (typeof STEPS)[number];

export default function WelcomeScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const settings = useSettings();
  const sync = useSyncStatus();
  const listRef = useRef<FlatList<StepId>>(null);

  const [step, setStep] = useState(0);
  const [baseUrl, setBaseUrl] = useState(settings.baseUrl);
  const [model, setModel] = useState(settings.model);
  const [keyInput, setKeyInput] = useState('');
  const [savedKeyHint, setSavedKeyHint] = useState<string | null>(null);
  const [showOtherProvider, setShowOtherProvider] = useState(false);
  const [testState, setTestState] = useState<{
    busy: boolean;
    msg: string | null;
    ok: boolean;
  }>({
    busy: false,
    msg: null,
    ok: false,
  });

  const [dl, setDl] = useState<DownloadState>(getDownloadState());
  const [, force] = useState(0);

  const [micGranted, setMicGranted] = useState(false);
  const [notifGranted, setNotifGranted] = useState(false);

  const [syncedSettings, setSyncedSettings] = useState(settings);
  if (syncedSettings !== settings) {
    setSyncedSettings(settings);
    setBaseUrl(settings.baseUrl);
    setModel(settings.model);
  }

  useEffect(() => {
    void getApiKey().then((k) => setSavedKeyHint(k ? `••••${k.slice(-4)}` : null));
    void getRecordingPermissionsAsync().then((res) => setMicGranted(res.granted));
    void Notifications.getPermissionsAsync().then((res) => setNotifGranted(res.granted));
    return onDownloadState((d) => {
      setDl(d);
      if (!d.active) force((n) => n + 1);
    });
  }, []);

  const finish = useCallback(async () => {
    await updateSettings({ onboarded: true });
    router.replace('/');
  }, []);

  const goToStep = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(STEPS.length - 1, next));
      setStep(clamped);
      listRef.current?.scrollToIndex({
        index: clamped,
        animated: !reducedMotion,
      });
    },
    [reducedMotion],
  );

  const onMomentumEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (width <= 0) return;
      const idx = Math.round(e.nativeEvent.contentOffset.x / width);
      if (idx >= 0 && idx < STEPS.length) {
        setStep(idx);
      }
    },
    [width],
  );

  const runTest = async () => {
    setTestState({ busy: true, msg: null, ok: false });
    try {
      const key = keyInput.trim() || (await getApiKey());
      const reply = await testConnection({
        baseUrl: baseUrl.trim() || DEFAULT_BASE_URL,
        model: model.trim() || DEFAULT_MODEL,
        apiKey: key,
      });
      setTestState({
        busy: false,
        msg: `Connected (model replied "${reply}")`,
        ok: true,
      });
    } catch (e) {
      setTestState({ busy: false, msg: (e as Error).message, ok: false });
    }
  };

  const saveAi = async () => {
    const nextUrl = baseUrl.trim() || DEFAULT_BASE_URL;
    const nextModel = model.trim() || DEFAULT_MODEL;
    await updateSettings({ baseUrl: nextUrl, model: nextModel });
    if (keyInput.trim()) {
      await setApiKey(keyInput);
      setSavedKeyHint(`••••${keyInput.trim().slice(-4)}`);
      setKeyInput('');
    }
    setTestState({ busy: false, msg: 'Saved.', ok: true });
    void retryAll();
  };

  const requestMic = async () => {
    const res = await requestRecordingPermissionsAsync();
    setMicGranted(res.granted);
  };

  const requestNotifications = async () => {
    const res = await Notifications.requestPermissionsAsync();
    setNotifGranted(res.granted);
  };

  const inputStyle = [styles.input, { color: p.ink, backgroundColor: p.panel, borderColor: p.lineStrong }];

  const renderPage = ({ item }: { item: StepId }) => {
    return (
      <ScrollView
        style={{ width }}
        contentContainerStyle={styles.pageContent}
        showsVerticalScrollIndicator={false}
        decelerationRate="normal"
        keyboardShouldPersistTaps="handled"
      >
        {item === 'intro' ? (
          <View style={styles.stepBody}>
            <View style={styles.logoWrap}>
              <Logo size={42} />
            </View>
            <Text style={[styles.title, { color: p.ink }]}>Talk. It sorts.</Text>
            <View style={styles.linesBlock}>
              <Text style={[styles.editorialLine, { color: p.ink }]}>You record a thought.</Text>
              <Text style={[styles.editorialLine, { color: p.ink }]}>It is transcribed on your phone.</Text>
              <Text style={[styles.editorialLine, { color: p.ink }]}>
                With an AI key it is sorted into tasks, calls, ideas and things to remember.
              </Text>
            </View>
            <View style={[styles.featuredBox, { backgroundColor: p.panelHi, borderColor: p.line }]}>
              <Text style={[styles.bodyCopy, { color: p.ink }]}>
                Recordings never leave the phone. If you add an AI key, only the transcript text is sent to the provider you choose.
              </Text>
            </View>
          </View>
        ) : null}

        {item === 'ai' ? (
          <View style={styles.stepBody}>
            <Text style={[styles.title, { color: p.ink }]}>Optional: AI sorting.</Text>
            <Text style={[styles.bodyCopy, { color: p.muted }]}>
              Without a key, every recording is still transcribed and kept as a plain note. Add a key whenever you like
              and your saved notes are sorted into tasks, calls and ideas. The key stays on this phone in Android
              secure storage.
            </Text>

            <View style={[styles.featuredBox, { backgroundColor: p.panelHi, borderColor: p.line }]}>
              <Text style={[styles.bodyCopy, { color: p.ink }]}>
                Default provider: NVIDIA (free key at build.nvidia.com: sign in, open any model, Get API Key).
              </Text>
              <View style={styles.inlineBtn}>
                <Button
                  label="Step-by-step key guide"
                  variant="line"
                  size="sm"
                  icon="key-outline"
                  onPress={() => router.push('/settings/keys')}
                />
              </View>
              <View style={styles.inlineBtn}>
                <Button
                  label="Open build.nvidia.com"
                  variant="line"
                  size="sm"
                  icon="open-outline"
                  onPress={() => void Linking.openURL('https://build.nvidia.com')}
                />
              </View>
            </View>

            <Label style={styles.fieldLabel}>API key {savedKeyHint ? `(saved ${savedKeyHint})` : ''}</Label>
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

            <Pressable
              onPress={() => setShowOtherProvider((v) => !v)}
              accessibilityRole="button"
              accessibilityState={{ expanded: showOtherProvider }}
              style={[styles.collapseToggle, { borderTopColor: p.line, borderBottomColor: p.line }]}
            >
              <Text style={[styles.collapseLabel, { color: p.ink }]}>Use another provider</Text>
              <Ionicons name={showOtherProvider ? 'chevron-up' : 'chevron-down'} size={16} color={p.muted} />
            </Pressable>

            {showOtherProvider ? (
              <View style={styles.otherFields}>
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

                <Label style={styles.fieldLabel}>Model</Label>
                <TextInput
                  value={model}
                  onChangeText={setModel}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholderTextColor={p.faint}
                  style={inputStyle}
                />
              </View>
            ) : null}

            <View style={styles.btnRow}>
              <Button
                label="Test"
                variant="line"
                size="sm"
                icon="pulse"
                loading={testState.busy}
                disabled={testState.busy}
                onPress={() => void runTest()}
              />
              <Button
                label="Save"
                variant="solid"
                size="sm"
                disabled={!keyInput.trim() && baseUrl.trim() === settings.baseUrl && model.trim() === settings.model}
                onPress={() => void saveAi()}
              />
            </View>

            {testState.msg ? (
              <Text style={[styles.statusMsg, { color: testState.ok ? p.ok : p.danger }]}>{testState.msg}</Text>
            ) : null}
          </View>
        ) : null}

        {item === 'speech' ? (
          <View style={styles.stepBody}>
            <Text style={[styles.title, { color: p.ink }]}>Speech model.</Text>
            <Text style={[styles.bodyCopy, { color: p.muted }]}>
              Speech is transcribed on your phone by Whisper. Recordings stay local and never upload for transcription.
            </Text>

            <View style={[styles.hairlineList, { borderTopColor: p.line }]}>
              {(Object.keys(WHISPER_MODELS) as WhisperModelId[]).map((id) => {
                const have = isModelDownloaded(id);
                const selected = settings.whisperModel === id;
                const downloading = dl.active && dl.model === id;
                return (
                  <View key={id} style={[styles.modelRow, { borderBottomColor: p.line }]}>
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
                      <View style={styles.modelInfo}>
                        <Text style={[styles.modelName, { color: p.ink }]}>{WHISPER_MODELS[id].label}</Text>
                        <Text style={[styles.modelMeta, { color: have ? p.ok : p.faint }]}>
                          {downloading ? (
                            <>
                              Downloading <Text style={styles.mono}>{Math.round(dl.progress * 100)}%</Text>
                            </>
                          ) : have ? (
                            'Downloaded'
                          ) : (
                            <>
                              <Text style={styles.mono}>{WHISPER_MODELS[id].sizeMb} MB</Text> on device
                            </>
                          )}
                        </Text>
                        {downloading ? (
                          <View style={[styles.progressTrack, { backgroundColor: p.line }]}>
                            <View
                              style={[
                                styles.progressFill,
                                {
                                  width: `${Math.round(dl.progress * 100)}%`,
                                  backgroundColor: p.ink,
                                },
                              ]}
                            />
                          </View>
                        ) : null}
                      </View>
                    </Pressable>
                    {have ? (
                      <Text style={[styles.grantedLabel, { color: p.ok }]}>Ready</Text>
                    ) : (
                      <Button
                        label="Download"
                        variant="line"
                        size="sm"
                        disabled={dl.active}
                        loading={downloading}
                        onPress={async () => {
                          await updateSettings({ whisperModel: id });
                          if (await downloadModel(id)) void retryAll();
                        }}
                      />
                    )}
                  </View>
                );
              })}
            </View>

            {dl.error ? <Text style={[styles.statusMsg, { color: p.danger }]}>{dl.error}</Text> : null}
          </View>
        ) : null}

        {item === 'permissions' ? (
          <View style={styles.stepBody}>
            <Text style={[styles.title, { color: p.ink }]}>Permissions.</Text>
            <Text style={[styles.bodyCopy, { color: p.muted }]}>
              Grant microphone access to record, and notifications if you want the evening digest.
            </Text>

            <View style={[styles.hairlineList, { borderTopColor: p.line }]}>
              <View style={[styles.permRow, { borderBottomColor: p.line }]}>
                <View style={styles.permInfo}>
                  <Text style={[styles.permTitle, { color: p.ink }]}>Microphone</Text>
                  <Text style={[styles.permDesc, { color: p.muted }]}>Needed to record spoken thoughts.</Text>
                </View>
                {micGranted ? (
                  <Text style={[styles.grantedLabel, { color: p.ok }]}>Granted</Text>
                ) : (
                  <Button label="Allow" variant="line" size="sm" onPress={() => void requestMic()} />
                )}
              </View>

              <View style={[styles.permRow, { borderBottomColor: p.line }]}>
                <View style={styles.permInfo}>
                  <Text style={[styles.permTitle, { color: p.ink }]}>Notifications</Text>
                  <Text style={[styles.permDesc, { color: p.muted }]}>Evening digest with today’s summary.</Text>
                </View>
                {notifGranted ? (
                  <Text style={[styles.grantedLabel, { color: p.ok }]}>Granted</Text>
                ) : (
                  <Button label="Allow" variant="line" size="sm" onPress={() => void requestNotifications()} />
                )}
              </View>
            </View>
          </View>
        ) : null}

        {item === 'sync' ? (
          <View style={styles.stepBody}>
            <Text style={[styles.title, { color: p.ink }]}>Optional: your computer.</Text>
            <Text style={[styles.editorialParagraph, { color: p.ink }]}>
              Sync is end-to-end encrypted through a private GitHub repo you own, and the website shows your notes and
              the graph.
            </Text>
            <View style={styles.btnRow}>
              <Button label="Set up sync" variant="line" icon="sync-outline" onPress={() => router.push('/sync')} />
              <Button label="Later" variant="quiet" onPress={() => void finish()} />
            </View>
            {sync.configured ? (
              <Text style={[styles.statusMsg, { color: p.ok }]}>Sync configured for {sync.repoLabel}.</Text>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    );
  };

  const isLast = step === STEPS.length - 1;

  return (
    <View style={[styles.screen, { backgroundColor: p.bg, paddingTop: insets.top + SPACE[2] }]}>
      <View style={[styles.topBar, { borderBottomColor: p.line }]}>
        <Text style={[styles.counter, { color: p.muted }]}>
          {step + 1} of {STEPS.length}
        </Text>
        <Pressable
          onPress={() => void finish()}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Skip setup guide"
        >
          <Text style={[styles.skipText, { color: p.muted }]}>Skip</Text>
        </Pressable>
      </View>

      <FlatList
        ref={listRef}
        data={STEPS}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(item) => item}
        renderItem={renderPage}
        getItemLayout={(_, index) => ({
          length: width,
          offset: width * index,
          index,
        })}
        onMomentumScrollEnd={onMomentumEnd}
        style={styles.pager}
      />

      <View
        style={[
          styles.footer,
          {
            borderTopColor: p.line,
            paddingBottom: Math.max(insets.bottom, SPACE[4]),
          },
        ]}
      >
        <View style={styles.footerSide}>
          {step > 0 ? <Button label="Back" variant="line" onPress={() => goToStep(step - 1)} /> : null}
        </View>
        <Button
          label={isLast ? (sync.configured ? 'Done' : 'Finish') : 'Next'}
          variant="tally"
          onPress={() => {
            if (isLast) {
              void finish();
            } else {
              goToStep(step + 1);
            }
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACE[4],
    paddingVertical: SPACE[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  counter: {
    fontFamily: FONTS.mono,
    fontSize: 13,
  },
  skipText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  pager: {
    flex: 1,
  },
  pageContent: {
    paddingHorizontal: SPACE[5],
    paddingTop: SPACE[6],
    paddingBottom: SPACE[8],
  },
  stepBody: {
    gap: SPACE[4],
  },
  logoWrap: {
    marginBottom: SPACE[1],
  },
  title: {
    fontFamily: FONTS.serif,
    fontSize: 32,
    lineHeight: 38,
    letterSpacing: -0.5,
  },
  linesBlock: {
    gap: SPACE[3],
  },
  editorialLine: {
    fontFamily: FONTS.serif,
    fontSize: 18,
    lineHeight: 26,
  },
  editorialParagraph: {
    fontFamily: FONTS.serif,
    fontSize: 17,
    lineHeight: 26,
  },
  bodyCopy: {
    fontFamily: FONTS.regular,
    fontSize: 14,
    lineHeight: 21,
  },
  featuredBox: {
    padding: SPACE[4],
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    gap: SPACE[3],
  },
  inlineBtn: {
    alignSelf: 'flex-start',
  },
  fieldLabel: {
    marginTop: SPACE[1],
  },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACE[3],
    paddingVertical: 10,
    fontFamily: FONTS.regular,
    fontSize: 15,
  },
  collapseToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACE[3],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  collapseLabel: {
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  otherFields: {
    gap: SPACE[2],
  },
  btnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACE[2],
    marginTop: SPACE[1],
  },
  statusMsg: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    lineHeight: 19,
  },
  hairlineList: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  modelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACE[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: SPACE[3],
  },
  modelLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[3],
  },
  modelInfo: {
    flex: 1,
    gap: 2,
  },
  modelName: {
    fontFamily: FONTS.medium,
    fontSize: 14,
  },
  modelMeta: {
    fontFamily: FONTS.regular,
    fontSize: 13,
  },
  mono: {
    fontFamily: FONTS.mono,
    fontSize: 12,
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
  permRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACE[4],
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: SPACE[3],
  },
  permInfo: {
    flex: 1,
    gap: 3,
  },
  permTitle: {
    fontFamily: FONTS.medium,
    fontSize: 15,
  },
  permDesc: {
    fontFamily: FONTS.regular,
    fontSize: 13,
  },
  grantedLabel: {
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACE[4],
    paddingTop: SPACE[3],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerSide: {
    minWidth: 72,
    alignItems: 'flex-start',
  },
});
