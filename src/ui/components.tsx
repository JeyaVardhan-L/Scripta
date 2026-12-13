import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React, { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type AccessibilityState,
  type Insets,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import ReanimatedSwipeable, {
  SwipeDirection,
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { describeDueDate, formatTime, localDateString } from '../core/dates';
import type { Item, ItemType } from '../core/types';
import { showUndo } from './UndoBar';
import * as repo from '../db/repo';
import { useSyncStatus } from '../services/syncService';
import { formatBytes, useUpdate } from '../services/updater';
import { useQuery } from './hooks';
import { FONTS, RADIUS, SPACE, TYPE_META, usePalette, useTypeColor } from './theme';

export function TypeIcon({ type, size = 16 }: { type: ItemType; size?: number }) {
  const typeColor = useTypeColor();
  const meta = TYPE_META[type];
  return <Ionicons name={meta.icon as keyof typeof Ionicons.glyphMap} size={size} color={typeColor(type)} />;
}

export interface PressableScaleProps {
  children: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  hitSlop?: number | Insets;
  accessibilityRole?: 'button' | 'link' | 'checkbox' | 'none';
  accessibilityLabel?: string;
  accessibilityState?: AccessibilityState;
  testID?: string;
}

export function PressableScale({
  children,
  onPress,
  disabled,
  style,
  hitSlop,
  accessibilityRole = 'button',
  accessibilityLabel,
  accessibilityState,
  testID,
}: PressableScaleProps) {
  const scale = useSharedValue(1);
  const reducedMotion = useReducedMotion();

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={hitSlop}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState}
      testID={testID}
      onPressIn={() => {
        if (!reducedMotion && !disabled) {
          scale.set(withTiming(0.98, { duration: 90 }));
        }
      }}
      onPressOut={() => {
        if (!reducedMotion) {
          scale.set(withTiming(1, { duration: 130 }));
        }
      }}
    >
      <Animated.View style={[style, animStyle]}>{children}</Animated.View>
    </Pressable>
  );
}

export function Label({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  const p = usePalette();
  return <Text style={[styles.label, { color: p.muted }, style]}>{children}</Text>;
}

export function Panel({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const p = usePalette();
  return <View style={[styles.panel, { backgroundColor: p.panel, borderColor: p.line }, style]}>{children}</View>;
}

export function Row({
  children,
  onPress,
  last = false,
  style,
  accessibilityLabel,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  last?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const p = usePalette();
  const baseStyle = [styles.genericRow, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.line }, style];
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={({ pressed }) => [baseStyle, pressed && { backgroundColor: p.panelHi }]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={baseStyle}>{children}</View>;
}

export type ButtonVariant = 'tally' | 'solid' | 'line' | 'quiet';

export function Button({
  label,
  onPress,
  variant = 'line',
  icon,
  disabled = false,
  loading = false,
  danger = false,
  size = 'md',
  style,
  accessibilityLabel,
  testID,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  loading?: boolean;
  danger?: boolean;
  size?: 'sm' | 'md';
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  testID?: string;
}) {
  const p = usePalette();
  const isSolidTally = variant === 'tally';
  const isSolidInk = variant === 'solid';
  const isLine = variant === 'line';

  const bg = isSolidTally ? p.tally : isSolidInk ? p.ink : 'transparent';
  const borderColor = isLine ? (danger ? p.danger : p.lineStrong) : 'transparent';
  const fg = isSolidTally ? p.onTally : isSolidInk ? p.bg : danger ? p.danger : variant === 'quiet' ? p.muted : p.ink;

  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled || loading }}
      testID={testID}
      style={[
        styles.btn,
        size === 'sm' ? styles.btnSm : styles.btnMd,
        { backgroundColor: bg, borderColor, borderWidth: isLine ? 1 : 0, opacity: disabled ? 0.42 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : icon ? (
        <Ionicons name={icon} size={size === 'sm' ? 14 : 16} color={fg} />
      ) : null}
      <Text style={[styles.btnText, size === 'sm' && styles.btnTextSm, { color: fg }]}>{label}</Text>
    </PressableScale>
  );
}

export function Chip({
  label,
  active,
  onPress,
  icon,
  dotColor,
  style,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  icon?: React.ReactNode;
  dotColor?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const p = usePalette();
  const handlePress = () => {
    void Haptics.selectionAsync();
    onPress();
  };
  return (
    <PressableScale
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
      style={[
        styles.chip,
        {
          backgroundColor: active ? p.ink : p.panel,
          borderColor: active ? p.ink : p.lineStrong,
        },
        style,
      ]}
    >
      {dotColor ? <View style={[styles.chipDot, { backgroundColor: dotColor }]} /> : null}
      {icon}
      <Text style={[styles.chipText, { color: active ? p.bg : p.muted }]}>{label}</Text>
    </PressableScale>
  );
}

export const SectionHeader = React.memo(function SectionHeader({
  title,
  count,
  type,
  style,
}: {
  title: string;
  count?: number;
  type?: ItemType | null;
  style?: StyleProp<ViewStyle>;
}) {
  const p = usePalette();
  return (
    <View style={[styles.sectionHeader, { backgroundColor: p.bg, borderBottomColor: p.line }, style]}>
      <View style={styles.sectionLeft}>
        {type ? <TypeIcon type={type} size={13} /> : null}
        <Text style={[styles.sectionTitle, { color: p.muted }]}>{title}</Text>
        {count != null ? <Text style={[styles.sectionCount, { color: p.faint }]}>{count}</Text> : null}
      </View>
    </View>
  );
});

export function Empty({ text, sub }: { text: string; sub?: string }) {
  const p = usePalette();
  return (
    <View style={styles.emptyWrap}>
      <Text style={[styles.emptyText, { color: p.muted }]}>{text}</Text>
      {sub ? <Text style={[styles.emptySub, { color: p.faint }]}>{sub}</Text> : null}
    </View>
  );
}

export function QueuePill() {
  const p = usePalette();
  const q = useQuery(repo.queueCounts, { pending: 0, failed: 0 });
  if (!q.pending && !q.failed) return null;
  const failed = q.failed > 0;
  const tone = failed ? p.danger : p.warn;
  return (
    <PressableScale
      onPress={() => router.push('/queue')}
      accessibilityLabel="Open processing queue"
      style={[styles.pill, { borderColor: failed ? p.danger : p.lineStrong, backgroundColor: p.panel }]}
    >
      <View style={[styles.pillDot, { backgroundColor: tone }]} />
      {q.pending ? (
        <Text style={[styles.pillText, { color: failed ? p.danger : p.ink }]}>
          <Text style={styles.pillCount}>{q.pending}</Text> queued
        </Text>
      ) : null}
      {q.failed ? (
        <Text style={[styles.pillText, { color: p.danger }]}>
          <Text style={styles.pillCount}>{q.failed}</Text> failed
        </Text>
      ) : null}
    </PressableScale>
  );
}

function formatAgo(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function formatSyncStrap(sync: ReturnType<typeof useSyncStatus>): string {
  if (!sync.configured || sync.phase === 'off') return 'Sync off';
  if (sync.phase === 'syncing') return 'Syncing';
  if (sync.phase === 'offline') return 'Offline';
  if (sync.phase === 'error') return 'Sync error';
  if (sync.lastSyncAt) return `Synced ${formatAgo(sync.lastSyncAt)}`;
  return 'Sync ready';
}

export function SyncBadge() {
  const p = usePalette();
  const sync = useSyncStatus();
  const dotColor =
    sync.phase === 'error'
      ? p.danger
      : sync.phase === 'offline' || sync.phase === 'syncing'
        ? p.warn
        : sync.configured
          ? p.ok
          : p.faint;

  return (
    <PressableScale
      onPress={() => router.push('/sync')}
      accessibilityLabel="Open sync settings"
      style={[styles.pill, { borderColor: p.lineStrong, backgroundColor: p.panel }]}
    >
      <View style={[styles.pillDot, { backgroundColor: dotColor }]} />
      <Text style={[styles.pillText, { color: sync.phase === 'error' ? p.danger : p.muted }]}>
        {formatSyncStrap(sync)}
      </Text>
    </PressableScale>
  );
}

export function UpdateBanner({ onPress }: { onPress?: () => void }) {
  const p = usePalette();
  const u = useUpdate();
  const active = (u.phase === 'available' || u.phase === 'downloading' || u.phase === 'installing') && u.latest != null;
  if (!active || !u.latest) return null;

  const label =
    u.phase === 'downloading'
      ? `Downloading v${u.latest.version} (${Math.round(u.progress * 100)}%)`
      : u.phase === 'installing'
        ? `Installing v${u.latest.version}`
        : `Update available: v${u.latest.version} (${formatBytes(u.latest.sizeBytes)})`;

  return (
    <Pressable
      onPress={onPress ?? (() => router.push('/settings'))}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.bannerRow,
        { borderColor: p.line, backgroundColor: pressed ? p.panelHi : 'transparent' },
      ]}
    >
      <View style={[styles.pillDot, { backgroundColor: p.ok }]} />
      <Text style={[styles.bannerText, { color: p.ink }]} numberOfLines={1}>
        {label}
      </Text>
      <Ionicons name="arrow-forward" size={14} color={p.muted} />
    </Pressable>
  );
}

function SwipeActionLeft({ okColor, onTally, done }: { okColor: string; onTally: string; done: boolean }) {
  return (
    <View style={[styles.swipeLeft, { backgroundColor: okColor }]}>
      <Ionicons name={done ? 'refresh' : 'checkmark'} size={18} color={onTally} />
      <Text style={[styles.swipeLabel, { color: onTally }]}>{done ? 'Reopen' : 'Done'}</Text>
    </View>
  );
}

function SwipeActionRight({ tallyColor, onTally }: { tallyColor: string; onTally: string }) {
  return (
    <View style={[styles.swipeRight, { backgroundColor: tallyColor }]}>
      <Text style={[styles.swipeLabel, { color: onTally }]}>Trash</Text>
      <Ionicons name="trash-outline" size={18} color={onTally} />
    </View>
  );
}

export const ItemRow = React.memo(function ItemRow({
  item,
  compact = false,
  showTime = false,
}: {
  item: Item;
  compact?: boolean;
  showTime?: boolean;
}) {
  const p = usePalette();
  const typeColor = useTypeColor();
  const reducedMotion = useReducedMotion();
  const swipeRef = useRef<SwipeableMethods>(null);
  const done = item.status === 'done';
  const accent = typeColor(item.type);
  const overdue = !!item.due_date && item.due_date < localDateString(new Date()) && !done;

  useEffect(() => {
    swipeRef.current?.reset();
  }, [item.id]);

  const toggleDone = () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    void repo.updateItem(item.id, { status: done ? 'open' : 'done' });
  };

  const moveToTrash = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    void repo.deleteItem(item.id);
    showUndo('Moved to trash', () => void repo.restoreItem(item.id));
  };

  return (
    <Animated.View
      entering={reducedMotion ? undefined : FadeIn.duration(180)}
      exiting={reducedMotion ? undefined : FadeOut.duration(140)}
      layout={reducedMotion ? undefined : LinearTransition.duration(200)}
    >
      <ReanimatedSwipeable
        ref={swipeRef}
        // Calm swipes: a row only starts moving after a clear 40 px sideways drag (so vertical
        // scrolling wins), drags at half speed, and must travel well past the action to act.
        friction={2.4}
        dragOffsetFromLeft={40}
        dragOffsetFromRight={40}
        leftThreshold={110}
        rightThreshold={130}
        overshootLeft={false}
        overshootRight={false}
        renderLeftActions={() => <SwipeActionLeft okColor={p.ok} onTally={p.onTally} done={done} />}
        renderRightActions={() => <SwipeActionRight tallyColor={p.tally} onTally={p.onTally} />}
        onSwipeableOpen={(direction) => {
          swipeRef.current?.close();
          if (direction === SwipeDirection.RIGHT) {
            toggleDone();
          } else if (direction === SwipeDirection.LEFT) {
            moveToTrash();
          }
        }}
      >
        <Pressable
          onPress={() => router.push({ pathname: '/item/[id]', params: { id: item.id } })}
          accessibilityRole="button"
          accessibilityLabel={`${TYPE_META[item.type].label}: ${item.text}`}
          style={({ pressed }) => [
            styles.itemRow,
            { backgroundColor: pressed ? p.panelHi : p.bg, borderBottomColor: p.line },
          ]}
        >
          <View style={[styles.typeStripe, { backgroundColor: done ? p.faint : accent }]} />

          {showTime ? (
            <Text style={[styles.rowTime, { color: p.faint }]}>{formatTime(item.last_seen_at)}</Text>
          ) : null}

          <Pressable
            onPress={toggleDone}
            hitSlop={10}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: done }}
            accessibilityLabel={done ? 'Mark open' : 'Mark done'}
            style={styles.glyphBtn}
          >
            <Ionicons
              name={done ? 'checkmark-circle' : (TYPE_META[item.type].icon as keyof typeof Ionicons.glyphMap)}
              size={18}
              color={done ? p.ok : accent}
            />
          </Pressable>

          <View style={styles.itemBody}>
            <Text
              style={[
                styles.itemText,
                { color: done ? p.faint : p.ink, textDecorationLine: done ? 'line-through' : 'none' },
              ]}
              numberOfLines={compact ? 2 : 4}
            >
              {item.text}
            </Text>
            {!compact && (item.person || item.due_date) ? (
              <View style={styles.itemMeta}>
                {item.person ? (
                  <Text style={[styles.metaPerson, { color: p.muted }]}>{item.person}</Text>
                ) : null}
                {item.due_date ? (
                  <Text style={[styles.metaMono, { color: overdue ? p.danger : p.muted }]}>
                    {describeDueDate(item.due_date, new Date())}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>

          {item.count > 1 ? (
            <View style={[styles.countBadge, { borderColor: p.lineStrong, backgroundColor: p.panel }]}>
              <Text style={[styles.countText, { color: p.ink }]}>×{item.count}</Text>
            </View>
          ) : null}
        </Pressable>
      </ReanimatedSwipeable>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  stripeWrap: {
    alignItems: 'flex-start',
  },
  label: {
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  panel: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACE[4],
  },
  genericRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACE[3],
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: RADIUS.sm,
  },
  btnMd: {
    paddingHorizontal: SPACE[4],
    paddingVertical: 11,
  },
  btnSm: {
    paddingHorizontal: SPACE[3],
    paddingVertical: 7,
  },
  btnText: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
  },
  btnTextSm: {
    fontSize: 13,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACE[3],
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    marginRight: SPACE[2],
  },
  chipDot: {
    width: 7,
    height: 7,
    borderRadius: RADIUS.pill,
  },
  chipText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  sectionHeader: {
    paddingHorizontal: SPACE[4],
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sectionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  sectionCount: {
    fontFamily: FONTS.mono,
    fontSize: 12,
  },
  emptyWrap: {
    paddingHorizontal: SPACE[6],
    paddingVertical: SPACE[8],
    alignItems: 'center',
    gap: 6,
  },
  emptyText: {
    fontFamily: FONTS.serif,
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
  },
  emptySub: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    textAlign: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
  },
  pillDot: {
    width: 6,
    height: 6,
    borderRadius: RADIUS.pill,
  },
  pillText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  pillCount: {
    fontFamily: FONTS.mono,
  },
  bannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: SPACE[4],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  bannerText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingRight: SPACE[4],
    paddingLeft: SPACE[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  typeStripe: {
    width: 2,
    alignSelf: 'stretch',
    borderRadius: RADIUS.xs,
  },
  rowTime: {
    fontFamily: FONTS.mono,
    fontSize: 12,
    width: 40,
  },
  glyphBtn: {
    paddingVertical: 2,
  },
  itemBody: {
    flex: 1,
  },
  itemText: {
    fontFamily: FONTS.serif,
    fontSize: 16,
    lineHeight: 23,
  },
  itemMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  metaPerson: {
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  metaMono: {
    fontFamily: FONTS.mono,
    fontSize: 12,
  },
  countBadge: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  countText: {
    fontFamily: FONTS.mono,
    fontSize: 11,
  },
  swipeLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: SPACE[5],
    gap: 6,
  },
  swipeRight: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingRight: SPACE[5],
    gap: 6,
  },
  swipeLabel: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
  },
});
