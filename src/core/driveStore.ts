import type { FetchLike } from './llmClient';
import { SyncError, type RemoteFile, type RemoteStore } from './remoteStore';
import { VAULT_PATH } from './vault';

/**
 * The vault in Google Drive's hidden app folder (scope drive.appdata). Only this app can see that folder:
 * not the user's Drive listing, and not other apps. Works from React Native and from browsers (CORS).
 *
 * Drive has no compare-and-swap, so a write first checks the file's head revision. Two devices writing in the
 * same instant can still overwrite each other; the loser keeps its data locally and pushes it again on its next
 * sync, because merging is a union with newest-edit-wins.
 */

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

export interface DriveAuth {
  /** A valid OAuth access token with DRIVE_SCOPE. `fresh` asks for a new one after Drive rejected the last. */
  getToken: (fresh: boolean) => Promise<string>;
}

interface DriveFileMeta {
  id: string;
  headRevisionId?: string;
}

export function driveRemote(auth: DriveAuth, fetchImpl: FetchLike = fetch): RemoteStore {
  async function call(url: string, init: RequestInit = {}): Promise<Response> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const token = await auth.getToken(attempt > 0);
      let res: Response;
      try {
        res = await fetchImpl(url, {
          ...init,
          cache: 'no-store',
          headers: { ...(init.headers as Record<string, string> | undefined), Authorization: `Bearer ${token}` },
        } as RequestInit);
      } catch (e) {
        throw new SyncError(`Network problem: ${(e as Error).message}`, 'network');
      }
      if (res.status !== 401) return res;
    }
    throw new SyncError('Google sign-in expired. Sign in again.', 'auth');
  }

  async function fail(res: Response, what: string): Promise<never> {
    let reason = '';
    try {
      const body = (await res.json()) as { error?: { message?: string; errors?: { reason?: string }[] } };
      reason = body.error?.errors?.[0]?.reason ?? body.error?.message ?? '';
    } catch {
      /* no body */
    }
    if (res.status === 403 && /storageQuota/i.test(reason)) throw new SyncError('Your Google Drive is full.', 'other');
    if (res.status === 403 && /insufficient|scope/i.test(reason)) {
      throw new SyncError('Google did not grant Drive access. Sign in again and allow it.', 'auth');
    }
    if (res.status === 404) throw new SyncError('The vault file disappeared from Drive.', 'notfound');
    throw new SyncError(`${what} failed: HTTP ${res.status}${reason ? ` (${reason})` : ''}`, 'other');
  }

  /** The oldest file wins if two devices ever created one at the same moment, so every device agrees. */
  async function findFile(): Promise<DriveFileMeta | null> {
    const q = new URLSearchParams({
      spaces: 'appDataFolder',
      q: `name = '${VAULT_PATH}' and trashed = false`,
      fields: 'files(id,headRevisionId)',
      orderBy: 'createdTime',
      pageSize: '10',
    });
    const res = await call(`${API}/files?${q.toString()}`);
    if (!res.ok) await fail(res, 'Listing Drive');
    const { files } = (await res.json()) as { files: DriveFileMeta[] };
    return files[0] ?? null;
  }

  const versionOf = (f: DriveFileMeta) => `${f.id}:${f.headRevisionId ?? ''}`;

  return {
    async read(): Promise<RemoteFile | null> {
      const meta = await findFile();
      if (!meta) return null;
      const res = await call(`${API}/files/${meta.id}?alt=media`);
      if (!res.ok) await fail(res, 'Read');
      return { version: versionOf(meta), text: await res.text() };
    },

    async write(text: string, version: string | null): Promise<string> {
      let id: string;
      if (version === null) {
        if (await findFile()) throw new SyncError('Another device created the vault first.', 'conflict');
        const res = await call(`${API}/files?fields=id`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: VAULT_PATH, parents: ['appDataFolder'], mimeType: 'application/octet-stream' }),
        });
        if (!res.ok) await fail(res, 'Create');
        id = ((await res.json()) as { id: string }).id;
      } else {
        id = version.split(':')[0]!;
        const res = await call(`${API}/files/${id}?fields=id,headRevisionId`);
        if (res.status === 404) throw new SyncError('The vault file changed on Drive.', 'conflict');
        if (!res.ok) await fail(res, 'Check');
        if (versionOf((await res.json()) as DriveFileMeta) !== version)
          throw new SyncError('Someone else wrote first.', 'conflict');
      }
      const up = await call(`${UPLOAD}/files/${id}?uploadType=media&fields=id,headRevisionId`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: text,
      });
      if (!up.ok) await fail(up, 'Write');
      return versionOf((await up.json()) as DriveFileMeta);
    },
  };
}

/** The signed-in account's email, to check the website uses the same Drive as the phone. */
export async function driveAccountEmail(token: string, fetchImpl: FetchLike = fetch): Promise<string | null> {
  try {
    const res = await fetchImpl(`${API}/about?fields=user(emailAddress)`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    return ((await res.json()) as { user?: { emailAddress?: string } }).user?.emailAddress ?? null;
  } catch {
    return null;
  }
}
