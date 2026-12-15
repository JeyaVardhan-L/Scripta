import { SyncError, type RemoteStore } from './remoteStore';
import { buildVault, decryptVault, emptyState, encryptVault, fingerprint, mergeStates, type VaultState } from './vault';

export interface SyncDeps {
  /** 32-byte vault key */
  key: Uint8Array;
  store: RemoteStore;
  device: string;
  side: 'phone' | 'web';
  loadLocal: () => Promise<VaultState>;
  /** Applies the merged state locally. Only called when it differs from what was loaded. */
  saveLocal: (merged: VaultState) => Promise<void>;
  randomBytes: (n: number) => Uint8Array;
  now?: () => number;
}

export interface SyncResult {
  pulled: boolean;
  pushed: boolean;
  items: number;
}

/** pull → merge → apply locally → push if the remote is behind. Retries on write conflicts. */
export async function syncOnce(d: SyncDeps): Promise<SyncResult> {
  const now = d.now ?? Date.now;
  const key = d.key;
  for (let attempt = 0; attempt < 4; attempt++) {
    const local = await d.loadLocal();
    const remoteFile = await d.store.read();
    const remote = remoteFile ? decryptVault(remoteFile.text, key) : emptyState();
    const merged = mergeStates(local, remote, d.side === 'phone' ? 'local' : 'remote');
    const fm = fingerprint(merged);
    const pulled = fm !== fingerprint(local);
    if (pulled) await d.saveLocal(merged);
    const needPush = !remoteFile || fm !== fingerprint(remote);
    if (!needPush) return { pulled, pushed: false, items: merged.items.length };
    const text = encryptVault(buildVault(merged, now(), d.device), key, d.randomBytes(24));
    try {
      await d.store.write(text, remoteFile?.version ?? null);
      return { pulled, pushed: true, items: merged.items.length };
    } catch (e) {
      if (e instanceof SyncError && e.kind === 'conflict') continue;
      throw e;
    }
  }
  throw new SyncError('Gave up after repeated write conflicts; will retry later.', 'conflict');
}
