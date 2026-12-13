import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ensureNotificationPermission, rescheduleDigest } from '../../services/digest';
import { updateSettings, useSettings } from '../../services/settingsService';
import { Label } from '../../ui/components';
import { Guide } from '../../ui/Guide';
import { FONTS, RADIUS, SPACE, usePalette } from '../../ui/theme';

const DIGEST_GUIDE_STEPS = [
  'Turn on the switch to receive a daily notification with today’s counts and your top recurring open thought.',
  'Android asks for notification permission if it is not enabled yet.',
  'Use the − and + buttons under "Time (24h)" to choose when the digest arrives (minutes step by 15).',
] as const;

export default function DigestSettingsScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const s = useSettings();

  const saveTime = async (digestHour: number, digestMinute: number) => {
    await updateSettings({ digestHour, digestMinute });
    if (s.digestEnabled) await ensureNotificationPermission();
    void rescheduleDigest();
  };

  const stepHour = (delta: 1 | -1) => {
    const next = (s.digestHour + (delta === 1 ? 1 : 23)) % 24;
    void saveTime(next, s.digestMinute);
  };

  const stepMinute = (delta: 1 | -1) => {
    const m = s.digestMinute;
    const next =
      delta === 1 ? ((Math.floor(m / 15) + 1) * 15) % 60 : m % 15 === 0 ? (m + 45) % 60 : Math.floor(m / 15) * 15;
    void saveTime(s.digestHour, next);
  };

  const stepBtnStyle = [styles.stepBtn, { backgroundColor: p.panel, borderColor: p.lineStrong }];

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
      <Guide id="digest" steps={DIGEST_GUIDE_STEPS} style={styles.guide} />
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
                'Allow notifications for Scripta in Android settings to get the digest.',
              );
              return;
            }
            await updateSettings({ digestEnabled: v });
            void rescheduleDigest();
          }}
        />
      </View>

      <Label style={styles.fieldLabel}>Time (24h)</Label>
      <View style={styles.steppersRow}>
        <View style={styles.stepperGroup}>
          <Pressable
            onPress={() => stepHour(-1)}
            accessibilityRole="button"
            accessibilityLabel="Decrease hour"
            style={({ pressed }) => [stepBtnStyle, pressed && { backgroundColor: p.panelHi }]}
          >
            <Text style={[styles.stepBtnText, { color: p.ink }]}>−</Text>
          </Pressable>
          <Text style={[styles.monoValue, { color: p.ink }]}>{String(s.digestHour).padStart(2, '0')}</Text>
          <Pressable
            onPress={() => stepHour(1)}
            accessibilityRole="button"
            accessibilityLabel="Increase hour"
            style={({ pressed }) => [stepBtnStyle, pressed && { backgroundColor: p.panelHi }]}
          >
            <Text style={[styles.stepBtnText, { color: p.ink }]}>+</Text>
          </Pressable>
        </View>

        <Text style={[styles.colon, { color: p.muted }]}>:</Text>

        <View style={styles.stepperGroup}>
          <Pressable
            onPress={() => stepMinute(-1)}
            accessibilityRole="button"
            accessibilityLabel="Decrease minute"
            style={({ pressed }) => [stepBtnStyle, pressed && { backgroundColor: p.panelHi }]}
          >
            <Text style={[styles.stepBtnText, { color: p.ink }]}>−</Text>
          </Pressable>
          <Text style={[styles.monoValue, { color: p.ink }]}>{String(s.digestMinute).padStart(2, '0')}</Text>
          <Pressable
            onPress={() => stepMinute(1)}
            accessibilityRole="button"
            accessibilityLabel="Increase minute"
            style={({ pressed }) => [stepBtnStyle, pressed && { backgroundColor: p.panelHi }]}
          >
            <Text style={[styles.stepBtnText, { color: p.ink }]}>+</Text>
          </Pressable>
        </View>
      </View>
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
  fieldLabel: {
    marginTop: SPACE[4],
    marginBottom: SPACE[2],
  },
  steppersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[2],
  },
  stepperGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[2],
  },
  stepBtn: {
    minWidth: 44,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    fontFamily: FONTS.medium,
    fontSize: 18,
  },
  monoValue: {
    fontFamily: FONTS.mono,
    fontSize: 22,
    minWidth: 34,
    textAlign: 'center',
  },
  colon: {
    fontFamily: FONTS.mono,
    fontSize: 22,
    marginHorizontal: 2,
  },
});
