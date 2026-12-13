import { readVaultFile, SyncError, writeVaultFile } from './githubStore';
import type { FetchLike } from './llmClient';
import { buildVault, decryptVault, emptyState, encryptVault, fingerprint, keyBytes, mergeStates, type SyncConfig, type VaultState } from './vault';

export interface SyncDeps {
  cfg: SyncConfig;
  device: string;
  side: 'phone' | 'web';
  loadLocal: () => Promise<VaultState>;
  /** Applies the merged state locally. Only called when it differs from what was loaded. */
  saveLocal: (merged: VaultState) => Promise<void>;
  randomBytes: (n: number) => Uint8Array;
  now?: () => number;
  fetchImpl?: FetchLike;
}

export interface SyncResult {
  pulled: boolean;
  pushed: boolean;
  items: number;
}

/** pull → merge → apply locally → push if the remote is behind. Retries on write conflicts. */
export async function syncOnce(d: SyncDeps): Promise<SyncResult> {
  const now = d.now ?? Date.now;
  const key = keyBytes(d.cfg);
  for (let attempt = 0; attempt < 4; attempt++) {
    const local = await d.loadLocal();
    const remoteFile = await readVaultFile(d.cfg, d.fetchImpl);
    const remote = remoteFile ? decryptVault(remoteFile.text, key) : emptyState();
    const merged = mergeStates(local, remote, d.side === 'phone' ? 'local' : 'remote');
    const fm = fingerprint(merged);
    const pulled = fm !== fingerprint(local);
    if (pulled) await d.saveLocal(merged);
    const needPush = !remoteFile || fm !== fingerprint(remote);
    if (!needPush) return { pulled, pushed: false, items: merged.items.length };
    const text = encryptVault(buildVault(merged, now(), d.device), key, d.randomBytes(24));
    try {
      await writeVaultFile(d.cfg, text, remoteFile?.sha ?? null, d.device, d.fetchImpl);
      return { pulled, pushed: true, items: merged.items.length };
    } catch (e) {
      if (e instanceof SyncError && e.kind === 'conflict') continue;
      throw e;
    }
  }
  throw new SyncError('Gave up after repeated write conflicts; will retry later.', 'conflict');
}
