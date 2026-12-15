import { useSyncExternalStore } from 'react';
import { buildGraph, type Graph, type GraphOptions } from '@core/graph';
import { driveAccountEmail, driveRemote } from '@core/driveStore';
import { githubRemote } from '@core/githubStore';
import { SyncError, type RemoteStore } from '@core/remoteStore';
import { applyResortToState, buildResortRequest, planResort, type ResortPlan } from '@core/resort';
import { syncOnce } from '@core/syncEngine';
import type { Item } from '@core/types';
import { decodePairing, emptyState, keyBytes, syncConfigSchema, type SyncConfig, type VaultState } from '@core/vault';
import { cachedToken, forgetToken, preloadGoogle, requestGoogleToken } from '../lib/googleAuth';

/**
 * Website data layer. The vault is cached in localStorage so the page opens instantly and works
 * offline; edits are applied locally first and pushed to the encrypted GitHub vault in the background.
 */
const CFG_KEY = 'ib.sync.v1';
const STATE_KEY = 'ib.state.v1';

/** 'signin': paired with Google Drive, waiting for the user to click "Sign in with Google". */
export type SyncPhase = 'unpaired' | 'idle' | 'syncing' | 'error' | 'offline' | 'signin';

export interface WebStore {
  config: SyncConfig | null;
  state: VaultState;
  phase: SyncPhase;
  lastSyncAt: number | null;
  error: string | null;
  /** first successful pull has happened (or a cache exists) */
  ready: boolean;
}

function loadJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function loadConfig(): SyncConfig | null {
  const raw = loadJson<unknown>(CFG_KEY);
  const r = syncConfigSchema.safeParse(raw);
  return r.success ? r.data : null;
}

const cachedState = loadJson<VaultState>(STATE_KEY);
let store: WebStore = {
  config: loadConfig(),
  state: cachedState ?? emptyState(),
  phase: 'unpaired',
  lastSyncAt: Number(localStorage.getItem('ib.lastSyncAt')) || null,
  error: null,
  ready: !!cachedState,
};
store.phase = store.config ? 'idle' : 'unpaired';

const listeners = new Set<() => void>();
function set(p: Partial<WebStore>) {
  store = { ...store, ...p };
  if (p.state) localStorage.setItem(STATE_KEY, JSON.stringify(store.state));
  listeners.forEach((l) => l());
}

export function useStore(): WebStore {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => store,
  );
}
export const getStore = () => store;

// ---------- pairing ----------

/** Accepts the full pairing link from the phone, or just the code after "#pair=". */
export function pair(linkOrCode: string): void {
  const code = linkOrCode.includes('#pair=') ? linkOrCode.split('#pair=')[1]! : linkOrCode;
  const cfg = decodePairing(code);
  localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
  set({ config: cfg, phase: 'idle', error: null });
  if (cfg.provider === 'drive') preloadGoogle();
  void syncNow();
}

/** Reads a pairing code from the URL fragment once, then removes it from the address bar and history. */
export function pairFromLocationHash(): boolean {
  const h = window.location.hash;
  if (!h.startsWith('#pair=')) return false;
  history.replaceState(null, '', window.location.pathname + window.location.search);
  try {
    pair(h.slice('#pair='.length));
    return true;
  } catch (e) {
    set({ error: `That pairing link is not valid: ${(e as Error).message}` });
    return false;
  }
}

export function unpair(): void {
  forgetToken();
  localStorage.removeItem(CFG_KEY);
  localStorage.removeItem(STATE_KEY);
  localStorage.removeItem('ib.lastSyncAt');
  set({ config: null, state: emptyState(), phase: 'unpaired', lastSyncAt: null, error: null, ready: false });
}

// ---------- Google Drive ----------

class NeedsGoogleSignIn extends SyncError {
  constructor() {
    super('Sign in with Google to sync.', 'auth');
  }
}

/** Drive tokens come only from a click (see googleAuth.ts); without one, sync waits in the 'signin' phase. */
const webDriveAuth = {
  async getToken(fresh: boolean): Promise<string> {
    if (fresh) forgetToken();
    const t = cachedToken();
    if (!t) throw new NeedsGoogleSignIn();
    return t;
  },
};

/** Called from the "Sign in with Google" button. Checks the account is the one the phone uses. */
export async function signInWithGoogle(): Promise<void> {
  const cfg = store.config;
  if (cfg?.provider !== 'drive') return;
  try {
    const token = await requestGoogleToken(cfg.account);
    const email = await driveAccountEmail(token);
    if (email && email.toLowerCase() !== cfg.account.toLowerCase()) {
      forgetToken();
      set({
        phase: 'signin',
        error: `You signed in as ${email}, but your phone syncs with ${cfg.account}. Sign in with that account.`,
      });
      return;
    }
    set({ error: null });
    await syncNow();
  } catch (e) {
    set({ phase: 'signin', error: (e as Error).message });
  }
}

function remoteFor(cfg: SyncConfig): RemoteStore {
  return cfg.provider === 'drive' ? driveRemote(webDriveAuth) : githubRemote(cfg, 'web');
}

// ---------- sync ----------

let running: Promise<void> | null = null;
let again = false;

export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await runOnce();
      } while (again);
    } finally {
      running = null;
    }
  })();
  return running;
}

async function runOnce() {
  const cfg = store.config;
  if (!cfg) return;
  if (!navigator.onLine) {
    set({ phase: 'offline' });
    return;
  }
  set({ phase: 'syncing' });
  try {
    await syncOnce({
      key: keyBytes(cfg),
      store: remoteFor(cfg),
      device: 'web',
      side: 'web',
      loadLocal: async () => store.state,
      saveLocal: async (m) => set({ state: m }),
      randomBytes: (n) => crypto.getRandomValues(new Uint8Array(n)),
    });
    const at = Date.now();
    localStorage.setItem('ib.lastSyncAt', String(at));
    set({ phase: 'idle', lastSyncAt: at, error: null, ready: true });
  } catch (e) {
    if (e instanceof NeedsGoogleSignIn) {
      set({ phase: 'signin' });
      return;
    }
    const offline = e instanceof SyncError && e.kind === 'network';
    set({ phase: offline ? 'offline' : 'error', error: (e as Error).message });
  }
}

let pushTimer: ReturnType<typeof setTimeout> | null = null;
function schedulePush() {
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void syncNow(), 1200);
}

/** Starts background sync: on load, every 30 s while visible, on focus and when the network returns. */
export function startBackgroundSync(): () => void {
  pairFromLocationHash();
  if (store.config) void syncNow();
  const tick = setInterval(() => {
    if (document.visibilityState === 'visible') void syncNow();
  }, 30_000);
  const onFocus = () => void syncNow();
  window.addEventListener('focus', onFocus);
  window.addEventListener('online', onFocus);
  return () => {
    clearInterval(tick);
    window.removeEventListener('focus', onFocus);
    window.removeEventListener('online', onFocus);
  };
}

// ---------- edits (local first, then pushed) ----------

function mutateItems(fn: (items: Item[]) => Item[]) {
  set({ state: { ...store.state, items: fn(store.state.items) } });
  schedulePush();
}

export type ItemPatch = Partial<Pick<Item, 'text' | 'type' | 'person' | 'due_date' | 'status'>>;

export function updateItem(id: string, patch: ItemPatch): void {
  const now = Date.now();
  mutateItems((items) => items.map((i) => (i.id === id ? { ...i, ...patch, updated_at: now } : i)));
}

export function toggleDone(id: string): void {
  const it = store.state.items.find((i) => i.id === id);
  if (it) updateItem(id, { status: it.status === 'done' ? 'open' : 'done' });
}

export function trashItem(id: string): void {
  const now = Date.now();
  mutateItems((items) => items.map((i) => (i.id === id ? { ...i, deleted_at: now, updated_at: now } : i)));
}

export function restoreItem(id: string): void {
  const now = Date.now();
  mutateItems((items) => items.map((i) => (i.id === id ? { ...i, deleted_at: null, updated_at: now } : i)));
}

export function emptyTrash(): number {
  const now = Date.now();
  const gone = new Set(store.state.items.filter((i) => i.deleted_at).map((i) => i.id));
  const s = store.state;
  set({
    state: {
      ...s,
      items: s.items.filter((i) => !gone.has(i.id)),
      sources: s.sources.filter((x) => !gone.has(x.item_id)),
      links: s.links.filter((l) => !gone.has(l.item_id_a) && !gone.has(l.item_id_b)),
      purged: [...s.purged, ...[...gone].map((id) => ({ id, purged_at: now }))],
    },
  });
  schedulePush();
  return gone.size;
}

// ---------- selectors ----------

export const liveItems = (s: VaultState) => s.items.filter((i) => !i.deleted_at);
export const trashedItems = (s: VaultState) =>
  s.items.filter((i) => i.deleted_at).sort((a, b) => (b.deleted_at ?? 0) - (a.deleted_at ?? 0));

export function sourcesFor(s: VaultState, itemId: string) {
  const caps = new Map(s.captures.map((c) => [c.id, c]));
  return s.sources
    .filter((x) => x.item_id === itemId)
    .map((x) => ({ ...x, capture: caps.get(x.capture_id) ?? null }))
    .sort((a, b) => (b.capture?.created_at ?? 0) - (a.capture?.created_at ?? 0));
}

export function relatedFor(s: VaultState, itemId: string): Item[] {
  const ids = new Set(
    s.links.flatMap((l) => (l.item_id_a === itemId ? [l.item_id_b] : l.item_id_b === itemId ? [l.item_id_a] : [])),
  );
  return liveItems(s).filter((i) => ids.has(i.id));
}

let graphCache: { key: VaultState; opts: string; g: Graph } | null = null;
export function graphOf(s: VaultState, opts: GraphOptions = {}): Graph {
  const k = JSON.stringify(opts);
  if (graphCache && graphCache.key === s && graphCache.opts === k) return graphCache.g;
  const g = buildGraph(s, opts);
  graphCache = { key: s, opts: k, g };
  return g;
}

// ---------- AI re-sort ----------

export function downloadForAi(): void {
  const req = buildResortRequest(store.state, new Date());
  const blob = new Blob([JSON.stringify(req, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `idea-bucket-for-ai-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export async function copyForAi(): Promise<void> {
  await navigator.clipboard.writeText(JSON.stringify(buildResortRequest(store.state, new Date())));
}

export function previewResort(text: string): ResortPlan {
  return planResort(text, store.state, Date.now(), () => crypto.randomUUID());
}

export function applyResort(plan: ResortPlan): void {
  set({ state: applyResortToState(store.state, plan, Date.now()) });
  schedulePush();
}
