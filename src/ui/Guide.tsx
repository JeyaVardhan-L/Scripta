import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { kvStore } from '../db/database';
import { FONTS, RADIUS, SPACE, usePalette } from './theme';

export interface GuideProps {
  id: string;
  title?: string;
  steps: readonly string[];
  style?: StyleProp<ViewStyle>;
}

export function Guide({ id, title = 'How this works', steps, style }: GuideProps) {
  const p = usePalette();
  const [open, setOpen] = useState(true);
  const touchedRef = useRef(false);

  useEffect(() => {
    let active = true;
    touchedRef.current = false;
    void kvStore.get(`guide.${id}`).then((val) => {
      if (!active || touchedRef.current) return;
      if (val === '0') setOpen(false);
      else if (val === '1') setOpen(true);
    });
    return () => {
      active = false;
    };
  }, [id]);

  const toggle = () => {
    touchedRef.current = true;
    const next = !open;
    setOpen(next);
    void kvStore.set(`guide.${id}`, next ? '1' : '0');
  };

  return (
    <View style={[styles.wrap, { backgroundColor: p.panel, borderColor: p.line }, style]}>
      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.header, pressed && { backgroundColor: p.panelHi }]}
      >
        <Text style={[styles.title, { color: p.ink }]}>{title}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={p.muted} />
      </Pressable>

      {open ? (
        <View style={[styles.body, { borderTopColor: p.line }]}>
          {steps.map((step, idx) => (
            <View key={idx} style={styles.stepRow}>
              <Text style={[styles.stepNum, { color: p.faint }]}>{idx + 1}.</Text>
              <Text style={[styles.stepText, { color: p.ink }]}>{step}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE[3],
    paddingHorizontal: SPACE[4],
    paddingVertical: SPACE[3],
  },
  title: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
  },
  body: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: SPACE[4],
    paddingVertical: SPACE[3],
    gap: SPACE[2],
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACE[2],
  },
  stepNum: {
    fontFamily: FONTS.mono,
    fontSize: 12,
    lineHeight: 22,
    minWidth: 20,
  },
  stepText: {
    flex: 1,
    fontFamily: FONTS.serif,
    fontSize: 15,
    lineHeight: 22,
  },
});
