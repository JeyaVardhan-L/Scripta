import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatDateTime } from '../core/dates';
import {
  disconnectSync,
  getPairingLink,
  getSyncConfig,
  saveDriveConfig,
  saveSyncConfig,
  syncNow,
  tokenCreationUrl,
  useSyncStatus,
} from '../services/syncService';
import { driveAvailable, signInToGoogle } from '../services/googleAuth';
import { Button, Label, Panel } from '../ui/components';
import { Guide } from '../ui/Guide';
import { FONTS, RADIUS, SPACE, usePalette } from '../ui/theme';

const SYNC_GUIDE_STEPS = [
  'Tap "Sign in with Google" and pick your account. Scripta keeps an encrypted copy of your notes in a hidden folder of your Google Drive that only Scripta can open.',
  'To see your notes on a computer, scan the QR code with it, or tap "Copy link" or "Share link" and open that link there.',
  'On the computer, sign in with the same Google account when the website asks.',
  'Nothing else to do: phone and computer sync whenever they are online.',
  'Prefer GitHub? Open "Use a GitHub repository instead" and follow the steps there.',
] as const;

const GITHUB_GUIDE_STEPS = [
  'On GitHub, create an empty private repository, for example scripta_data.',
  'Tap "Open GitHub token page". Choose "Only select repositories", pick that repository, keep Contents set to Read and write, and create the token.',
  'Enter your GitHub owner, repository and token below, then tap "Save & sync".',
] as const;

export default function SyncScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const sync = useSyncStatus();

  const [owner, setOwner] = useState('JeyaVardhan-L');
  const [repoName, setRepoName] = useState('scripta_data');
  const [token, setToken] = useState('');
  const [pairingLink, setPairingLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [provider, setProvider] = useState<'github' | 'drive' | null>(null);
  const [showGithub, setShowGithub] = useState(!driveAvailable);

  useEffect(() => {
    void getSyncConfig().then((cfg) => {
      setProvider(cfg?.provider ?? null);
      if (cfg?.provider === 'github') {
        setOwner(cfg.owner);
        setRepoName(cfg.repo);
      }
    });
    void getPairingLink().then(setPairingLink);
  }, [sync.configured]);

  const handleSaveAndSync = async () => {
    if (!owner.trim() || !repoName.trim() || token.trim().length < 10) {
      setMsg({ ok: false, text: 'Enter owner, repo, and a valid GitHub fine-grained token.' });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      await saveSyncConfig({ owner, repo: repoName, token });
      setToken('');
      setPairingLink(await getPairingLink());
      await syncNow();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setMsg({ ok: true, text: 'Sync configured.' });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const account = await signInToGoogle();
      if (!account) return;
      await saveDriveConfig(account);
      setPairingLink(await getPairingLink());
      await syncNow();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setMsg({ ok: true, text: `Syncing with Google Drive as ${account}.` });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = () => {
    Alert.alert(
      'Disconnect sync?',
      provider === 'drive'
        ? 'Signs this phone out of Google for Scripta. Your notes stay on the phone and in your Drive, and the encryption key is kept.'
        : 'Removes the GitHub token from this phone. Your local data and encryption key are kept.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Disconnect',
          style: 'destructive',
          onPress: async () => {
            await disconnectSync();
            setPairingLink(null);
            setMsg(null);
          },
        },
      ],
    );
  };

  const inputStyle = [styles.input, { color: p.ink, backgroundColor: p.panel, borderColor: p.lineStrong }];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: p.bg }}
      contentContainerStyle={{
        padding: SPACE[4],
        paddingBottom: insets.bottom + SPACE[10],
        gap: SPACE[4],
      }}
      showsVerticalScrollIndicator={false}
      decelerationRate="normal"
      keyboardShouldPersistTaps="handled"
    >
      <Guide id="sync" steps={SYNC_GUIDE_STEPS} />
      {sync.configured ? (
        <>
          <Panel>
            <Label>Status</Label>
            <View style={styles.statusRow}>
              <View
                style={[
                  styles.dot,
                  {
                    backgroundColor:
                      sync.phase === 'error'
                        ? p.danger
                        : sync.phase === 'offline' || sync.phase === 'syncing'
                          ? p.warn
                          : p.ok,
                  },
                ]}
              />
              <Text style={[styles.statusTitle, { color: p.ink }]}>
                {sync.phase.charAt(0).toUpperCase() + sync.phase.slice(1)}
              </Text>
              <Text style={[styles.repoText, { color: p.muted }]}>{sync.repoLabel}</Text>
            </View>
            {sync.lastSyncAt ? (
              <Text style={[styles.syncTimeLabel, { color: p.muted, marginTop: 4 }]}>
                Last sync <Text style={styles.monoText}>{formatDateTime(sync.lastSyncAt)}</Text>
              </Text>
            ) : null}
            {sync.lastError ? (
              <Text style={[styles.errText, { color: p.danger, marginTop: 6 }]}>{sync.lastError}</Text>
            ) : null}
            <View style={styles.btnRow}>
              <Button
                label={sync.phase === 'syncing' ? 'Syncing' : 'Sync now'}
                variant="tally"
                size="sm"
                icon="sync"
                loading={sync.phase === 'syncing'}
                disabled={sync.phase === 'syncing'}
                onPress={() => void syncNow()}
              />
              <Button label="Disconnect" variant="line" size="sm" danger onPress={handleDisconnect} />
            </View>
          </Panel>

          {pairingLink ? (
            <Panel style={styles.qrPanel}>
              <Label>Pair another browser</Label>
              <View style={styles.qrBox}>
                <QRCode value={pairingLink} size={200} color="#121211" backgroundColor="#ffffff" quietZone={12} />
              </View>
              <Text style={[styles.qrCaption, { color: p.muted }]}>
                Scan with your PC&apos;s camera or open the link on your PC once. That browser stays paired.
              </Text>
              <View style={styles.btnRow}>
                <Button
                  label="Copy link"
                  variant="line"
                  size="sm"
                  icon="copy-outline"
                  onPress={async () => {
                    await Clipboard.setStringAsync(pairingLink);
                    void Haptics.selectionAsync();
                    setMsg({ ok: true, text: 'Pairing link copied.' });
                  }}
                />
                <Button
                  label="Share link"
                  variant="line"
                  size="sm"
                  icon="share-outline"
                  onPress={() => void Share.share({ message: pairingLink, url: pairingLink })}
                />
              </View>
            </Panel>
          ) : null}
        </>
      ) : (
        <>
          {driveAvailable ? (
            <Panel>
              <Label>Google Drive</Label>
              <Text style={[styles.stepText, { color: p.ink, marginTop: SPACE[2] }]}>
                Sign in once and your notes sync to a hidden Scripta folder in your Google Drive, encrypted on this
                phone first. Nothing to create or copy.
              </Text>
              <View style={styles.btnRow}>
                <Button
                  label={busy ? 'Signing in…' : 'Sign in with Google'}
                  variant="tally"
                  icon="logo-google"
                  loading={busy}
                  disabled={busy}
                  onPress={() => void handleGoogle()}
                />
              </View>
            </Panel>
          ) : null}

          {driveAvailable ? (
            <Pressable
              onPress={() => setShowGithub((v) => !v)}
              accessibilityRole="button"
              accessibilityState={{ expanded: showGithub }}
              hitSlop={8}
            >
              <Text style={[styles.toggleText, { color: p.muted }]}>
                {showGithub ? 'Hide GitHub setup' : 'Use a GitHub repository instead'}
              </Text>
            </Pressable>
          ) : null}

          {showGithub ? (
            <Panel>
              <Label>GitHub repository</Label>
              <View style={styles.steps}>
                {GITHUB_GUIDE_STEPS.map((step, i) => (
                  <Text key={step} style={[styles.stepText, { color: p.ink }]}>
                    {i + 1}. {step}
                  </Text>
                ))}
              </View>

              <View style={styles.tokenBtnWrap}>
                <Button
                  label="Open GitHub token page"
                  variant="line"
                  size="sm"
                  icon="open-outline"
                  onPress={() => void Linking.openURL(tokenCreationUrl(owner.trim() || 'JeyaVardhan-L'))}
                />
              </View>

              <Label style={styles.fieldLabel}>Owner</Label>
              <TextInput
                value={owner}
                onChangeText={setOwner}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="JeyaVardhan-L"
                placeholderTextColor={p.faint}
                style={inputStyle}
              />

              <Label style={styles.fieldLabel}>Repository</Label>
              <TextInput
                value={repoName}
                onChangeText={setRepoName}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="scripta_data"
                placeholderTextColor={p.faint}
                style={inputStyle}
              />

              <Label style={styles.fieldLabel}>GitHub token</Label>
              <TextInput
                value={token}
                onChangeText={setToken}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="github_pat_…"
                placeholderTextColor={p.faint}
                style={inputStyle}
              />

              <View style={styles.btnRow}>
                <Button
                  label={busy ? 'Saving…' : 'Save & sync'}
                  variant="tally"
                  loading={busy}
                  disabled={busy}
                  onPress={() => void handleSaveAndSync()}
                />
              </View>
            </Panel>
          ) : null}
        </>
      )}

      {msg ? <Text style={[styles.msgText, { color: msg.ok ? p.ok : p.danger }]}>{msg.text}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: SPACE[2],
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.pill,
  },
  statusTitle: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
  },
  repoText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
  },
  syncTimeLabel: {
    fontFamily: FONTS.regular,
    fontSize: 13,
  },
  monoText: {
    fontFamily: FONTS.mono,
    fontSize: 11,
  },
  errText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
  },
  btnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACE[2],
    marginTop: SPACE[3],
  },
  qrPanel: {
    alignItems: 'center',
  },
  qrBox: {
    marginTop: SPACE[3],
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  qrCaption: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: SPACE[3],
  },
  steps: {
    marginTop: SPACE[2],
    gap: 6,
  },
  stepText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    lineHeight: 19,
  },
  tokenBtnWrap: {
    alignItems: 'flex-start',
    marginTop: SPACE[3],
  },
  fieldLabel: {
    marginTop: SPACE[4],
    marginBottom: SPACE[1],
  },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACE[3],
    paddingVertical: 9,
    fontFamily: FONTS.mono,
    fontSize: 14,
  },
  toggleText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    textDecorationLine: 'underline',
  },
  msgText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
  },
});
