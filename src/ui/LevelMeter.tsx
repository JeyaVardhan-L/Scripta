import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { FONTS, RADIUS, usePalette } from './theme';

const SEGMENTS = 28;
const TALLY_START = 23; // last 5 segments are signal yellow
function segmentColor(index: number, tally: string, ink: string): string {
  return index >= TALLY_START ? tally : ink;
}

interface SegmentProps {
  index: number;
  rowScale: number;
  color: string;
  levelSv: SharedValue<number>;
  peakSv: SharedValue<number>;
  activeSv: SharedValue<number>;
}

const MeterSegment = React.memo(function MeterSegment({
  index,
  rowScale,
  color,
  levelSv,
  peakSv,
  activeSv,
}: SegmentProps) {
  const threshold = (index + 0.5) / SEGMENTS;
  const peakBand = 1 / SEGMENTS;

  const animStyle = useAnimatedStyle(() => {
    const isActive = activeSv.value > 0.5;
    if (!isActive) {
      return { opacity: 0.12 };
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
  const levelSv = useSharedValue(0);
  const peakSv = useSharedValue(0);
  const activeSv = useSharedValue(active ? 1 : 0);
  const peakRef = useRef(0);
  const peakHoldUntilRef = useRef(0);

  useEffect(() => {
    activeSv.set(active ? 1 : 0);
    if (!active) {
      peakRef.current = 0;
      peakHoldUntilRef.current = 0;
      levelSv.set(withTiming(0, { duration: 180 }));
      peakSv.set(withTiming(0, { duration: 240 }));
    }
  }, [active, activeSv, levelSv, peakSv]);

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
              color={segmentColor(i, p.tally, p.ink)}
              levelSv={levelSv}
              peakSv={peakSv}
              activeSv={activeSv}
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
              color={segmentColor(i, p.tally, p.ink)}
              levelSv={levelSv}
              peakSv={peakSv}
              activeSv={activeSv}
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
