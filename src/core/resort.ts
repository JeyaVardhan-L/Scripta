import { z } from 'zod';
import { formatDateTime, normaliseDueDate } from './dates';
import { extractJsonText, repairJson } from './llmParse';
import { linkPair } from './merge';
import { ITEM_TYPES, type Item, type ItemLink, type ItemSource } from './types';
import type { VaultCapture, VaultState } from './vault';

/**
 * "Re-sort with a bigger model": export every transcript and the current items as one
 * self-explaining JSON file, paste it into any capable LLM, and import the JSON it returns.
 * Imported items replace the ones they cover; the old ones go to the trash, so nothing is lost.
 */
export const RESORT_REQUEST = 'idea-bucket-resort-request';
export const RESORT_RESULT = 'idea-bucket-resort-result';

export const RESORT_INSTRUCTIONS = `You are re-organising a personal voice-notes inbox. Below are raw speech-to-text transcripts ("captures") and the items an automatic model made from them ("current_items"). Produce a better set of items.

Rules:
1. Every item has a type: task (something I must do), call (phone, text or message someone), delegate (get someone else to do it), idea (a possibility or project idea), learn (a topic or skill to study), remember (a fact, insight or reference).
2. One coherent intention = one item. Keep a multi-step plan as ONE item and list the steps inside its text separated by "; ". Do not split a single plan into many tiny items, and do not merge unrelated intentions.
3. Keep every concrete detail: names, numbers, places, dates, tools, reasons. Rewrite filler-heavy speech into a short, clear, imperative sentence (max ~40 words).
4. Speech-to-text makes mistakes. Fix a word only when the intended word is obvious from context (e.g. "authenticated batch" -> "authenticated badge"); never invent facts.
5. When the same intention appears in several captures, make ONE item and list every capture in "from".
6. Keep status "done" for items whose current_items entry is done.
7. person: the main person involved, or null. due_date: YYYY-MM-DD only if a date or deadline was said (resolve relative dates against the capture time), else null.
8. "related": indexes (0-based, in your output list) of other output items that clearly belong to the same project or goal.
9. "replaces": ids of current_items that this item replaces (all current items should be replaced by something unless they are pure noise).
10. "from": the capture ids it comes from, each with the exact verbatim excerpt copied from that transcript.

Answer with ONLY one JSON object, no commentary, exactly in the shape of "result_shape" with "format": "${RESORT_RESULT}". If you can create files, return it as a file named idea-bucket-resort-result.json; otherwise put it in a single \`\`\`json code block.`;

const RESULT_SHAPE = {
  format: RESORT_RESULT,
  version: 1,
  items: [
    {
      type: 'task',
      text: 'Short clear sentence with every concrete detail; step two; step three',
      person: null,
      due_date: null,
      status: 'open',
      from: [{ capture: 'c:1a2b3c4d', excerpt: 'verbatim words from that transcript' }],
      replaces: ['i:9f8e7d6c'],
      related: [1],
    },
  ],
};

/** Shortest id prefix (at least 8 chars) that is unique among `ids`. */
function prefixer(ids: string[], tag: string): (id: string) => string {
  let len = 8;
  while (len < 36 && new Set(ids.map((i) => i.slice(0, len))).size < ids.length) len += 2;
  return (id) => `${tag}:${id.slice(0, len)}`;
}

export function buildResortRequest(state: VaultState, now: Date): object {
  const items = state.items.filter((i) => !i.deleted_at);
  const capIds = state.captures.map((c) => c.id);
  const cid = prefixer(capIds, 'c');
  const iid = prefixer(items.map((i) => i.id), 'i');
  const srcByItem = new Map<string, string[]>();
  for (const s of state.sources) srcByItem.set(s.item_id, [...(srcByItem.get(s.item_id) ?? []), cid(s.capture_id)]);
  const day = now.toLocaleDateString('en-US', { weekday: 'long' });
  return {
    format: RESORT_REQUEST,
    version: 1,
    exported_at: now.getTime(),
    today: `${now.toISOString().slice(0, 10)} (${day})`,
    instructions: RESORT_INSTRUCTIONS,
    result_shape: RESULT_SHAPE,
    captures: state.captures
      .filter((c) => c.transcript && c.transcript.trim())
      .map((c) => ({ id: cid(c.id), at: formatDateTime(c.created_at), transcript: c.transcript })),
    current_items: items.map((i) => ({
      id: iid(i.id),
      type: i.type,
      text: i.text,
      person: i.person,
      due_date: i.due_date,
      status: i.status,
      count: i.count,
      from: [...new Set(srcByItem.get(i.id) ?? [])],
    })),
  };
}

const resultItemSchema = z.object({
  type: z.preprocess((v) => (typeof v === 'string' ? v.toLowerCase().trim() : v), z.enum(ITEM_TYPES).catch('remember')),
  text: z.string().min(1),
  person: z.string().nullable().optional().catch(null),
  due_date: z.unknown().optional(),
  status: z.enum(['open', 'done']).optional().catch('open'),
  from: z
    .array(z.union([z.object({ capture: z.string(), excerpt: z.string().optional().catch('') }), z.string()]))
    .optional()
    .catch([]),
  replaces: z.array(z.string()).optional().catch([]),
  related: z.array(z.number().int()).optional().catch([]),
});

const resultSchema = z.object({
  format: z.literal(RESORT_RESULT).optional(),
  items: z.array(resultItemSchema).min(1),
});

export interface ResortPlan {
  trashIds: string[];
  items: Item[];
  sources: ItemSource[];
  links: ItemLink[];
  warnings: string[];
}

function resolver(ids: string[], tag: string): (ref: string) => string | null {
  return (ref) => {
    const p = ref.trim().replace(new RegExp(`^${tag}:`), '').toLowerCase();
    if (p.length < 6) return null;
    const hits = ids.filter((id) => id.toLowerCase().startsWith(p));
    return hits.length === 1 ? hits[0]! : null;
  };
}

/** Parses an LLM's answer (raw file text, or a chat reply with a code block) into an import plan. */
export function planResort(raw: string, state: VaultState, nowMs: number, newId: () => string): ResortPlan {
  let json: unknown;
  try {
    json = JSON.parse(repairJson(extractJsonText(raw)));
  } catch {
    throw new Error('That is not valid JSON. Paste the whole JSON answer from the AI.');
  }
  if (Array.isArray(json)) json = { items: json };
  const r = resultSchema.safeParse(json);
  if (!r.success) {
    const i = r.error.issues[0];
    throw new Error(`Not a re-sort result (${i?.path.join('.') || 'root'}: ${i?.message}).`);
  }
  const live = state.items.filter((i) => !i.deleted_at);
  const capById = new Map<string, VaultCapture>(state.captures.map((c) => [c.id, c]));
  const resolveCap = resolver(state.captures.map((c) => c.id), 'c');
  const resolveItem = resolver(live.map((i) => i.id), 'i');
  const warnings: string[] = [];
  const now = new Date(nowMs);

  const items: Item[] = [];
  const sources: ItemSource[] = [];
  const replaced = new Set<string>();
  const coveredCaptures = new Set<string>();
  let unknownRefs = 0;

  r.data.items.forEach((ri) => {
    const id = newId();
    const caps: { id: string; excerpt: string }[] = [];
    for (const f of ri.from ?? []) {
      const ref = typeof f === 'string' ? f : f.capture;
      const cid = resolveCap(ref);
      if (!cid) {
        unknownRefs++;
        continue;
      }
      coveredCaptures.add(cid);
      const ex = typeof f === 'string' ? '' : (f.excerpt ?? '').trim();
      caps.push({ id: cid, excerpt: ex || (capById.get(cid)?.transcript ?? '').slice(0, 280) });
    }
    const reps = (ri.replaces ?? []).map(resolveItem).filter((x): x is string => !!x);
    reps.forEach((x) => replaced.add(x));
    const repItems = live.filter((i) => reps.includes(i.id));
    const times = caps.map((c) => capById.get(c.id)?.created_at ?? nowMs);
    const created = times.length ? Math.min(...times) : Math.min(nowMs, ...repItems.map((i) => i.created_at));
    const seen = times.length ? Math.max(...times) : Math.max(0, ...repItems.map((i) => i.last_seen_at)) || nowMs;
    const count = Math.max(1, new Set(caps.map((c) => c.id)).size, ...repItems.map((i) => i.count));
    items.push({
      id,
      type: ri.type,
      text: ri.text.trim(),
      person: ri.person?.trim() || null,
      due_date: normaliseDueDate(ri.due_date),
      status: ri.status ?? 'open',
      count,
      created_at: created,
      updated_at: nowMs,
      last_seen_at: seen,
      deleted_at: null,
    });
    const seenKey = new Set<string>();
    for (const c of caps) {
      const k = `${c.id}|${c.excerpt}`;
      if (seenKey.has(k)) continue;
      seenKey.add(k);
      sources.push({ item_id: id, capture_id: c.id, excerpt: c.excerpt, created_at: nowMs });
    }
  });

  const links: ItemLink[] = [];
  const linkKeys = new Set<string>();
  r.data.items.forEach((ri, idx) => {
    for (const j of ri.related ?? []) {
      if (j === idx || j < 0 || j >= items.length) continue;
      const [a, b] = linkPair(items[idx]!.id, items[j]!.id);
      if (!linkKeys.has(`${a}|${b}`)) {
        linkKeys.add(`${a}|${b}`);
        links.push({ item_id_a: a, item_id_b: b });
      }
    }
  });

  // Old items go to the trash when they were replaced explicitly, or when every capture they came from was re-sorted.
  const capsOf = new Map<string, Set<string>>();
  for (const s of state.sources) capsOf.set(s.item_id, (capsOf.get(s.item_id) ?? new Set()).add(s.capture_id));
  const trashIds = live
    .filter((i) => {
      if (replaced.has(i.id)) return true;
      const cs = capsOf.get(i.id);
      return !!cs && cs.size > 0 && [...cs].every((c) => coveredCaptures.has(c));
    })
    .map((i) => i.id);

  if (unknownRefs) warnings.push(`${unknownRefs} capture reference(s) did not match and were skipped.`);
  const kept = live.length - trashIds.length;
  if (kept > 0) warnings.push(`${kept} existing item(s) were not covered by the result and were kept.`);
  void now;
  return { trashIds, items, sources, links, warnings };
}

/** Applies a plan to an in-memory state (used by the website; the phone applies it in SQLite). */
export function applyResortToState(state: VaultState, plan: ResortPlan, nowMs: number): VaultState {
  const trash = new Set(plan.trashIds);
  return {
    ...state,
    items: [...state.items.map((i) => (trash.has(i.id) ? { ...i, deleted_at: nowMs, updated_at: nowMs } : i)), ...plan.items],
    sources: [...state.sources, ...plan.sources],
    links: [...state.links, ...plan.links],
  };
}
