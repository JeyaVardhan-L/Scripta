import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { buildGraph } from '../../core/graph';
import { ITEM_TYPES, type Item, type ItemType } from '../../core/types';
import { emptyState } from '../../core/vault';
import * as repo from '../../db/repo';
import { Button, Chip, Empty, Panel, TypeIcon } from '../../ui/components';
import { GraphView } from '../../ui/graph/GraphView';
import { useQuery } from '../../ui/hooks';
import { FONTS, SPACE, TYPE_META, usePalette, useTypeColor } from '../../ui/theme';

export default function GraphScreen() {
  const p = usePalette();
  const typeColor = useTypeColor();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const vault = useQuery(repo.loadVaultState, emptyState());

  const [showDone, setShowDone] = useState(false);
  const [showPeople, setShowPeople] = useState(true);
  const [typeFilter, setTypeFilter] = useState<ItemType[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [recenterSignal, setRecenterSignal] = useState(0);

  const toggleType = (t: ItemType) => {
    setTypeFilter((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));
  };

  const fullGraph = useMemo(
    () => buildGraph(vault, { includeDone: showDone, includePeople: showPeople }),
    [vault, showDone, showPeople],
  );

  const graph = useMemo(() => {
    if (!typeFilter.length) return fullGraph;
    const allowedItems = new Set(
      fullGraph.nodes
        .filter((n) => n.kind === 'item' && n.type !== null && typeFilter.includes(n.type))
        .map((n) => n.id),
    );
    const connectedPeople = new Set<string>();
    for (const e of fullGraph.edges) {
      if (e.kind === 'person' || e.kind === 'together') {
        if (allowedItems.has(e.source)) connectedPeople.add(e.target);
        if (allowedItems.has(e.target)) connectedPeople.add(e.source);
      }
    }
    const keepIds = new Set([...allowedItems, ...connectedPeople]);
    return {
      nodes: fullGraph.nodes.filter((n) => keepIds.has(n.id)),
      edges: fullGraph.edges.filter((e) => keepIds.has(e.source) && keepIds.has(e.target)),
    };
  }, [fullGraph, typeFilter]);

  const itemById = useMemo(() => {
    const map = new Map<string, Item>();
    for (const it of vault.items) map.set(it.id, it);
    return map;
  }, [vault.items]);

  const selectedNode = useMemo(
    () => (selectedId ? graph.nodes.find((n) => n.id === selectedId) ?? null : null),
    [graph.nodes, selectedId],
  );

  const selectedItem = selectedNode?.kind === 'item' ? itemById.get(selectedNode.id) ?? null : null;

  const personConnectedItems = useMemo(() => {
    if (!selectedNode || selectedNode.kind !== 'person') return [];
    const items: Item[] = [];
    for (const e of graph.edges) {
      const otherId = e.source === selectedNode.id ? e.target : e.target === selectedNode.id ? e.source : null;
      if (otherId) {
        const it = itemById.get(otherId);
        if (it) items.push(it);
      }
    }
    return items.slice(0, 6);
  }, [graph.edges, itemById, selectedNode]);

  const selectedNeighborCount = useMemo(() => {
    if (!selectedId) return 0;
    let c = 0;
    for (const e of graph.edges) {
      if (e.source === selectedId || e.target === selectedId) c++;
    }
    return c;
  }, [graph.edges, selectedId]);

  const openItem = (id: string) => {
    router.push({ pathname: '/item/[id]', params: { id } });
  };

  return (
    <View style={[styles.screen, { backgroundColor: p.bg, paddingTop: insets.top + SPACE[2] }]}>
      <View style={styles.headerRow}>
        <View>
          <Text style={[styles.title, { color: p.ink }]}>Graph</Text>
          <View style={styles.subRow}>
            <Text style={[styles.subText, { color: p.muted }]}>
              <Text style={styles.subNum}>{graph.nodes.length}</Text> nodes
            </Text>
            <Text style={[styles.subText, { color: p.muted }]}>
              <Text style={styles.subNum}>{graph.edges.length}</Text> edges
            </Text>
          </View>
        </View>
        <Pressable
          onPress={() => {
            setSelectedId(null);
            setRecenterSignal((n) => n + 1);
          }}
          accessibilityRole="button"
          accessibilityLabel="Recenter graph"
          style={({ pressed }) => [
            styles.recenterBtn,
            { borderColor: p.lineStrong, backgroundColor: pressed ? p.panelHi : p.panel },
          ]}
        >
          <Ionicons name="locate-outline" size={16} color={p.ink} />
          <Text style={[styles.recenterText, { color: p.ink }]}>Reset</Text>
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsScroll}
        contentContainerStyle={styles.chipsContent}
      >
        <Chip label="People" active={showPeople} onPress={() => setShowPeople((v) => !v)} />
        <Chip label="Done" active={showDone} onPress={() => setShowDone((v) => !v)} />
        {ITEM_TYPES.map((t) => (
          <Chip
            key={t}
            label={TYPE_META[t].label}
            active={typeFilter.includes(t)}
            dotColor={typeColor(t)}
            onPress={() => toggleType(t)}
          />
        ))}
      </ScrollView>

      <View style={[styles.canvasArea, { borderTopColor: p.line }]}>
        {graph.nodes.length === 0 ? (
          <Empty
            text="No nodes to plot yet."
            sub="Record thoughts or relax the graph filters above."
          />
        ) : (
          <GraphView
            graph={graph}
            selectedId={selectedId}
            onSelectNode={setSelectedId}
            onOpenItem={openItem}
            recenterSignal={recenterSignal}
          />
        )}

        {selectedNode ? (
          <Animated.View
            entering={reducedMotion ? undefined : FadeInDown.springify()}
            exiting={reducedMotion ? undefined : FadeOutDown.duration(160)}
            style={styles.sheetWrap}
          >
            <Panel style={[styles.sheet, { borderColor: p.lineStrong }]}>
              <View style={styles.sheetTop}>
                <View style={styles.sheetBadge}>
                  {selectedNode.kind === 'item' && selectedNode.type ? (
                    <>
                      <TypeIcon type={selectedNode.type} size={14} />
                      <Text style={[styles.sheetType, { color: typeColor(selectedNode.type) }]}>
                        {TYPE_META[selectedNode.type].label}
                      </Text>
                    </>
                  ) : (
                    <>
                      <Ionicons name="person-outline" size={14} color={p.ink} />
                      <Text style={[styles.sheetType, { color: p.ink }]}>Person</Text>
                    </>
                  )}
                  <Text style={[styles.sheetMeta, { color: p.faint }]}>
                    <Text style={styles.sheetCount}>{selectedNeighborCount}</Text>{' '}
                    {selectedNeighborCount === 1 ? 'link' : 'links'}
                  </Text>
                </View>

                <Pressable
                  onPress={() => setSelectedId(null)}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Close selection"
                >
                  <Ionicons name="close" size={18} color={p.muted} />
                </Pressable>
              </View>

              {selectedItem ? (
                <>
                  <Text style={[styles.sheetBody, { color: p.ink }]} numberOfLines={3}>
                    {selectedItem.text}
                  </Text>
                  <View style={styles.sheetFooter}>
                    <View style={styles.sheetMetaRow}>
                      {selectedItem.person ? (
                        <Text style={[styles.sheetMeta, { color: p.muted }]}>{selectedItem.person}</Text>
                      ) : null}
                      {selectedItem.count > 1 ? (
                        <Text style={[styles.sheetCount, { color: p.muted }]}>×{selectedItem.count}</Text>
                      ) : null}
                    </View>
                    <Button
                      label="Open"
                      variant="solid"
                      size="sm"
                      icon="arrow-forward"
                      onPress={() => openItem(selectedItem.id)}
                    />
                  </View>
                </>
              ) : (
                <>
                  <Text style={[styles.sheetBody, { color: p.ink }]}>{selectedNode.label}</Text>
                  <View style={styles.personList}>
                    {personConnectedItems.map((it) => (
                      <Pressable
                        key={it.id}
                        onPress={() => openItem(it.id)}
                        style={({ pressed }) => [
                          styles.personRow,
                          { borderTopColor: p.line, backgroundColor: pressed ? p.panelHi : 'transparent' },
                        ]}
                      >
                        <TypeIcon type={it.type} size={13} />
                        <Text style={[styles.personRowText, { color: p.ink }]} numberOfLines={1}>
                          {it.text}
                        </Text>
                        <Ionicons name="arrow-forward" size={13} color={p.faint} />
                      </Pressable>
                    ))}
                  </View>
                </>
              )}
            </Panel>
          </Animated.View>
        ) : null}
      </View>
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
    paddingBottom: SPACE[1],
  },
  title: {
    fontFamily: FONTS.display,
    fontSize: 30,
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 2,
  },
  subText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
  },
  subNum: {
    fontFamily: FONTS.mono,
    fontSize: 12,
  },
  recenterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  recenterText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  chipsScroll: {
    flexGrow: 0,
  },
  chipsContent: {
    paddingHorizontal: SPACE[4],
    paddingVertical: SPACE[2],
  },
  canvasArea: {
    flex: 1,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sheetWrap: {
    position: 'absolute',
    left: SPACE[3],
    right: SPACE[3],
    bottom: SPACE[3],
  },
  sheet: {
    gap: SPACE[2],
  },
  sheetTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sheetType: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
  },
  sheetMeta: {
    fontFamily: FONTS.regular,
    fontSize: 13,
  },
  sheetCount: {
    fontFamily: FONTS.mono,
    fontSize: 12,
  },
  sheetBody: {
    fontFamily: FONTS.medium,
    fontSize: 15,
    lineHeight: 21,
  },
  sheetFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACE[1],
  },
  sheetMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  personList: {
    marginTop: SPACE[1],
  },
  personRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  personRowText: {
    flex: 1,
    fontFamily: FONTS.regular,
    fontSize: 13,
  },
});
