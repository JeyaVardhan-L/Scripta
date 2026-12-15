import * as Crypto from 'expo-crypto';
import * as Network from 'expo-network';
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { b64UrlEncode } from '../core/bytes';
import { driveRemote } from '../core/driveStore';
import { githubRemote } from '../core/githubStore';
import { SyncError, type RemoteStore } from '../core/remoteStore';
import { syncOnce } from '../core/syncEngine';
import { keyBytes, pairingUrl, syncConfigSchema, syncLabel, type SyncConfig } from '../core/vault';
import { kvStore, subscribe as onDbChange } from '../db/database';
import * as repo from '../db/repo';
import { phoneDriveAuth, signOutOfGoogle } from './googleAuth';

/** Public website (GitHub Pages) that opens the same encrypted vault. */
import { SITE_URL } from './repoInfo';

export { SITE_URL };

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

let status: SyncStatus = {
  phase: 'off',
  configured: false,
  repoLabel: null,
  lastSyncAt: null,
  lastError: null,
  pending: false,
};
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

/** The 32-byte encryption key, created once and kept across disconnects and provider switches so data stays readable. */
async function vaultKey(): Promise<string> {
  const prev = await getSyncConfig();
  const key = prev?.key ?? (await SecureStore.getItemAsync(KEY_KEY)) ?? b64UrlEncode(Crypto.getRandomBytes(32));
  await SecureStore.setItemAsync(KEY_KEY, key);
  return key;
}

async function store(cfg: SyncConfig): Promise<SyncConfig> {
  await SecureStore.setItemAsync(CFG_KEY, JSON.stringify(cfg));
  cfgCache = cfg;
  setStatus({ configured: true, phase: 'idle', repoLabel: syncLabel(cfg), lastError: null });
  return cfg;
}

/** Saves owner/repo/token for GitHub sync. */
export async function saveSyncConfig(input: { owner: string; repo: string; token: string }): Promise<SyncConfig> {
  const key = await vaultKey();
  return store(
    syncConfigSchema.parse({
      provider: 'github',
      owner: input.owner.trim(),
      repo: input.repo.trim(),
      token: input.token.trim(),
      key,
    }),
  );
}

/** Switches sync to Google Drive for an account the user just signed in with. */
export async function saveDriveConfig(account: string): Promise<SyncConfig> {
  const key = await vaultKey();
  return store(syncConfigSchema.parse({ provider: 'drive', account, key }));
}

/** Forgets the token (or Google sign-in) on this phone. The encryption key is kept so reconnecting reads the same vault. */
export async function disconnectSync(): Promise<void> {
  const cfg = await getSyncConfig();
  await SecureStore.deleteItemAsync(CFG_KEY);
  cfgCache = null;
  if (cfg?.provider === 'drive') await signOutOfGoogle();
  setStatus({ configured: false, phase: 'off', repoLabel: null, lastError: null });
}

function remoteFor(cfg: SyncConfig, device: string): RemoteStore {
  return cfg.provider === 'drive' ? driveRemote(phoneDriveAuth) : githubRemote(cfg, device);
}

/** One-time link for the website: opening it on the PC pairs that browser for good. */
export async function getPairingLink(): Promise<string | null> {
  const cfg = await getSyncConfig();
  return cfg ? pairingUrl(SITE_URL, cfg) : null;
}

/** Link that opens GitHub's "new fine-grained token" page pre-filled for this repo. */
export function tokenCreationUrl(owner: string): string {
  const q = new URLSearchParams({
    name: 'Scripta sync',
    description: 'Lets the Scripta app and website read and write the encrypted vault file in one private repository.',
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
  setStatus({ phase: 'syncing', configured: true, repoLabel: syncLabel(cfg) });
  try {
    const device = `android-${Platform.Version}`;
    await syncOnce({
      key: keyBytes(cfg),
      store: remoteFor(cfg, device),
      device,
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
    setStatus({
      phase: e instanceof SyncError && e.kind === 'network' ? 'offline' : 'error',
      lastError: msg,
      pending: true,
    });
  }
}

let suppressNextChange = false;
let debounce: ReturnType<typeof setTimeout> | null = null;

/** Call once at start-up: loads status and syncs after every local change (debounced) and when the network returns. */
export async function startSync(): Promise<void> {
  const cfg = await getSyncConfig();
  const last = Number((await kvStore.get('sync.lastAt')) ?? '') || null;
  setStatus({
    configured: !!cfg,
    phase: cfg ? 'idle' : 'off',
    repoLabel: cfg ? syncLabel(cfg) : null,
    lastSyncAt: last,
  });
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
