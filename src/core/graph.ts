import { linkPair } from './merge';
import { tokens } from './relevance';
import type { ItemType } from './types';
import type { VaultState } from './vault';

/**
 * Obsidian-style knowledge graph, shared by phone and website. Layout is done by the UI
 * (d3-force); this only decides nodes and edges.
 *
 * Edges:
 * - related:  the AI (or a re-sort) linked two items
 * - together: two items were said in the same recording
 * - person:   item ↔ person node
 * - similar:  word overlap between item texts (Jaccard, top matches per item)
 */
export type NodeKind = 'item' | 'person';
export type EdgeKind = 'related' | 'together' | 'person' | 'similar';

export interface GraphNode {
  id: string;
  kind: NodeKind;
  label: string;
  type: ItemType | null;
  done: boolean;
  /** visual weight: recurrence count for items, number of items for people */
  weight: number;
  degree: number;
}

export interface GraphEdge {
  source: string;
  target: string;
  kind: EdgeKind;
  strength: number;
}

export interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface GraphOptions {
  includeDone?: boolean;
  includePeople?: boolean;
  similarThreshold?: number;
  similarPerItem?: number;
}

export function buildGraph(state: VaultState, opts: GraphOptions = {}): Graph {
  const { includeDone = true, includePeople = true, similarThreshold = 0.22, similarPerItem = 3 } = opts;
  const items = state.items.filter((i) => !i.deleted_at && (includeDone || i.status === 'open'));
  const ids = new Set(items.map((i) => i.id));
  const nodes = new Map<string, GraphNode>();
  for (const i of items) {
    nodes.set(i.id, { id: i.id, kind: 'item', label: i.text, type: i.type, done: i.status === 'done', weight: i.count, degree: 0 });
  }
  const edges = new Map<string, GraphEdge>();
  const add = (a: string, b: string, kind: EdgeKind, strength: number) => {
    if (a === b) return;
    const [x, y] = linkPair(a, b);
    const k = `${x}|${y}`;
    const prev = edges.get(k);
    // keep the strongest reason for an edge
    if (!prev || prev.strength < strength) edges.set(k, { source: x, target: y, kind, strength });
  };

  for (const l of state.links) if (ids.has(l.item_id_a) && ids.has(l.item_id_b)) add(l.item_id_a, l.item_id_b, 'related', 1);

  const byCapture = new Map<string, string[]>();
  for (const s of state.sources) if (ids.has(s.item_id)) byCapture.set(s.capture_id, [...(byCapture.get(s.capture_id) ?? []), s.item_id]);
  for (const group of byCapture.values()) {
    const g = [...new Set(group)];
    for (let a = 0; a < g.length; a++) for (let b = a + 1; b < g.length; b++) add(g[a]!, g[b]!, 'together', 0.6);
  }

  if (includePeople) {
    for (const i of items) {
      if (!i.person) continue;
      const pid = `person:${i.person.trim().toLowerCase()}`;
      const n = nodes.get(pid);
      if (n) n.weight++;
      else nodes.set(pid, { id: pid, kind: 'person', label: i.person.trim(), type: null, done: false, weight: 1, degree: 0 });
      add(i.id, pid, 'person', 0.8);
    }
  }

  const toks = items.map((i) => new Set(tokens(i.text)));
  for (let a = 0; a < items.length; a++) {
    const scored: { b: number; s: number }[] = [];
    for (let b = 0; b < items.length; b++) {
      if (a === b) continue;
      const A = toks[a]!;
      const B = toks[b]!;
      if (!A.size || !B.size) continue;
      let inter = 0;
      A.forEach((t) => B.has(t) && inter++);
      const s = inter / (A.size + B.size - inter);
      if (s >= similarThreshold) scored.push({ b, s });
    }
    scored.sort((x, y) => y.s - x.s);
    for (const { b, s } of scored.slice(0, similarPerItem)) add(items[a]!.id, items[b]!.id, 'similar', Math.min(0.5, s));
  }

  const edgeList = [...edges.values()];
  for (const e of edgeList) {
    nodes.get(e.source)!.degree++;
    nodes.get(e.target)!.degree++;
  }
  return { nodes: [...nodes.values()], edges: edgeList };
}
