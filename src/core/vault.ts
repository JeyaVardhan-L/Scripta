import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { z } from 'zod';
import { b64Decode, b64Encode, b64UrlEncode, utf8Decode, utf8Encode } from './bytes';
import { linkPair } from './merge';
import { CAPTURE_STATUSES, ITEM_TYPES } from './types';
import type { Capture, Item, ItemLink, ItemSource, Purged } from './types';

/**
 * The vault is the whole synced state, end-to-end encrypted and stored as ONE file in a private
 * GitHub repository. Phone and website both pull it, merge it with what they have (newest edit
 * wins per item, tombstones win over everything), and push the result back.
 */
export const VAULT_FORMAT = 'idea-bucket-vault';
export const VAULT_VERSION = 1;
export const VAULT_PATH = 'vault.json.enc';

export type VaultCapture = Pick<Capture, 'id' | 'transcript' | 'status' | 'error' | 'created_at' | 'duration_ms'>;

export interface VaultState {
  captures: VaultCapture[];
  items: Item[];
  sources: ItemSource[];
  links: ItemLink[];
  purged: Purged[];
}

export interface Vault extends VaultState {
  format: typeof VAULT_FORMAT;
  version: number;
  updated_at: number;
  device: string;
}

const vaultSchema = z.object({
  format: z.literal(VAULT_FORMAT),
  version: z.number().int().max(VAULT_VERSION),
  updated_at: z.number(),
  device: z.string().catch('unknown'),
  captures: z.array(
    z.object({
      id: z.string(),
      transcript: z.string().nullable(),
      status: z.enum(CAPTURE_STATUSES),
      error: z.string().nullable().catch(null),
      created_at: z.number(),
      duration_ms: z.number().nullable().catch(null),
    }),
  ),
  items: z.array(
    z.object({
      id: z.string(),
      type: z.enum(ITEM_TYPES),
      text: z.string(),
      person: z.string().nullable(),
      due_date: z.string().nullable(),
      status: z.enum(['open', 'done']),
      count: z.number().int().min(1),
      created_at: z.number(),
      updated_at: z.number(),
      last_seen_at: z.number(),
      deleted_at: z.number().nullable().optional(),
    }),
  ),
  sources: z.array(
    z.object({ item_id: z.string(), capture_id: z.string(), excerpt: z.string(), created_at: z.number().catch(0) }),
  ),
  links: z.array(z.object({ item_id_a: z.string(), item_id_b: z.string() })),
  purged: z.array(z.object({ id: z.string(), purged_at: z.number() })),
});

export const emptyState = (): VaultState => ({ captures: [], items: [], sources: [], links: [], purged: [] });

export function toVaultCapture(c: Capture): VaultCapture {
  return {
    id: c.id,
    transcript: c.transcript,
    status: c.status,
    error: c.error,
    created_at: c.created_at,
    duration_ms: c.duration_ms,
  };
}

const sourceKey = (s: ItemSource) => `${s.item_id}|${s.capture_id}|${s.excerpt}`;

/**
 * Merges two states. `prefer` decides captures, which only the phone changes:
 * the phone keeps its own copy, the website takes the remote one.
 */
export function mergeStates(local: VaultState, remote: VaultState, prefer: 'local' | 'remote'): VaultState {
  const purgedMap = new Map<string, number>();
  for (const p of [...local.purged, ...remote.purged])
    purgedMap.set(p.id, Math.max(purgedMap.get(p.id) ?? 0, p.purged_at));
  const gone = (id: string) => purgedMap.has(id);

  const items = new Map<string, Item>();
  for (const it of remote.items) if (!gone(it.id)) items.set(it.id, it);
  for (const it of local.items) {
    if (gone(it.id)) continue;
    const r = items.get(it.id);
    if (!r || it.updated_at >= r.updated_at) items.set(it.id, it);
  }

  const captures = new Map<string, VaultCapture>();
  const [first, second] = prefer === 'local' ? [remote, local] : [local, remote];
  for (const c of first.captures) if (!gone(c.id)) captures.set(c.id, c);
  for (const c of second.captures) if (!gone(c.id)) captures.set(c.id, c);

  const sources = new Map<string, ItemSource>();
  for (const s of [...remote.sources, ...local.sources]) {
    if (gone(s.item_id) || gone(s.capture_id)) continue;
    const k = sourceKey(s);
    if (!sources.has(k)) sources.set(k, s);
  }

  const links = new Map<string, ItemLink>();
  for (const l of [...remote.links, ...local.links]) {
    if (gone(l.item_id_a) || gone(l.item_id_b)) continue;
    const [a, b] = linkPair(l.item_id_a, l.item_id_b);
    links.set(`${a}|${b}`, { item_id_a: a, item_id_b: b });
  }

  return {
    captures: [...captures.values()].sort((a, b) => a.created_at - b.created_at),
    items: [...items.values()].sort((a, b) => a.created_at - b.created_at || a.id.localeCompare(b.id)),
    sources: [...sources.values()].sort(
      (a, b) => a.created_at - b.created_at || sourceKey(a).localeCompare(sourceKey(b)),
    ),
    links: [...links.values()].sort((a, b) =>
      `${a.item_id_a}|${a.item_id_b}`.localeCompare(`${b.item_id_a}|${b.item_id_b}`),
    ),
    purged: [...purgedMap.entries()]
      .map(([id, purged_at]) => ({ id, purged_at }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  };
}

/** Order-independent fingerprint, used to skip writes when nothing changed. */
export function fingerprint(s: VaultState): string {
  const norm = mergeStates(s, emptyState(), 'local');
  const items = norm.items.map((i) => ({ ...i, deleted_at: i.deleted_at ?? null }));
  const parts = [
    JSON.stringify(norm.captures.map((c) => [c.id, c.status, c.transcript])),
    JSON.stringify(items),
    JSON.stringify(norm.sources),
    JSON.stringify(norm.links),
    JSON.stringify(norm.purged),
  ];
  // FNV-1a over the JSON is plenty to detect change
  let h = 0x811c9dc5;
  const str = parts.join('#');
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${str.length}:${h.toString(16)}`;
}

export function buildVault(state: VaultState, now: number, device: string): Vault {
  return { format: VAULT_FORMAT, version: VAULT_VERSION, updated_at: now, device, ...state };
}

export function parseVault(json: string): Vault {
  return vaultSchema.parse(JSON.parse(json)) as Vault;
}

// ---------- encryption (XChaCha20-Poly1305, 32-byte key that never leaves the paired devices) ----------

export interface Envelope {
  format: 'idea-bucket-vault-enc';
  v: 1;
  alg: 'xchacha20-poly1305';
  n: string;
  c: string;
}

export function encryptVault(v: Vault, key: Uint8Array, nonce24: Uint8Array): string {
  if (key.length !== 32 || nonce24.length !== 24) throw new Error('bad key or nonce length');
  const ct = xchacha20poly1305(key, nonce24).encrypt(utf8Encode(JSON.stringify(v)));
  const env: Envelope = {
    format: 'idea-bucket-vault-enc',
    v: 1,
    alg: 'xchacha20-poly1305',
    n: b64Encode(nonce24),
    c: b64Encode(ct),
  };
  return JSON.stringify(env);
}

export function decryptVault(text: string, key: Uint8Array): Vault {
  const env = JSON.parse(text) as Envelope;
  if (env.format !== 'idea-bucket-vault-enc') throw new Error('Not an Idea Bucket vault');
  let pt: Uint8Array;
  try {
    pt = xchacha20poly1305(key, b64Decode(env.n)).decrypt(b64Decode(env.c));
  } catch {
    throw new Error('Could not decrypt the vault: this device has a different sync key. Pair it again.');
  }
  return parseVault(utf8Decode(pt));
}

// ---------- pairing ----------

/** Where the encrypted vault lives: a private GitHub repository, or the app's hidden folder in the user's Google Drive. */
export interface GithubSyncConfig {
  provider: 'github';
  owner: string;
  repo: string;
  token: string;
  /** base64url, 32 bytes */
  key: string;
}

export interface DriveSyncConfig {
  provider: 'drive';
  /** the Google account's email, so the website signs in to the same Drive */
  account: string;
  /** base64url, 32 bytes */
  key: string;
}

export type SyncConfig = GithubSyncConfig | DriveSyncConfig;

const keySchema = z.string().min(40);

const githubConfigSchema = z.object({
  provider: z.literal('github'),
  owner: z.string().regex(/^[A-Za-z0-9-]+$/),
  repo: z.string().regex(/^[A-Za-z0-9._-]+$/),
  token: z.string().min(10),
  key: keySchema,
});

const driveConfigSchema = z.object({
  provider: z.literal('drive'),
  account: z.string().min(3),
  key: keySchema,
});

/** Configs saved before Drive existed have no `provider`: they are GitHub. */
export const syncConfigSchema = z.preprocess(
  (v) => (v && typeof v === 'object' && !('provider' in v) ? { ...v, provider: 'github' } : v),
  z.discriminatedUnion('provider', [githubConfigSchema, driveConfigSchema]),
);

/** Short human label: "owner/repo" or "Google Drive (me@example.com)". */
export function syncLabel(cfg: SyncConfig): string {
  return cfg.provider === 'drive' ? `Google Drive (${cfg.account})` : `${cfg.owner}/${cfg.repo}`;
}

export function encodePairing(cfg: SyncConfig): string {
  const body =
    cfg.provider === 'drive'
      ? { v: 2, p: 'drive', a: cfg.account, k: cfg.key }
      : { v: 1, o: cfg.owner, r: cfg.repo, t: cfg.token, k: cfg.key };
  return b64UrlEncode(utf8Encode(JSON.stringify(body)));
}

export function decodePairing(code: string): SyncConfig {
  const raw = JSON.parse(utf8Decode(b64Decode(code.trim()))) as {
    p?: string;
    a?: string;
    o?: string;
    r?: string;
    t?: string;
    k?: string;
  };
  if (raw.p === 'drive') return syncConfigSchema.parse({ provider: 'drive', account: raw.a, key: raw.k });
  return syncConfigSchema.parse({ provider: 'github', owner: raw.o, repo: raw.r, token: raw.t, key: raw.k });
}

export function keyBytes(cfg: SyncConfig): Uint8Array {
  const k = b64Decode(cfg.key);
  if (k.length !== 32) throw new Error('Sync key must be 32 bytes');
  return k;
}

/** Website URL that pairs a browser in one click; the secret stays in the #fragment and is never sent to a server. */
export function pairingUrl(siteUrl: string, cfg: SyncConfig): string {
  return `${siteUrl.replace(/\/+$/, '')}/#pair=${encodePairing(cfg)}`;
}
