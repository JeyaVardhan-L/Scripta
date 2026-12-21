import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { testConnection } from '../../core/llmClient';
import { DEFAULT_BASE_URL, DEFAULT_MODEL, otherModelsFor, parseModelList } from '../../core/settings';
import { retryAll } from '../../services/pipeline';
import {
  getApiKey,
  getFallbackApiKey,
  setApiKey,
  setFallbackApiKey,
  updateSettings,
  useSettings,
} from '../../services/settingsService';
import { Button, Chip, Label } from '../../ui/components';
import { Guide } from '../../ui/Guide';
import { FONTS, RADIUS, SPACE, usePalette } from '../../ui/theme';

const AI_GUIDE_STEPS = [
  'Pick a preset (NVIDIA NIM is selected by default) or enter any OpenAI-compatible Base URL and Model. New to API keys? Tap “How to get a key” below for every provider, step by step.',
  'Paste your key under API key, tap "Test connection" to verify it responds, then tap "Save".',
  'Your API key is stored in Android’s secure keystore on this phone and is never synced or exported.',
  'Backup provider below is optional: if set, it is used only when the main provider is down or rate-limited.',
] as const;

const PRESETS = [
  { label: 'NVIDIA NIM', url: DEFAULT_BASE_URL, model: DEFAULT_MODEL },
  { label: 'Groq', url: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
  { label: 'OpenRouter', url: 'https://openrouter.ai/api/v1', model: 'google/gemma-4-31b-it:free' },
  { label: 'Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash' },
];

export default function AiSettingsScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const s = useSettings();

  const [baseUrl, setBaseUrl] = useState(s.baseUrl);
  const [model, setModel] = useState(s.model);
  const [others, setOthers] = useState(otherModelsFor(s.baseUrl, s.otherModels).join(', '));
  const [keyInput, setKeyInput] = useState('');
  const [savedKeyHint, setSavedKeyHint] = useState<string | null>(null);
  const [test, setTest] = useState<{ busy: boolean; msg: string | null; ok: boolean }>({
    busy: false,
    msg: null,
    ok: false,
  });

  const [fbBaseUrl, setFbBaseUrl] = useState(s.fallbackBaseUrl);
  const [fbModel, setFbModel] = useState(s.fallbackModel);
  const [fbKeyInput, setFbKeyInput] = useState('');
  const [fbSavedKeyHint, setFbSavedKeyHint] = useState<string | null>(null);
  const [fbTest, setFbTest] = useState<{ busy: boolean; msg: string | null; ok: boolean }>({
    busy: false,
    msg: null,
    ok: false,
  });

  const [synced, setSynced] = useState(s);
  if (synced !== s) {
    setSynced(s);
    setBaseUrl(s.baseUrl);
    setModel(s.model);
    setOthers(otherModelsFor(s.baseUrl, s.otherModels).join(', '));
    setFbBaseUrl(s.fallbackBaseUrl);
    setFbModel(s.fallbackModel);
  }

  useEffect(() => {
    void getApiKey().then((k) => setSavedKeyHint(k ? `••••${k.slice(-4)}` : null));
    void getFallbackApiKey().then((k) => setFbSavedKeyHint(k ? `••••${k.slice(-4)}` : null));
  }, []);

  const aiDirty =
    baseUrl.trim() !== s.baseUrl ||
    model.trim() !== s.model ||
    parseModelList(others).join(',') !== otherModelsFor(s.baseUrl, s.otherModels).join(',') ||
    keyInput.trim().length > 0;
  const fbDirty =
    fbBaseUrl.trim() !== s.fallbackBaseUrl || fbModel.trim() !== s.fallbackModel || fbKeyInput.trim().length > 0;
  const hasBackup = !!(
    s.fallbackBaseUrl ||
    s.fallbackModel ||
    fbSavedKeyHint ||
    fbBaseUrl.trim() ||
    fbModel.trim() ||
    fbKeyInput.trim()
  );

  const saveAi = async () => {
    await updateSettings({
      baseUrl: baseUrl.trim() || DEFAULT_BASE_URL,
      model: model.trim() || DEFAULT_MODEL,
      otherModels: parseModelList(others).join(', '),
    });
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

  const saveBackup = async () => {
    await updateSettings({ fallbackBaseUrl: fbBaseUrl.trim(), fallbackModel: fbModel.trim() });
    if (fbKeyInput.trim()) {
      await setFallbackApiKey(fbKeyInput);
      setFbSavedKeyHint(`••••${fbKeyInput.trim().slice(-4)}`);
      setFbKeyInput('');
    }
    setFbTest({ busy: false, msg: 'Saved.', ok: true });
  };

  const runBackupTest = async () => {
    setFbTest({ busy: true, msg: null, ok: false });
    try {
      const key = fbKeyInput.trim() || (await getFallbackApiKey());
      const reply = await testConnection({ baseUrl: fbBaseUrl.trim(), model: fbModel.trim(), apiKey: key });
      setFbTest({ busy: false, msg: `Connected (model replied “${reply}”)`, ok: true });
    } catch (e) {
      setFbTest({ busy: false, msg: (e as Error).message, ok: false });
    }
  };

  const removeBackup = async () => {
    await updateSettings({ fallbackBaseUrl: '', fallbackModel: '' });
    await setFallbackApiKey('');
    setFbBaseUrl('');
    setFbModel('');
    setFbKeyInput('');
    setFbSavedKeyHint(null);
    setFbTest({ busy: false, msg: null, ok: false });
  };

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
      <Guide id="ai" steps={AI_GUIDE_STEPS} style={styles.guide} />
      <View style={{ marginBottom: SPACE[3], alignSelf: 'flex-start' }}>
        <Button
          label="How to get a key, step by step"
          variant="line"
          size="sm"
          icon="key-outline"
          onPress={() => router.push('/settings/keys')}
        />
      </View>
      <View style={styles.section}>
        <Text style={[styles.hintText, { color: p.muted }]}>Any OpenAI-compatible chat completions endpoint.</Text>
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

        <Label style={styles.fieldLabel}>API key {savedKeyHint ? `(saved ${savedKeyHint})` : '(not set)'}</Label>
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

        <Label style={styles.fieldLabel}>Other models to try, same key</Label>
        <TextInput
          value={others}
          onChangeText={setOthers}
          autoCapitalize="none"
          autoCorrect={false}
          multiline
          placeholder="Comma separated. Used in order when the main model is down."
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
          <Button label="Save" variant="solid" size="sm" disabled={!aiDirty} onPress={() => void saveAi()} />
        </View>

        {test.msg ? (
          <Text style={[styles.smallText, { color: test.ok ? p.ok : p.danger, marginTop: SPACE[2] }]}>{test.msg}</Text>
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
      </View>

      <View style={[styles.section, styles.dividerSection, { borderTopColor: p.line }]}>
        <Label style={styles.sectionTitle}>Backup provider</Label>
        <Text style={[styles.hintText, { color: p.muted }]}>
          Used only when the main provider is down or rate-limited. Leave empty to turn it off.
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.presetScroll}>
          {PRESETS.map((pr) => (
            <Chip
              key={pr.label}
              label={pr.label}
              active={fbBaseUrl.trim() === pr.url}
              onPress={() => {
                setFbBaseUrl(pr.url);
                setFbModel(pr.model);
              }}
            />
          ))}
        </ScrollView>

        <Label style={styles.fieldLabel}>Base URL</Label>
        <TextInput
          value={fbBaseUrl}
          onChangeText={setFbBaseUrl}
          placeholder="Optional backup base URL"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          placeholderTextColor={p.faint}
          style={inputStyle}
        />

        <Label style={styles.fieldLabel}>API key {fbSavedKeyHint ? `(saved ${fbSavedKeyHint})` : '(not set)'}</Label>
        <TextInput
          value={fbKeyInput}
          onChangeText={setFbKeyInput}
          placeholder={fbSavedKeyHint ? 'Enter a new key to replace' : 'Paste your backup API key'}
          placeholderTextColor={p.faint}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          style={inputStyle}
        />

        <Label style={styles.fieldLabel}>Model</Label>
        <TextInput
          value={fbModel}
          onChangeText={setFbModel}
          placeholder="Optional backup model"
          autoCapitalize="none"
          autoCorrect={false}
          placeholderTextColor={p.faint}
          style={inputStyle}
        />

        <View style={styles.btnRow}>
          <Button
            label="Test"
            variant="line"
            size="sm"
            icon="pulse"
            loading={fbTest.busy}
            disabled={fbTest.busy}
            onPress={() => void runBackupTest()}
          />
          <Button label="Save" variant="solid" size="sm" disabled={!fbDirty} onPress={() => void saveBackup()} />
        </View>

        {fbTest.msg ? (
          <Text style={[styles.smallText, { color: fbTest.ok ? p.ok : p.danger, marginTop: SPACE[2] }]}>
            {fbTest.msg}
          </Text>
        ) : null}

        {hasBackup ? (
          <View style={styles.btnRow}>
            <Button label="Remove backup" variant="quiet" danger size="sm" onPress={() => void removeBackup()} />
          </View>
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
    marginBottom: SPACE[2],
  },
  fieldLabel: {
    marginTop: SPACE[3],
    marginBottom: SPACE[1],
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
  presetScroll: {
    marginBottom: SPACE[2],
  },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACE[3],
    paddingVertical: 9,
    fontFamily: FONTS.regular,
    fontSize: 15,
  },
  btnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACE[2],
    marginTop: SPACE[3],
  },
});
