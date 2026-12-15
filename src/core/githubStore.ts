import { b64Decode, b64Encode, utf8Decode, utf8Encode } from './bytes';
import type { FetchLike } from './llmClient';
import { SyncError, type RemoteFile, type RemoteStore } from './remoteStore';
import { VAULT_PATH, type GithubSyncConfig } from './vault';

export { SyncError };

/** Minimal GitHub "contents" client for one file. Works from React Native and from browsers (CORS). */

const API = 'https://api.github.com';

function headers(cfg: GithubSyncConfig): Record<string, string> {
  return {
    Authorization: `Bearer ${cfg.token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

async function call(fetchImpl: FetchLike, url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetchImpl(url, { ...init, cache: 'no-store' } as RequestInit);
  } catch (e) {
    throw new SyncError(`Network problem: ${(e as Error).message}`, 'network');
  }
}

function fail(res: Response, what: string): never {
  if (res.status === 401) throw new SyncError('GitHub rejected the token (expired or revoked).', 'auth');
  if (res.status === 403)
    throw new SyncError('The token cannot access this repository (needs Contents: read and write).', 'auth');
  if (res.status === 404) throw new SyncError('Repository not found, or the token cannot see it.', 'notfound');
  if (res.status === 409 || res.status === 422) throw new SyncError('Someone else wrote first.', 'conflict');
  throw new SyncError(`${what} failed: HTTP ${res.status}`, 'other');
}

/** Reads the vault file. Returns null when it does not exist yet (first sync). */
export async function readVaultFile(cfg: GithubSyncConfig, fetchImpl: FetchLike = fetch): Promise<RemoteFile | null> {
  const base = `${API}/repos/${cfg.owner}/${cfg.repo}`;
  const res = await call(fetchImpl, `${base}/contents/${VAULT_PATH}?t=${Date.now()}`, { headers: headers(cfg) });
  if (res.status === 404) {
    // tell "no file yet" apart from "no repo"
    const repo = await call(fetchImpl, base, { headers: headers(cfg) });
    if (repo.ok) return null;
    fail(repo, 'Repository check');
  }
  if (!res.ok) fail(res, 'Read');
  const meta = (await res.json()) as { sha: string; content?: string; encoding?: string };
  let b64 = meta.encoding === 'base64' ? (meta.content ?? '') : '';
  if (!b64) {
    // files over 1 MB come back without content: fetch the blob instead
    const blob = await call(fetchImpl, `${base}/git/blobs/${meta.sha}`, { headers: headers(cfg) });
    if (!blob.ok) fail(blob, 'Read blob');
    b64 = ((await blob.json()) as { content: string }).content;
  }
  return { version: meta.sha, text: utf8Decode(b64Decode(b64)) };
}

/** Writes the vault file; `sha` must be the version that was read (null when creating). Returns the new sha. */
export async function writeVaultFile(
  cfg: GithubSyncConfig,
  text: string,
  sha: string | null,
  device: string,
  fetchImpl: FetchLike = fetch,
): Promise<string> {
  const res = await call(fetchImpl, `${API}/repos/${cfg.owner}/${cfg.repo}/contents/${VAULT_PATH}`, {
    method: 'PUT',
    headers: { ...headers(cfg), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: `sync from ${device}`,
      content: b64Encode(utf8Encode(text)),
      ...(sha ? { sha } : {}),
    }),
  });
  if (!res.ok) fail(res, 'Write');
  return ((await res.json()) as { content: { sha: string } }).content.sha;
}

export function githubRemote(cfg: GithubSyncConfig, device: string, fetchImpl: FetchLike = fetch): RemoteStore {
  return {
    read: () => readVaultFile(cfg, fetchImpl),
    write: (text, version) => writeVaultFile(cfg, text, version, device, fetchImpl),
  };
}
