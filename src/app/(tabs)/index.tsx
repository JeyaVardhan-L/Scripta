import { Ionicons } from '@expo/vector-icons';
import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { startOfLocalDay } from '../../core/dates';
import type { Item } from '../../core/types';
import * as repo from '../../db/repo';
import { getApiKey, getSettings, updateSettings, useSettings } from '../../services/settingsService';
import { useSyncStatus } from '../../services/syncService';
import { useCapture } from '../../services/useCapture';
import { usableModel } from '../../services/whisper';
import {
  Empty,
  ItemRow,
  SectionHeader,
  UpdateBanner,
  formatSyncStrap,
} from '../../ui/components';
import { useQuery } from '../../ui/hooks';
import { LevelMeter } from '../../ui/LevelMeter';
import { Logo } from '../../ui/Logo';
import { FONTS, RADIUS, SPACE, usePalette } from '../../ui/theme';
import { APP_NAME } from '../../core/brand';

const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function fmtElapsed(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function formatStrapDate(d: Date): string {
  const wd = WEEKDAYS_SHORT[d.getDay()] ?? 'Sun';
  const mon = MONTHS_SHORT[d.getMonth()] ?? 'Jan';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${wd} ${d.getDate()} ${mon} ${hh}:${mm}`;
}

export default function CaptureScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const { state, start, stop } = useCapture();
  const params = useLocalSearchParams<{ autostart?: string }>();
  const handled = useRef<string | null>(null);
  const settings = useSettings();
  const sync = useSyncStatus();
  const queue = useQuery(repo.queueCounts, { pending: 0, failed: 0 });
  const today = useQuery(() => repo.itemsSince(startOfLocalDay(Date.now())), []);
  const [setup, setSetup] = useState<{ model: boolean; key: boolean }>({ model: true, key: true });
  const [hiddenSavedAt, setHiddenSavedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => new Date());

  const showSaved = state.savedAt != null && hiddenSavedAt !== state.savedAt;
  const recording = state.phase === 'recording';
  const busy = state.phase === 'starting' || state.phase === 'saving';

  const pulseSv = useSharedValue(0);
  const pressScale = useSharedValue(1);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  // deep link / app shortcut / widget → start recording immediately
  useEffect(() => {
    if (params.autostart && handled.current !== params.autostart) {
      handled.current = params.autostart;
      void start();
    }
  }, [params.autostart, start]);

  useEffect(() => {
    if (params.autostart) return;
    let alive = true;
    Promise.all([getSettings(), getApiKey()]).then(([s, key]) => {
      if (!alive || s.onboarded) return;
      if (key) {
        void updateSettings({ onboarded: true });
      } else {
        router.push('/welcome');
      }
    });
    return () => {
      alive = false;
    };
  }, [params.autostart]);

  useEffect(() => {
    let alive = true;
    getApiKey().then((k) => alive && setSetup({ model: usableModel(settings.whisperModel) !== null, key: !!k }));
    return () => {
      alive = false;
    };
  }, [settings.whisperModel, state.phase]);

  useEffect(() => {
    if (!state.savedAt) return;
    const at = state.savedAt;
    const t = setTimeout(() => setHiddenSavedAt(at), 2000);
    return () => clearTimeout(t);
  }, [state.savedAt]);

  useEffect(() => {
    pulseSv.value = withTiming(recording ? state.level : 0, { duration: 80 });
  }, [pulseSv, recording, state.level]);

  const recordBtnAnimStyle = useAnimatedStyle(() => {
    const levelBoost = reducedMotion ? 1 : 1 + pulseSv.value * 0.035;
    return {
      transform: [{ scale: pressScale.value * levelBoost }],
    };
  });

  const pulseOverlayStyle = useAnimatedStyle(() => ({
    opacity: recording ? 0.12 + pulseSv.value * 0.35 : 0,
  }));

  const handleRecordPress = () => {
    if (recording) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      void stop();
    } else {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      void start();
    }
  };

  const renderTodayItem = useCallback(
    ({ item }: ListRenderItemInfo<Item>) => <ItemRow item={item} compact showTime />,
    [],
  );

  const keyExtractor = useCallback((item: Item) => item.id, []);

  const queueTotal = queue.pending + queue.failed;

  return (
    <View style={[styles.screen, { backgroundColor: p.bg, paddingTop: insets.top + SPACE[2] }]}>
      <View style={[styles.mastheadBlock, { borderBottomColor: p.line }]}>
        <View style={styles.mastheadRow}>
          <Logo size={30} />
          <Text style={[styles.masthead, { color: p.ink }]} numberOfLines={1} adjustsFontSizeToFit>
            {APP_NAME}
          </Text>
        </View>

        <View style={styles.strapRow}>
          <Text style={[styles.strapMono, { color: p.muted }]}>{formatStrapDate(now)}</Text>
          {queueTotal > 0 ? (
            <Pressable onPress={() => router.push('/queue')} hitSlop={6} accessibilityRole="button" accessibilityLabel="Open queue">
              <Text style={[styles.strapText, { color: queue.failed > 0 ? p.danger : p.warn }]}>
                <Text style={styles.strapCount}>{queueTotal}</Text> in queue
              </Text>
            </Pressable>
          ) : null}
          <Pressable onPress={() => router.push('/sync')} hitSlop={6} accessibilityRole="button" accessibilityLabel="Open sync settings">
            <Text style={[styles.strapText, { color: sync.phase === 'error' ? p.danger : p.muted }]}>
              {formatSyncStrap(sync)}
            </Text>
          </Pressable>
        </View>
      </View>

      <UpdateBanner />

      {!setup.model ? (
        <Pressable
          onPress={() => router.push('/settings')}
          accessibilityRole="button"
          accessibilityLabel="Download speech model in Settings"
          style={({ pressed }) => [
            styles.warningRow,
            { borderColor: p.line, backgroundColor: pressed ? p.panelHi : 'transparent' },
          ]}
        >
          <View style={[styles.warnDot, { backgroundColor: p.warn }]} />
          <Text style={[styles.warningText, { color: p.ink }]} numberOfLines={1}>
            Download speech model in Settings
          </Text>
          <Ionicons name="arrow-forward" size={14} color={p.muted} />
        </Pressable>
      ) : null}

      {!setup.key ? (
        <Pressable
          onPress={() => router.push('/settings')}
          accessibilityRole="button"
          accessibilityLabel="Add an AI key in Settings to sort notes"
          style={({ pressed }) => [
            styles.warningRow,
            { borderColor: p.line, backgroundColor: pressed ? p.panelHi : 'transparent' },
          ]}
        >
          <View style={[styles.warnDot, { backgroundColor: p.faint }]} />
          <Text style={[styles.warningText, { color: p.ink }]} numberOfLines={1}>
            Notes are saved plain. Add an AI key to sort them
          </Text>
          <Ionicons name="arrow-forward" size={14} color={p.muted} />
        </Pressable>
      ) : null}

      {!setup.model ? (
        <Text style={[styles.safeNote, { color: p.faint }]}>
          Recordings are saved safely on device until the speech model is ready.
        </Text>
      ) : null}

      <View style={[styles.deck, { borderBottomColor: p.line }]}>
        <LevelMeter level={state.level} active={recording} />

        <Pressable
          onPress={handleRecordPress}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={recording ? 'Stop recording' : 'Record a thought'}
          testID="record-button"
          onPressIn={() => {
            if (!reducedMotion && !busy) pressScale.value = withTiming(0.98, { duration: 90 });
          }}
          onPressOut={() => {
            if (!reducedMotion) pressScale.value = withTiming(1, { duration: 130 });
          }}
          style={styles.recordPress}
        >
          <Animated.View
            style={[
              styles.recordDot,
              {
                backgroundColor: recording ? p.tally : p.ink,
                opacity: busy ? 0.55 : 1,
              },
              recordBtnAnimStyle,
            ]}
          >
            <Animated.View
              pointerEvents="none"
              style={[styles.recordPulseOverlay, { backgroundColor: p.onTally }, pulseOverlayStyle]}
            />
            {recording ? (
              <View style={styles.recordStopContent}>
                <Text style={[styles.recordLabel, { color: p.onTally }]}>Stop</Text>
                <Text style={[styles.recordElapsed, { color: p.onTally }]}>{fmtElapsed(state.elapsedMs)}</Text>
              </View>
            ) : (
              <Text style={[styles.recordLabel, { color: p.bg }]}>
                {state.phase === 'starting'
                  ? 'Starting'
                  : state.phase === 'saving'
                    ? 'Saving'
                    : 'Record'}
              </Text>
            )}
          </Animated.View>
        </Pressable>

        <View style={styles.statusSlot}>
          {showSaved ? (
            <Animated.Text
              entering={reducedMotion ? undefined : FadeIn.duration(180)}
              exiting={reducedMotion ? undefined : FadeOut.duration(140)}
              style={[styles.savedLabel, { color: p.ok }]}
            >
              Saved
            </Animated.Text>
          ) : (
            <Text style={[styles.hintText, { color: recording ? p.ink : p.faint }]}>
              {recording
                ? 'Listening, stops after silence'
                : 'Tap to record, stops after a pause'}
            </Text>
          )}
        </View>

        {state.error ? <Text style={[styles.errorText, { color: p.danger }]}>{state.error}</Text> : null}
      </View>

      <View style={styles.rail}>
        <SectionHeader title="Today" count={today.length} />
        <FlashList
          data={today}
          keyExtractor={keyExtractor}
          renderItem={renderTodayItem}
          showsVerticalScrollIndicator={false}
          decelerationRate="normal"
          ListEmptyComponent={
            <Empty text="Nothing captured today yet." sub="Tap Record and speak." />
          }
          contentContainerStyle={styles.listContent}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  mastheadBlock: {
    paddingHorizontal: SPACE[4],
    paddingBottom: SPACE[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  mastheadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  masthead: {
    fontFamily: FONTS.serif,
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: -0.5,
    flexShrink: 1,
  },
  strapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
  },
  strapMono: {
    fontFamily: FONTS.mono,
    fontSize: 12,
  },
  strapText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  strapCount: {
    fontFamily: FONTS.mono,
  },
  warningRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: SPACE[4],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  warnDot: {
    width: 6,
    height: 6,
    borderRadius: RADIUS.pill,
  },
  warningText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  safeNote: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    paddingHorizontal: SPACE[4],
    paddingBottom: SPACE[2],
  },
  deck: {
    paddingHorizontal: SPACE[4],
    paddingTop: SPACE[4],
    paddingBottom: SPACE[4],
    borderBottomWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: SPACE[4],
  },
  recordPress: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordDot: {
    width: 96,
    height: 96,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  recordStopContent: {
    alignItems: 'center',
    gap: 2,
  },
  recordPulseOverlay: {
    ...StyleSheet.absoluteFill,
  },
  recordLabel: {
    fontFamily: FONTS.semibold,
    fontSize: 15,
  },
  recordElapsed: {
    fontFamily: FONTS.mono,
    fontSize: 13,
  },
  statusSlot: {
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  savedLabel: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
  },
  hintText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
  },
  errorText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: SPACE[3],
  },
  rail: {
    flex: 1,
  },
  listContent: {
    paddingBottom: SPACE[6],
  },
});
