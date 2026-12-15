/** One encrypted vault file somewhere online. GitHub and Google Drive both implement this. */

export class SyncError extends Error {
  constructor(
    message: string,
    public kind: 'auth' | 'notfound' | 'conflict' | 'network' | 'other',
  ) {
    super(message);
  }
}

export interface RemoteFile {
  /** opaque version id; a write with a stale version fails with a 'conflict' SyncError */
  version: string;
  text: string;
}

export interface RemoteStore {
  /** null when the vault does not exist yet (first sync) */
  read(): Promise<RemoteFile | null>;
  /** `version` is what read() returned (null when creating). Returns the new version. */
  write(text: string, version: string | null): Promise<string>;
}
