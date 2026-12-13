import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  checkForUpdate,
  downloadAndInstall,
  formatBytes as formatUpdateBytes,
  useUpdate,
} from '../../services/updater';
import { Button } from '../../ui/components';
import { Guide } from '../../ui/Guide';
import { FONTS, RADIUS, SPACE, usePalette } from '../../ui/theme';

const UPDATES_GUIDE_STEPS = [
  'Tap "Check for updates" to see if a newer release is published on GitHub.',
  'When an update appears, tap "Download & install" to fetch the APK inside the app.',
  'Android asks once to allow installs from this app; your existing notes and settings stay on the phone.',
] as const;

export default function UpdatesSettingsScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const upd = useUpdate();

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
      <Guide id="updates" steps={UPDATES_GUIDE_STEPS} style={styles.guide} />
      <View style={styles.panelRowBetween}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.smallText, { color: p.ink }]}>
            Current{' '}
            <Text style={styles.monoText}>
              v{upd.current} ({upd.currentCode})
            </Text>
          </Text>
          {upd.phase === 'none' ? (
            <Text style={[styles.smallText, { color: p.ok, marginTop: 4 }]}>Up to date</Text>
          ) : null}
          {upd.phase === 'error' && upd.error ? (
            <Text style={[styles.smallText, { color: p.danger, marginTop: 4 }]}>{upd.error}</Text>
          ) : null}
        </View>
        <Button
          label={upd.phase === 'checking' ? 'Checking' : 'Check for updates'}
          variant="line"
          size="sm"
          loading={upd.phase === 'checking'}
          disabled={upd.phase === 'checking' || upd.phase === 'downloading'}
          onPress={() => void checkForUpdate({ force: true })}
        />
      </View>

      {(upd.phase === 'available' || upd.phase === 'downloading' || upd.phase === 'installing') && upd.latest ? (
        <View style={[styles.updateBox, { borderTopColor: p.line }]}>
          <Text style={[styles.monoText, { color: p.ok }]}>
            v{upd.latest.version} ({formatUpdateBytes(upd.latest.sizeBytes)})
          </Text>
          {upd.latest.notes.trim() ? (
            <Text style={[styles.smallText, { color: p.muted, marginTop: 4 }]}>{upd.latest.notes.trim()}</Text>
          ) : null}
          {upd.phase === 'downloading' || upd.phase === 'installing' ? (
            <View style={[styles.progressTrack, { backgroundColor: p.line }]}>
              <View
                style={[styles.progressFill, { width: `${Math.round(upd.progress * 100)}%`, backgroundColor: p.ok }]}
              />
            </View>
          ) : null}
          <Text style={[styles.hintText, { color: p.muted, marginTop: SPACE[3], marginBottom: 0 }]}>
            Android will ask once to allow installs from Scripta. Your notes stay on the phone.
          </Text>
          <View style={styles.btnRow}>
            <Button
              label={
                upd.phase === 'downloading'
                  ? `Downloading ${Math.round(upd.progress * 100)}%`
                  : upd.phase === 'installing'
                    ? 'Installing'
                    : 'Download & install'
              }
              variant="solid"
              size="sm"
              loading={upd.phase === 'downloading' || upd.phase === 'installing'}
              disabled={upd.phase === 'downloading' || upd.phase === 'installing'}
              onPress={() => void downloadAndInstall()}
            />
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  guide: {
    marginBottom: SPACE[4],
  },
  panelRowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE[2],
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
  updateBox: {
    marginTop: SPACE[3],
    paddingTop: SPACE[3],
    borderTopWidth: StyleSheet.hairlineWidth,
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
});
