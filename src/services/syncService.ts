import * as Crypto from 'expo-crypto';
import * as Network from 'expo-network';
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { b64UrlEncode } from '../core/bytes';
import { SyncError } from '../core/githubStore';
import { syncOnce } from '../core/syncEngine';
import { pairingUrl, syncConfigSchema, type SyncConfig } from '../core/vault';
import { kvStore, subscribe as onDbChange } from '../db/database';
import * as repo from '../db/repo';

/** Public website (GitHub Pages) that opens the same encrypted vault. */
export const SITE_URL = 'https://jeyavardhan-l.github.io/idea_bucket';

const CFG_KEY = 'sync_config_v1';
const KEY_KEY = 'sync_key_v1';

export type SyncPhase = 'off' | 'idle' | 'syncing' | 'error' | 'offline';

export interface SyncStatus {
  phase: SyncPhase;
  configured: boolean;
  repoLabel: string | null;
  lastSyncAt: number | null;
  lastError: string | null;
  pending: boolean;
}

let status: SyncStatus = { phase: 'off', configured: false, repoLabel: null, lastSyncAt: null, lastError: null, pending: false };
const listeners = new Set<() => void>();
function setStatus(p: Partial<SyncStatus>) {
  status = { ...status, ...p };
  listeners.forEach((l) => l());
}

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => status,
  );
}

let cfgCache: SyncConfig | null | undefined;

export async function getSyncConfig(): Promise<SyncConfig | null> {
  if (cfgCache !== undefined) return cfgCache;
  try {
    const raw = await SecureStore.getItemAsync(CFG_KEY);
    cfgCache = raw ? syncConfigSchema.parse(JSON.parse(raw)) : null;
  } catch {
    cfgCache = null;
  }
  return cfgCache;
}

/** Saves owner/repo/token. Creates the 32-byte encryption key the first time (kept on reconnect so data stays readable). */
export async function saveSyncConfig(input: { owner: string; repo: string; token: string }): Promise<SyncConfig> {
  const prev = await getSyncConfig();
  const key = prev?.key ?? (await SecureStore.getItemAsync(KEY_KEY)) ?? b64UrlEncode(Crypto.getRandomBytes(32));
  await SecureStore.setItemAsync(KEY_KEY, key);
  const cfg = syncConfigSchema.parse({ owner: input.owner.trim(), repo: input.repo.trim(), token: input.token.trim(), key });
  await SecureStore.setItemAsync(CFG_KEY, JSON.stringify(cfg));
  cfgCache = cfg;
  setStatus({ configured: true, phase: 'idle', repoLabel: `${cfg.owner}/${cfg.repo}`, lastError: null });
  return cfg;
}

/** Forgets the token on this phone. The encryption key is kept so reconnecting reads the same vault. */
export async function disconnectSync(): Promise<void> {
  await SecureStore.deleteItemAsync(CFG_KEY);
  cfgCache = null;
  setStatus({ configured: false, phase: 'off', repoLabel: null, lastError: null });
}

/** One-time link for the website: opening it on the PC pairs that browser for good. */
export async function getPairingLink(): Promise<string | null> {
  const cfg = await getSyncConfig();
  return cfg ? pairingUrl(SITE_URL, cfg) : null;
}

/** Link that opens GitHub's "new fine-grained token" page pre-filled for this repo. */
export function tokenCreationUrl(owner: string): string {
  const q = new URLSearchParams({
    name: 'Idea Bucket sync',
    description: 'Lets the Idea Bucket app and website read and write the encrypted vault file in one private repository.',
    target_name: owner,
    expires_in: '366',
    contents: 'write',
  });
  return `https://github.com/settings/personal-access-tokens/new?${q.toString()}`;
}

let running: Promise<void> | null = null;
let again = false;

/** Runs a sync now (or right after the current one). Never throws; the result is in useSyncStatus(). */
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

async function runOnce(): Promise<void> {
  const cfg = await getSyncConfig();
  if (!cfg) {
    setStatus({ phase: 'off', configured: false });
    return;
  }
  try {
    const net = await Network.getNetworkStateAsync();
    if (net.isConnected === false || net.isInternetReachable === false) {
      setStatus({ phase: 'offline', pending: true });
      return;
    }
  } catch {
    /* unknown: try anyway */
  }
  setStatus({ phase: 'syncing', configured: true, repoLabel: `${cfg.owner}/${cfg.repo}` });
  try {
    await syncOnce({
      cfg,
      device: `android-${Platform.Version}`,
      side: 'phone',
      loadLocal: repo.loadVaultState,
      saveLocal: async (m) => {
        suppressNextChange = true;
        await repo.applyVaultState(m);
      },
      randomBytes: (n) => Crypto.getRandomBytes(n),
    });
    const at = Date.now();
    await kvStore.set('sync.lastAt', String(at));
    setStatus({ phase: 'idle', lastSyncAt: at, lastError: null, pending: false });
  } catch (e) {
    const msg = e instanceof SyncError || e instanceof Error ? e.message : String(e);
    setStatus({ phase: e instanceof SyncError && e.kind === 'network' ? 'offline' : 'error', lastError: msg, pending: true });
  }
}

let suppressNextChange = false;
let debounce: ReturnType<typeof setTimeout> | null = null;

/** Call once at start-up: loads status and syncs after every local change (debounced) and when the network returns. */
export async function startSync(): Promise<void> {
  const cfg = await getSyncConfig();
  const last = Number((await kvStore.get('sync.lastAt')) ?? '') || null;
  setStatus({ configured: !!cfg, phase: cfg ? 'idle' : 'off', repoLabel: cfg ? `${cfg.owner}/${cfg.repo}` : null, lastSyncAt: last });
  onDbChange(() => {
    if (suppressNextChange) {
      suppressNextChange = false;
      return;
    }
    if (!cfgCache) return;
    setStatus({ pending: true });
    if (debounce) clearTimeout(debounce);
    debounce = setTimeout(() => void syncNow(), 4000);
  });
  Network.addNetworkStateListener((s) => {
    if (s.isConnected && status.pending) void syncNow();
  });
  if (cfg) void syncNow();
}
