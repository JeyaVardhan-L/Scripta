import * as Application from 'expo-application';
import { File, Paths } from 'expo-file-system';
import { getContentUriAsync } from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { useSyncExternalStore } from 'react';
import { kvStore } from '../db/database';
import { APP_REPO } from './repoInfo';

/**
 * Self-update from GitHub Releases. Every push to main publishes a signed APK as release
 * `v0.<phase>.<run>`, and versionCode = run number, so "newer" = higher run number.
 * Android still shows its own install confirmation (and asks once to allow installs from Scripta).
 */
const REPO = APP_REPO;

export interface UpdateInfo {
  version: string;
  versionCode: number;
  notes: string;
  publishedAt: string;
  apkUrl: string;
  sizeBytes: number;
}

export type UpdatePhase = 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'installing' | 'error';

export interface UpdateState {
  phase: UpdatePhase;
  current: string;
  currentCode: number;
  latest: UpdateInfo | null;
  progress: number;
  error: string | null;
  checkedAt: number | null;
}

let state: UpdateState = {
  phase: 'idle',
  current: Application.nativeApplicationVersion ?? '?',
  currentCode: Number(Application.nativeBuildVersion ?? '0') || 0,
  latest: null,
  progress: 0,
  error: null,
  checkedAt: null,
};
const listeners = new Set<() => void>();
function set(p: Partial<UpdateState>) {
  state = { ...state, ...p };
  listeners.forEach((l) => l());
}

export function useUpdate(): UpdateState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

/** "v0.4.17" → 17 (the run number is the versionCode). */
export function versionCodeFromTag(tag: string): number {
  const m = /^v?\d+\.\d+\.(\d+)$/.exec(tag.trim());
  return m ? Number(m[1]) : 0;
}

export async function checkForUpdate(opts: { force?: boolean } = {}): Promise<UpdateState> {
  if (state.phase === 'checking' || state.phase === 'downloading') return state;
  if (!opts.force) {
    const last = Number((await kvStore.get('update.checkedAt')) ?? 0);
    if (Date.now() - last < 6 * 3600_000 && state.phase !== 'idle') return state;
  }
  set({ phase: 'checking', error: null });
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) throw new Error(`GitHub answered HTTP ${res.status}`);
    const r = (await res.json()) as { tag_name: string; body: string | null; published_at: string; assets: { name: string; browser_download_url: string; size: number }[] };
    const apk = r.assets.find((a) => a.name.endsWith('.apk'));
    const code = versionCodeFromTag(r.tag_name);
    await kvStore.set('update.checkedAt', String(Date.now()));
    if (!apk || code <= state.currentCode) {
      set({ phase: 'none', latest: null, checkedAt: Date.now() });
    } else {
      set({
        phase: 'available',
        checkedAt: Date.now(),
        latest: { version: r.tag_name.replace(/^v/, ''), versionCode: code, notes: r.body ?? '', publishedAt: r.published_at, apkUrl: apk.browser_download_url, sizeBytes: apk.size },
      });
    }
  } catch (e) {
    set({ phase: 'error', error: `Could not check for updates: ${(e as Error).message}` });
  }
  return state;
}

export async function downloadAndInstall(): Promise<void> {
  const latest = state.latest;
  if (!latest || state.phase === 'downloading') return;
  set({ phase: 'downloading', progress: 0, error: null });
  const file = new File(Paths.cache, `idea-bucket-${latest.version}.apk`);
  try {
    if (file.exists && file.size !== latest.sizeBytes) file.delete();
    if (!file.exists) {
      await File.downloadFileAsync(latest.apkUrl, file, {
        idempotent: true,
        onProgress: ({ bytesWritten, totalBytes }) => {
          const total = totalBytes > 0 ? totalBytes : latest.sizeBytes;
          if (total > 0) set({ progress: Math.min(1, bytesWritten / total) });
        },
      });
    }
    if ((file.size ?? 0) < latest.sizeBytes * 0.98) throw new Error('download incomplete');
    set({ phase: 'installing', progress: 1 });
    const contentUri = await getContentUriAsync(file.uri);
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: contentUri,
      type: 'application/vnd.android.package-archive',
      flags: 1 | 0x10000000, // FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK
    });
    set({ phase: 'available' });
  } catch (e) {
    try {
      if (file.exists) file.delete();
    } catch {
      /* ignore */
    }
    set({ phase: 'error', error: `Update failed: ${(e as Error).message}` });
  }
}

/** Removes downloaded installers of the version that is now running. */
export function cleanupOldApks(): void {
  try {
    for (const f of Paths.cache.list()) if (f instanceof File && /^idea-bucket-.*\.apk$/.test(f.name)) f.delete();
  } catch {
    /* ignore */
  }
}

export { formatBytes } from './resortService';
