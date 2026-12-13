import { useEffect, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FONTS, RADIUS, SPACE, usePalette } from './theme';

/** One-line "Moved to trash · Undo" bar. Any screen can call showUndo(); the root layout renders it. */
interface UndoState {
  id: number;
  message: string;
  undo: (() => void) | null;
}

let state: UndoState = { id: 0, message: '', undo: null };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function showUndo(message: string, undo: () => void): void {
  state = { id: state.id + 1, message, undo };
  emit();
}

function hide(id: number) {
  if (state.id !== id) return;
  state = { ...state, undo: null };
  emit();
}

export function UndoBar() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const s = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );

  useEffect(() => {
    if (!s.undo) return;
    const t = setTimeout(() => hide(s.id), 5000);
    return () => clearTimeout(t);
  }, [s]);

  if (!s.undo) return null;
  return (
    <Animated.View
      key={s.id}
      entering={reducedMotion ? undefined : FadeInDown.duration(160)}
      exiting={reducedMotion ? undefined : FadeOutDown.duration(120)}
      style={[styles.wrap, { bottom: insets.bottom + 76 }]}
      pointerEvents="box-none"
    >
      <View style={[styles.bar, { backgroundColor: p.ink }]} accessibilityLiveRegion="polite">
        <Text style={[styles.msg, { color: p.bg }]} numberOfLines={1}>
          {s.message}
        </Text>
        <Pressable
          onPress={() => {
            s.undo?.();
            hide(s.id);
          }}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Undo"
          style={styles.btn}
        >
          <Text style={[styles.undo, { color: p.bg }]}>Undo</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: SPACE[4], right: SPACE[4] },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.sm,
    paddingLeft: SPACE[4],
    minHeight: 48,
  },
  msg: { flex: 1, fontFamily: FONTS.regular, fontSize: 15 },
  btn: { paddingHorizontal: SPACE[4], minHeight: 48, justifyContent: 'center' },
  undo: { fontFamily: FONTS.semibold, fontSize: 15, textDecorationLine: 'underline' },
});
