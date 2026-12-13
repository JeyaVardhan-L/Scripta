import { Ionicons } from '@expo/vector-icons';
import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  applyFilter,
  DEFAULT_FILTER,
  distinctPeople,
  groupByPerson,
  groupByType,
  type ItemFilter,
  type ItemView,
} from '../../core/filters';
import { ITEM_TYPES, type Item, type ItemType } from '../../core/types';
import * as repo from '../../db/repo';
import { Button, Chip, Empty, ItemRow, QueuePill, SectionHeader } from '../../ui/components';
import { useQuery } from '../../ui/hooks';
import { FONTS, RADIUS, SPACE, TYPE_META, usePalette, useTypeColor } from '../../ui/theme';

const VIEWS: { key: ItemView; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'This week' },
  { key: 'recurring', label: 'Recurring' },
  { key: 'person', label: 'By person' },
];

type ListRow =
  | { kind: 'header'; key: string; title: string; count: number; type: ItemType | null }
  | { kind: 'item'; key: string; item: Item };

export default function ItemsScreen() {
  const p = usePalette();
  const typeColor = useTypeColor();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const all = useQuery(repo.listItems, []);
  const [f, setF] = useState<ItemFilter>(DEFAULT_FILTER);
  const [now, setNow] = useState(() => Date.now());
  const [showFilters, setShowFilters] = useState(false);

  useFocusEffect(useCallback(() => setNow(Date.now()), []));

  const people = useMemo(() => distinctPeople(all), [all]);
  const filtered = useMemo(() => applyFilter(all, f, now), [all, f, now]);

  const { rows, stickyIndices } = useMemo(() => {
    const sections =
      f.view === 'person'
        ? groupByPerson(filtered)
        : f.view === 'recurring'
          ? filtered.length
            ? [{ key: 'recurring', title: 'Most recurring', type: null, data: filtered }]
            : []
          : groupByType(filtered);

    const out: ListRow[] = [];
    const sticky: number[] = [];
    for (const sec of sections) {
      sticky.push(out.length);
      out.push({
        kind: 'header',
        key: `hdr:${sec.key}`,
        title: sec.title,
        count: sec.data.length,
        type: sec.type,
      });
      for (const item of sec.data) {
        out.push({ kind: 'item', key: item.id, item });
      }
    }
    return { rows: out, stickyIndices: sticky };
  }, [filtered, f.view]);

  const set = (patch: Partial<ItemFilter>) => setF((cur) => ({ ...cur, ...patch }));
  const toggleType = (t: ItemType) =>
    set({ types: f.types.includes(t) ? f.types.filter((x) => x !== t) : [...f.types, t] });
  const activeFilters = f.types.length + (f.person ? 1 : 0) + (f.status !== 'open' ? 1 : 0);

  const renderRow = useCallback(({ item }: ListRenderItemInfo<ListRow>) => {
    if (item.kind === 'header') {
      return <SectionHeader title={item.title} count={item.count} type={item.type} />;
    }
    return <ItemRow item={item.item} />;
  }, []);

  const keyExtractor = useCallback((row: ListRow) => row.key, []);
  const getItemType = useCallback((row: ListRow) => row.kind, []);

  return (
    <View style={[styles.screen, { backgroundColor: p.bg, paddingTop: insets.top + SPACE[2] }]}>
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: p.ink }]}>Items</Text>
        <View style={styles.headerRight}>
          <QueuePill />
          <Pressable
            onPress={() => setShowFilters((v) => !v)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Toggle filters"
            style={[
              styles.filterBtn,
              {
                borderColor: activeFilters > 0 || showFilters ? p.ink : p.lineStrong,
                backgroundColor: activeFilters > 0 ? p.ink : p.panel,
              },
            ]}
          >
            <Ionicons
              name={showFilters ? 'options' : 'options-outline'}
              size={16}
              color={activeFilters > 0 ? p.bg : p.ink}
            />
            {activeFilters > 0 ? (
              <Text style={[styles.filterCount, { color: p.bg }]}>{activeFilters}</Text>
            ) : null}
          </Pressable>
        </View>
      </View>

      <View style={[styles.searchRow, { borderBottomColor: p.lineStrong }]}>
        <Ionicons name="search" size={16} color={p.faint} />
        <TextInput
          value={f.query}
          onChangeText={(q) => set({ query: q })}
          placeholder="Search items or people…"
          placeholderTextColor={p.faint}
          style={[styles.searchInput, { color: p.ink }]}
          returnKeyType="search"
          autoCorrect={false}
        />
        {f.query ? (
          <Pressable onPress={() => set({ query: '' })} hitSlop={8} accessibilityLabel="Clear search">
            <Ionicons name="close-circle" size={17} color={p.faint} />
          </Pressable>
        ) : null}
      </View>

      <Animated.View layout={reducedMotion ? undefined : LinearTransition.duration(200)}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipsScroll}
          contentContainerStyle={styles.chipsContent}
        >
          {VIEWS.map((v) => (
            <Chip key={v.key} label={v.label} active={f.view === v.key} onPress={() => set({ view: v.key })} />
          ))}
        </ScrollView>

        {showFilters ? (
          <Animated.View
            entering={reducedMotion ? undefined : FadeIn.duration(180)}
            exiting={reducedMotion ? undefined : FadeOut.duration(140)}
            style={[styles.filterSheet, { borderBottomColor: p.line, backgroundColor: p.panel }]}
          >
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsContent}>
              {(['open', 'done', 'all'] as const).map((s) => (
                <Chip
                  key={s}
                  label={s === 'all' ? 'Open + done' : s === 'open' ? 'Open' : 'Done'}
                  active={f.status === s}
                  onPress={() => set({ status: s })}
                />
              ))}
            </ScrollView>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsContent}>
              {ITEM_TYPES.map((t) => (
                <Chip
                  key={t}
                  label={TYPE_META[t].label}
                  active={f.types.includes(t)}
                  dotColor={typeColor(t)}
                  onPress={() => toggleType(t)}
                />
              ))}
            </ScrollView>

            {people.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsContent}>
                {people.map((person) => (
                  <Chip
                    key={person}
                    label={`@${person}`}
                    active={f.person?.toLowerCase() === person.toLowerCase()}
                    onPress={() =>
                      set({ person: f.person?.toLowerCase() === person.toLowerCase() ? null : person })
                    }
                  />
                ))}
              </ScrollView>
            ) : null}

            {activeFilters > 0 || f.query ? (
              <View style={styles.clearRow}>
                <Button
                  label="Clear filters"
                  variant="quiet"
                  size="sm"
                  onPress={() => setF({ ...DEFAULT_FILTER, view: f.view })}
                />
              </View>
            ) : null}
          </Animated.View>
        ) : null}
      </Animated.View>

      <FlashList
        data={rows}
        keyExtractor={keyExtractor}
        getItemType={getItemType}
        renderItem={renderRow}
        stickyHeaderIndices={stickyIndices}
        showsVerticalScrollIndicator={false}
        decelerationRate="normal"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <Empty
            text={
              all.length === 0
                ? 'No items yet. Record a thought on the Capture tab.'
                : f.view === 'recurring'
                  ? 'No recurring thoughts yet. Mentioning something twice brings it here.'
                  : 'Nothing matches these filters.'
            }
          />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACE[4],
    paddingBottom: SPACE[2],
  },
  title: {
    fontFamily: FONTS.serif,
    fontSize: 30,
    letterSpacing: -0.5,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[2],
  },
  filterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  filterCount: {
    fontFamily: FONTS.mono,
    fontSize: 11,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: SPACE[4],
    borderBottomWidth: 1,
    paddingVertical: 6,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: FONTS.regular,
    fontSize: 15,
    paddingVertical: 4,
  },
  chipsScroll: {
    flexGrow: 0,
  },
  chipsContent: {
    paddingHorizontal: SPACE[4],
    paddingVertical: SPACE[2],
  },
  filterSheet: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: SPACE[1],
  },
  clearRow: {
    paddingHorizontal: SPACE[3],
    alignItems: 'flex-start',
  },
  listContent: {
    paddingBottom: SPACE[8],
  },
});
