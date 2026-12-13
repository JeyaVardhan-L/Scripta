import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import React, { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatDateTime, formatTime } from '../core/dates';
import type { Capture } from '../core/types';
import * as repo from '../db/repo';
import { retryAll, retryOne } from '../services/pipeline';
import { Button, Empty } from '../ui/components';
import { Guide } from '../ui/Guide';
import { useQuery } from '../ui/hooks';
import { FONTS, RADIUS, SPACE, usePalette } from '../ui/theme';

const QUEUE_GUIDE_STEPS = [
  '"Waiting to transcribe" means the audio is saved on your phone and waiting for the downloaded Whisper speech model to turn it into text.',
  '"Waiting for AI" means the transcript is ready and waiting for a network connection or your AI provider to sort it.',
  '"Failed" means transcription or sorting hit an error (shown below the item). Tap "Retry" on one item or "Retry all now" at the top to try again; tap "Show history" to view processed items.',
] as const;

const STATUS_LABEL: Record<Capture['status'], string> = {
  recording: 'Recording',
  recorded: 'Waiting to transcribe',
  transcribed: 'Waiting for AI',
  processed: 'Processed',
  failed: 'Failed',
};

const QueueRow = React.memo(function QueueRow({ capture: c }: { capture: Capture }) {
  const p = usePalette();
  const reducedMotion = useReducedMotion();
  const stripe = c.status === 'failed' ? p.danger : c.status === 'processed' ? p.ok : p.warn;
  const canRetry = c.status === 'failed' || c.status === 'recorded' || c.status === 'transcribed';

  return (
    <Animated.View
      entering={reducedMotion ? undefined : FadeIn.duration(180)}
      exiting={reducedMotion ? undefined : FadeOut.duration(140)}
      layout={reducedMotion ? undefined : LinearTransition.duration(200)}
      style={[styles.row, { borderBottomColor: p.line }]}
    >
      <View style={[styles.stripe, { backgroundColor: stripe }]} />
      <View style={styles.rowContent}>
        <View style={styles.rowTop}>
          <Text style={[styles.statusText, { color: stripe }]}>{STATUS_LABEL[c.status]}</Text>
          <Text style={[styles.monoTime, { color: p.faint }]}>{formatDateTime(c.created_at)}</Text>
        </View>

        {c.transcript != null ? (
          <Text style={[styles.transcript, { color: p.ink }]} numberOfLines={4}>
            {c.transcript || '(silence)'}
          </Text>
        ) : null}

        {c.error ? (
          <Text style={[styles.error, { color: c.status === 'failed' ? p.danger : p.muted }]}>{c.error}</Text>
        ) : null}

        {c.next_attempt_at && c.status !== 'failed' ? (
          <Text style={[styles.nextTryText, { color: p.faint, marginTop: 4 }]}>
            Next try <Text style={styles.monoTime}>{formatTime(c.next_attempt_at)}</Text>
          </Text>
        ) : null}

        {canRetry ? (
          <View style={styles.retryWrap}>
            <Button label="Retry" variant="line" size="sm" onPress={() => void retryOne(c.id)} />
          </View>
        ) : null}
      </View>
    </Animated.View>
  );
});

export default function QueueScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const [showDone, setShowDone] = useState(false);
  const caps = useQuery(
    () => repo.listCaptures(showDone ? undefined : ['recording', 'recorded', 'transcribed', 'failed'], 200),
    [],
    [showDone],
  );
  const [busy, setBusy] = useState(false);

  const renderItem = useCallback(({ item }: ListRenderItemInfo<Capture>) => <QueueRow capture={item} />, []);
  const keyExtractor = useCallback((c: Capture) => c.id, []);

  return (
    <View style={[styles.screen, { backgroundColor: p.bg }]}>
      <View style={[styles.bar, { borderBottomColor: p.line }]}>
        <Button
          label={busy ? 'Working…' : 'Retry all now'}
          variant="tally"
          size="sm"
          icon="refresh"
          loading={busy}
          disabled={busy}
          onPress={() => {
            setBusy(true);
            void retryAll().finally(() => setBusy(false));
          }}
        />
        <Button
          label={showDone ? 'Hide processed' : 'Show history'}
          variant="line"
          size="sm"
          onPress={() => setShowDone((v) => !v)}
        />
      </View>

      <FlashList
        data={caps}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        showsVerticalScrollIndicator={false}
        decelerationRate="normal"
        contentContainerStyle={{ paddingBottom: insets.bottom + SPACE[6] }}
        ListHeaderComponent={
          <View style={styles.guideWrap}>
            <Guide id="queue" steps={QUEUE_GUIDE_STEPS} />
          </View>
        }
        ListEmptyComponent={<Empty text="Nothing waiting. Every recording has been processed." />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  guideWrap: {
    paddingHorizontal: SPACE[4],
    paddingTop: SPACE[3],
    paddingBottom: SPACE[2],
  },
  bar: {
    flexDirection: 'row',
    gap: SPACE[2],
    paddingHorizontal: SPACE[4],
    paddingVertical: SPACE[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    paddingVertical: SPACE[3],
    paddingRight: SPACE[4],
    paddingLeft: SPACE[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  stripe: {
    width: 2,
    alignSelf: 'stretch',
    borderRadius: RADIUS.xs,
  },
  rowContent: {
    flex: 1,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusText: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
  },
  nextTryText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
  },
  monoTime: {
    fontFamily: FONTS.mono,
    fontSize: 11,
  },
  transcript: {
    fontFamily: FONTS.serif,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 6,
  },
  error: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 6,
  },
  retryWrap: {
    alignSelf: 'flex-start',
    marginTop: SPACE[2],
  },
});
