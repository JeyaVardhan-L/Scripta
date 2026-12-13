import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { usePalette } from './theme';

/**
 * Rolling voice waveform: every level reading becomes a bar that enters on the right and
 * drifts left, mirrored around a centre line, so you can see your last few seconds of speech.
 * Idle, it rests as a row of short ticks.
 */
const BARS = 44;
const HEIGHT = 56;
const MIN = 2;
const SAMPLE_MS = 90;
const IDLE: number[] = Array(BARS).fill(0);

const Bar = React.memo(function Bar({ value, color, smooth }: { value: number; color: string; smooth: boolean }) {
  const h = useSharedValue(MIN);
  useEffect(() => {
    const target = Math.max(MIN, value * HEIGHT);
    h.set(smooth ? withTiming(target, { duration: SAMPLE_MS }) : target);
  }, [value, smooth, h]);
  const style = useAnimatedStyle(() => ({ height: h.value }));
  return <Animated.View style={[styles.bar, { backgroundColor: color }, style]} />;
});

export function LevelMeter({ level, active }: { level: number; active: boolean }) {
  const p = usePalette();
  const reducedMotion = useReducedMotion();
  const [history, setHistory] = useState<number[]>(() => Array(BARS).fill(0));
  const latest = useRef(0);
  useEffect(() => {
    latest.current = level;
  }, [level]);

  useEffect(() => {
    if (!active) return;
    let first = true; // each recording starts from a flat line
    const t = setInterval(() => {
      // speech level is roughly logarithmic already; a small curve keeps quiet speech visible
      const v = Math.pow(Math.max(0, Math.min(1, latest.current)), 0.8);
      setHistory((h) => [...(first ? IDLE : h).slice(1), v]);
      first = false;
    }, SAMPLE_MS);
    return () => clearInterval(t);
  }, [active]);

  return (
    <View
      style={styles.wrap}
      accessibilityRole="image"
      accessibilityLabel={active ? 'Your voice, live' : 'Voice meter, idle'}
    >
      <View style={[styles.axis, { backgroundColor: p.line }]} />
      {history.map((v, i) => {
        // the newest few bars carry the accent; older ones fade toward the left
        const recent = i >= BARS - 3;
        const color = !active ? p.lineStrong : recent ? p.tally : p.ink;
        return (
          <View key={i} style={[styles.slot, { opacity: active ? 0.35 + (0.65 * i) / BARS : 1 }]}>
            <Bar value={active ? v : 0} color={color} smooth={!reducedMotion} />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    height: HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    alignSelf: 'stretch',
  },
  axis: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth, top: HEIGHT / 2 },
  slot: { height: HEIGHT, justifyContent: 'center' },
  bar: { width: 3, borderRadius: 1.5 },
});
