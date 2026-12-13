import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import * as Haptics from 'expo-haptics';
import React, { useCallback } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatDateTime } from '../core/dates';
import type { Item } from '../core/types';
import * as repo from '../db/repo';
import { Button, Empty, TypeIcon } from '../ui/components';
import { Guide } from '../ui/Guide';
import { useQuery } from '../ui/hooks';
import { FONTS, RADIUS, SPACE, usePalette, useTypeColor } from '../ui/theme';

const TRASH_GUIDE_STEPS = [
  'Items you swipe away or delete wait here instead of disappearing immediately.',
  'Tap "Restore" on any item to put it back into your feed across all paired devices.',
  'Tap "Empty trash" to permanently delete everything here on every paired device.',
] as const;

const TrashRow = React.memo(function TrashRow({ item }: { item: Item }) {
  const p = usePalette();
  const typeColor = useTypeColor();
  const reducedMotion = useReducedMotion();
  const stripe = typeColor(item.type);

  const handleRestore = () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    void repo.restoreItem(item.id);
  };

  return (
    <Animated.View
      entering={reducedMotion ? undefined : FadeIn.duration(180)}
      exiting={reducedMotion ? undefined : FadeOut.duration(140)}
      layout={reducedMotion ? undefined : LinearTransition.duration(200)}
      style={[styles.row, { borderBottomColor: p.line }]}
    >
      <View style={[styles.stripe, { backgroundColor: stripe }]} />
      <View style={styles.iconWrap}>
        <TypeIcon type={item.type} size={17} />
      </View>
      <View style={styles.body}>
        <Text style={[styles.text, { color: p.ink }]} numberOfLines={3}>
          {item.text}
        </Text>
        <Text style={[styles.metaLabel, { color: p.faint }]}>
          Deleted <Text style={styles.meta}>{formatDateTime(item.deleted_at ?? item.updated_at)}</Text>
        </Text>
      </View>
      <Button label="Restore" variant="line" size="sm" onPress={handleRestore} />
    </Animated.View>
  );
});

export default function TrashScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const items = useQuery(repo.listTrash, []);

  const handleEmpty = () => {
    Alert.alert(
      'Empty trash?',
      `Permanently delete ${items.length} item${items.length === 1 ? '' : 's'}? This cannot be undone and sync will remove them across devices.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Empty trash',
          style: 'destructive',
          onPress: async () => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
            await repo.emptyTrash();
          },
        },
      ],
    );
  };

  const renderItem = useCallback(({ item }: ListRenderItemInfo<Item>) => <TrashRow item={item} />, []);
  const keyExtractor = useCallback((item: Item) => item.id, []);

  return (
    <View style={[styles.screen, { backgroundColor: p.bg }]}>
      <View style={[styles.bar, { borderBottomColor: p.line }]}>
        <Text style={[styles.countText, { color: p.muted }]}>
          <Text style={styles.countNum}>{items.length}</Text> {items.length === 1 ? 'item' : 'items'} in trash
        </Text>
        <Button label="Empty trash" variant="tally" size="sm" disabled={items.length === 0} onPress={handleEmpty} />
      </View>

      <FlashList
        data={items}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        showsVerticalScrollIndicator={false}
        decelerationRate="normal"
        contentContainerStyle={{ paddingBottom: insets.bottom + SPACE[6] }}
        ListHeaderComponent={
          <View style={styles.guideWrap}>
            <Guide id="trash" steps={TRASH_GUIDE_STEPS} />
          </View>
        }
        ListEmptyComponent={
          <Empty text="Trash is empty." sub="Swiped-away items stay here until you empty the trash." />
        }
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
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACE[4],
    paddingVertical: SPACE[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  countText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  countNum: {
    fontFamily: FONTS.mono,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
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
  iconWrap: {
    paddingVertical: 2,
  },
  body: {
    flex: 1,
    gap: 4,
  },
  text: {
    fontFamily: FONTS.serif,
    fontSize: 16,
    lineHeight: 23,
  },
  metaLabel: {
    fontFamily: FONTS.regular,
    fontSize: 13,
  },
  meta: {
    fontFamily: FONTS.mono,
    fontSize: 11,
  },
});
