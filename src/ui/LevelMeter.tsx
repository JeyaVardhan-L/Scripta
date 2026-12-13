import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SPECTRUM } from '../core/design';
import { FONTS, RADIUS, usePalette } from './theme';

const SEGMENTS = 28;
const TALLY_START = 23; // last 5 segments are tally red
const BODY_COLORS = [
  SPECTRUM[7], // violet
  SPECTRUM[6], // blue
  SPECTRUM[5], // cyan
  SPECTRUM[4], // green
  SPECTRUM[3], // yellow
  SPECTRUM[2], // amber
  SPECTRUM[1], // orange
] as const;

function segmentColor(index: number, tally: string): string {
  if (index >= TALLY_START) return tally;
  const bucket = Math.min(
    BODY_COLORS.length - 1,
    Math.floor((index / TALLY_START) * BODY_COLORS.length),
  );
  return BODY_COLORS[bucket] ?? SPECTRUM[4];
}

interface SegmentProps {
  index: number;
  rowScale: number;
  color: string;
  levelSv: SharedValue<number>;
  peakSv: SharedValue<number>;
  activeSv: SharedValue<number>;
  breatheSv: SharedValue<number>;
}

const MeterSegment = React.memo(function MeterSegment({
  index,
  rowScale,
  color,
  levelSv,
  peakSv,
  activeSv,
  breatheSv,
}: SegmentProps) {
  const threshold = (index + 0.5) / SEGMENTS;
  const peakBand = 1 / SEGMENTS;

  const animStyle = useAnimatedStyle(() => {
    const isActive = activeSv.value > 0.5;
    if (!isActive) {
      // Subtle idle breathing across the first few segments
      const idleZone = index < 6 ? (1 - index / 6) * 0.14 * breatheSv.value : 0;
      return { opacity: 0.11 + idleZone };
    }
    const lvl = Math.min(1, levelSv.value * rowScale);
    const pk = Math.min(1, peakSv.value * rowScale);
    const lit = lvl >= threshold;
    const isPeakTick = pk >= threshold && pk < threshold + peakBand * 1.5;
    const opacity = lit ? 1 : isPeakTick ? 0.92 : 0.12;
    return { opacity };
  });

  return <Animated.View style={[styles.segment, { backgroundColor: color }, animStyle]} />;
});

const INDICES = Array.from({ length: SEGMENTS }, (_, i) => i);

export function LevelMeter({ level, active }: { level: number; active: boolean }) {
  const p = usePalette();
  const reducedMotion = useReducedMotion();
  const levelSv = useSharedValue(0);
  const peakSv = useSharedValue(0);
  const activeSv = useSharedValue(active ? 1 : 0);
  const breatheSv = useSharedValue(0);
  const peakRef = useRef(0);
  const peakHoldUntilRef = useRef(0);

  useEffect(() => {
    activeSv.set(active ? 1 : 0);
    if (!active) {
      peakRef.current = 0;
      peakHoldUntilRef.current = 0;
      levelSv.set(withTiming(0, { duration: 180 }));
      peakSv.set(withTiming(0, { duration: 240 }));
      if (reducedMotion) {
        cancelAnimation(breatheSv);
        breatheSv.set(0.4);
      } else {
        breatheSv.set(
          withRepeat(withSequence(withTiming(1, { duration: 1800 }), withTiming(0.15, { duration: 1800 })), -1, true),
        );
      }
    } else {
      cancelAnimation(breatheSv);
      breatheSv.set(0);
    }
  }, [active, activeSv, breatheSv, levelSv, peakSv, reducedMotion]);

  useEffect(() => {
    if (!active) return;
    const clamped = Math.max(0, Math.min(1, level));
    levelSv.set(withTiming(clamped, { duration: 75 }));
    const now = Date.now();
    if (clamped >= peakRef.current || now >= peakHoldUntilRef.current) {
      peakRef.current = clamped;
      peakHoldUntilRef.current = now + 600;
      peakSv.set(withSequence(withTiming(clamped, { duration: 25 }), withDelay(600, withTiming(0, { duration: 320 }))));
    }
  }, [active, level, levelSv, peakSv]);


  return (
    <View style={styles.wrap} accessibilityLabel={active ? 'Audio input level meter active' : 'Audio input level meter idle'}>
      <View style={styles.rowWrap}>
        <Text style={[styles.ch, { color: p.faint }]}>L</Text>
        <View style={styles.row}>
          {INDICES.map((i) => (
            <MeterSegment
              key={`L-${i}`}
              index={i}
              rowScale={1}
              color={segmentColor(i, p.tally)}
              levelSv={levelSv}
              peakSv={peakSv}
              activeSv={activeSv}
              breatheSv={breatheSv}
            />
          ))}
        </View>
      </View>
      <View style={styles.rowWrap}>
        <Text style={[styles.ch, { color: p.faint }]}>R</Text>
        <View style={styles.row}>
          {INDICES.map((i) => (
            <MeterSegment
              key={`R-${i}`}
              index={i}
              rowScale={0.94}
              color={segmentColor(i, p.tally)}
              levelSv={levelSv}
              peakSv={peakSv}
              activeSv={activeSv}
              breatheSv={breatheSv}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: 5,
  },
  rowWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ch: {
    fontFamily: FONTS.semibold,
    fontSize: 11,
    width: 10,
    textAlign: 'right',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  segment: {
    width: 6,
    height: 14,
    borderRadius: RADIUS.xs,
  },
});
