import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatDateTime, isValidIsoDate } from '../../core/dates';
import { buildGraph } from '../../core/graph';
import { ITEM_TYPES, type Item } from '../../core/types';
import { emptyState } from '../../core/vault';
import * as repo from '../../db/repo';
import { resortCapture } from '../../services/pipeline';
import { Button, Chip, ItemRow, Label, SectionHeader, TypeIcon } from '../../ui/components';
import { useQuery } from '../../ui/hooks';
import { FONTS, RADIUS, SPACE, TYPE_META, usePalette, useTypeColor } from '../../ui/theme';

export default function ItemDetail() {
  const p = usePalette();
  const typeColor = useTypeColor();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const itemId = id ?? '';

  const item = useQuery(() => repo.getItem(itemId), null as Item | null, [itemId]);
  const sources = useQuery(() => repo.sourcesForItem(itemId), [], [itemId]);
  const related = useQuery(() => repo.linkedItems(itemId), [], [itemId]);
  const vault = useQuery(repo.loadVaultState, emptyState(), [itemId]);

  const [text, setText] = useState('');
  const [person, setPerson] = useState('');
  const [due, setDue] = useState('');
  const [expandedSources, setExpandedSources] = useState<Record<number, boolean>>({});

  const [synced, setSynced] = useState<Item | null>(null);
  if (item && synced !== item) {
    setSynced(item);
    setText(item.text);
    setPerson(item.person ?? '');
    setDue(item.due_date ?? '');
  }

  const similar = useMemo(() => {
    if (!item) return [];
    const g = buildGraph(vault, { includeDone: true, includePeople: false });
    const relatedIds = new Set(related.map((r) => r.id));
    const itemMap = new Map<string, Item>(vault.items.map((it) => [it.id, it]));
    const matches: { item: Item; strength: number }[] = [];
    for (const e of g.edges) {
      if (e.kind !== 'similar') continue;
      const otherId = e.source === item.id ? e.target : e.target === item.id ? e.source : null;
      if (!otherId || relatedIds.has(otherId)) continue;
      const other = itemMap.get(otherId);
      if (other && !other.deleted_at) {
        matches.push({ item: other, strength: e.strength });
      }
    }
    matches.sort((a, b) => b.strength - a.strength);
    return matches.slice(0, 5).map((m) => m.item);
  }, [item, related, vault]);

  if (!item) return <View style={{ flex: 1, backgroundColor: p.bg }} />;

  const done = item.status === 'done';
  const dirty =
    text.trim() !== item.text || (person.trim() || null) !== item.person || (due.trim() || null) !== item.due_date;

  const save = async () => {
    const d = due.trim();
    if (d && !isValidIsoDate(d)) {
      Alert.alert('Due date', 'Use the format YYYY-MM-DD, or leave it empty.');
      return;
    }
    if (!text.trim()) return;
    await repo.updateItem(item.id, {
      text: text.trim(),
      person: person.trim() || null,
      due_date: d || null,
    });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const toggleDone = () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    void repo.updateItem(item.id, { status: done ? 'open' : 'done' });
  };

  const moveToTrash = () => {
    Alert.alert('Move to trash?', 'You can restore this item from Trash later. The recording transcript is kept.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Move to trash',
        style: 'destructive',
        onPress: async () => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          await repo.deleteItem(item.id);
          router.back();
        },
      },
    ]);
  };

  const toggleSource = (idx: number) => {
    setExpandedSources((cur) => ({ ...cur, [idx]: !cur[idx] }));
  };

  const confirmResortCapture = (captureId: string) => {
    Alert.alert(
      'Sort this recording again?',
      'Items that came only from this recording go to the trash and the AI reads it again. Items shared with other recordings stay.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sort again',
          onPress: () => {
            void resortCapture(captureId);
            router.back();
          },
        },
      ],
    );
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: p.bg }}
      contentContainerStyle={{ paddingBottom: insets.bottom + SPACE[12] }}
      showsVerticalScrollIndicator={false}
      decelerationRate="normal"
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={{ title: TYPE_META[item.type].label }} />

      <View style={styles.sectionPad}>
        <View style={styles.topMetaRow}>
          <View style={styles.metaBadge}>
            <TypeIcon type={item.type} size={16} />
            {item.count > 1 ? <Text style={[styles.monoText, { color: p.muted }]}>×{item.count}</Text> : null}
            <Text style={[styles.monoText, { color: p.muted }]}>{formatDateTime(item.last_seen_at)}</Text>
          </View>

          <Button
            label={done ? 'Done' : 'Mark done'}
            variant={done ? 'solid' : 'line'}
            size="sm"
            icon={done ? 'checkmark-circle' : 'ellipse-outline'}
            onPress={toggleDone}
          />
        </View>

        <TextInput
          value={text}
          onChangeText={setText}
          multiline
          placeholder="Item text"
          placeholderTextColor={p.faint}
          style={[styles.heroInput, { color: p.ink, backgroundColor: p.panel, borderColor: p.lineStrong }]}
        />

        <Label style={styles.fieldLabel}>Type</Label>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.typeScroll}>
          {ITEM_TYPES.map((t) => (
            <Chip
              key={t}
              label={TYPE_META[t].label}
              active={item.type === t}
              dotColor={typeColor(t)}
              onPress={() => void repo.updateItem(item.id, { type: t })}
            />
          ))}
        </ScrollView>

        <View style={styles.twoCol}>
          <View style={styles.col}>
            <Label style={styles.fieldLabel}>Person</Label>
            <TextInput
              value={person}
              onChangeText={setPerson}
              placeholder="None"
              placeholderTextColor={p.faint}
              style={[styles.lineInput, { color: p.ink, backgroundColor: p.panel, borderColor: p.lineStrong }]}
            />
          </View>
          <View style={styles.col}>
            <Label style={styles.fieldLabel}>Due (YYYY-MM-DD)</Label>
            <TextInput
              value={due}
              onChangeText={setDue}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={p.faint}
              autoCapitalize="none"
              autoCorrect={false}
              style={[
                styles.lineInput,
                styles.monoInput,
                { color: p.ink, backgroundColor: p.panel, borderColor: p.lineStrong },
              ]}
            />
          </View>
        </View>

        <View style={styles.actionsRow}>
          <Button label="Move to trash" variant="line" size="sm" danger icon="trash-outline" onPress={moveToTrash} />
          <Button label="Save changes" variant="tally" size="sm" disabled={!dirty} onPress={() => void save()} />
        </View>
      </View>

      <SectionHeader title="What you said" count={sources.length} />
      {sources.length === 0 ? (
        <Text style={[styles.emptySmall, { color: p.faint }]}>No source recorded.</Text>
      ) : (
        sources.map((s, i) => {
          const hasTranscript = !!(s.transcript && s.transcript.trim());
          const hasFull = !!s.transcript && s.transcript.trim() !== s.excerpt.trim();
          const expanded = !!expandedSources[i];
          return (
            <View key={`${s.capture_id}-${i}`} style={[styles.sourceRow, { borderBottomColor: p.line }]}>
              <Text style={[styles.monoText, { color: p.faint, marginBottom: 4 }]}>
                {formatDateTime(s.capture_created_at ?? s.created_at)}
              </Text>
              <Text style={[styles.excerptText, { color: p.ink }]}>“{s.excerpt}”</Text>
              {hasFull || hasTranscript ? (
                <View style={styles.sourceActions}>
                  {hasFull ? (
                    <Pressable
                      onPress={() => toggleSource(i)}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={expanded ? 'Hide full transcript' : 'Show full transcript'}
                      style={styles.transcriptToggle}
                    >
                      <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={13} color={p.muted} />
                      <Text style={[styles.toggleLabel, { color: p.muted }]}>
                        {expanded ? 'Hide full transcript' : 'Full transcript'}
                      </Text>
                    </Pressable>
                  ) : null}
                  {hasTranscript ? (
                    <Pressable
                      onPress={() => confirmResortCapture(s.capture_id)}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel="Sort this recording again"
                    >
                      <Text style={[styles.toggleLabel, { color: p.muted }]}>Sort this recording again</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
              {hasFull && expanded ? (
                <Text style={[styles.fullTranscript, { color: p.muted, borderLeftColor: p.lineStrong }]}>
                  {s.transcript}
                </Text>
              ) : null}
            </View>
          );
        })
      )}

      {related.length ? (
        <View style={styles.linkedSection}>
          <SectionHeader title="Related" count={related.length} />
          {related.map((r) => (
            <ItemRow key={r.id} item={r} compact />
          ))}
        </View>
      ) : null}

      {similar.length ? (
        <View style={styles.linkedSection}>
          <SectionHeader title="Similar" count={similar.length} />
          {similar.map((r) => (
            <ItemRow key={r.id} item={r} compact />
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  sectionPad: {
    paddingHorizontal: SPACE[4],
    paddingTop: SPACE[2],
    paddingBottom: SPACE[5],
  },
  topMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACE[3],
  },
  metaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  monoText: {
    fontFamily: FONTS.mono,
    fontSize: 11,
  },
  heroInput: {
    fontFamily: FONTS.serifMedium,
    fontSize: 21,
    lineHeight: 29,
    paddingHorizontal: SPACE[3],
    paddingVertical: SPACE[2],
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    minHeight: 72,
  },
  fieldLabel: {
    marginTop: SPACE[4],
    marginBottom: SPACE[2],
  },
  typeScroll: {
    flexGrow: 0,
  },
  twoCol: {
    flexDirection: 'row',
    gap: SPACE[4],
  },
  col: {
    flex: 1,
  },
  lineInput: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACE[3],
    paddingVertical: 8,
    fontFamily: FONTS.regular,
    fontSize: 15,
  },
  monoInput: {
    fontFamily: FONTS.mono,
    fontSize: 14,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACE[5],
  },
  emptySmall: {
    fontFamily: FONTS.serif,
    fontSize: 14,
    padding: SPACE[4],
  },
  sourceRow: {
    paddingHorizontal: SPACE[4],
    paddingVertical: SPACE[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  excerptText: {
    fontFamily: FONTS.serif,
    fontSize: 15,
    lineHeight: 22,
  },
  sourceActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE[3],
    marginTop: SPACE[2],
  },
  transcriptToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  toggleLabel: {
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  fullTranscript: {
    fontFamily: FONTS.serif,
    fontSize: 14,
    lineHeight: 21,
    marginTop: SPACE[2],
    paddingLeft: SPACE[3],
    borderLeftWidth: 2,
  },
  linkedSection: {
    marginTop: SPACE[4],
  },
});
