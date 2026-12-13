import { randomUUID } from 'expo-crypto';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { localDateString } from '../core/dates';
import { buildResortRequest, planResort, type ResortPlan } from '../core/resort';
import * as repo from '../db/repo';
import { recordingsDir } from './files';

/** Shares a JSON file (instructions + every transcript + current items) to paste into any big LLM. */
export async function exportForAi(): Promise<string> {
  const state = await repo.loadVaultState();
  const req = buildResortRequest(state, new Date());
  const file = new File(Paths.cache, `idea-bucket-for-ai-${localDateString(new Date())}.json`);
  if (file.exists) file.delete();
  file.create();
  file.write(JSON.stringify(req, null, 1));
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Send to an AI (ChatGPT, Claude, Gemini…)' });
  }
  const n = (req as { captures: unknown[] }).captures.length;
  return `${n} transcripts exported. Paste the file into the AI, then import its answer.`;
}

/** Copies the same request to the clipboard, for chat apps that do not take files. */
export async function copyForAi(): Promise<void> {
  const state = await repo.loadVaultState();
  await Clipboard.setStringAsync(JSON.stringify(buildResortRequest(state, new Date())));
}

/** Step 1 of import: parse and preview (nothing is changed yet). */
export async function previewResort(text: string): Promise<ResortPlan> {
  const state = await repo.loadVaultState();
  return planResort(text, state, Date.now(), randomUUID);
}

export async function readResortFromFile(): Promise<string | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.[0]) return null;
  return new File(res.assets[0].uri).text();
}

export async function readResortFromClipboard(): Promise<string> {
  return Clipboard.getStringAsync();
}

/** Step 2: apply. Old items go to the trash (restorable), new ones appear at once. */
export async function applyResort(plan: ResortPlan): Promise<string> {
  await repo.applyResortPlan(plan);
  return `${plan.items.length} items imported, ${plan.trashIds.length} old items moved to the trash.`;
}

// ---------- storage ----------

export interface StorageUsage {
  audioBytes: number;
  audioFiles: number;
  dbBytes: number;
  trashItems: number;
}

function dirSize(d: Directory): { bytes: number; files: number } {
  let bytes = 0;
  let files = 0;
  try {
    for (const f of d.list()) {
      if (f instanceof File) {
        bytes += f.size ?? 0;
        files++;
      }
    }
  } catch {
    /* missing dir */
  }
  return { bytes, files };
}

export async function storageUsage(): Promise<StorageUsage> {
  const audio = dirSize(recordingsDir());
  let dbBytes = 0;
  try {
    const sq = new Directory(Paths.document, 'SQLite');
    dbBytes = dirSize(sq).bytes;
  } catch {
    /* ignore */
  }
  return { audioBytes: audio.bytes, audioFiles: audio.files, dbBytes, trashItems: await repo.trashCount() };
}

/** Deletes audio of every capture that already has a transcript (transcripts are kept forever). */
export async function deleteTranscribedAudio(): Promise<number> {
  const caps = await repo.capturesWithAudio();
  let n = 0;
  for (const c of caps) {
    if (!c.transcript || !c.audio_path) continue;
    try {
      const f = new File(c.audio_path);
      if (f.exists) f.delete();
    } catch {
      /* ignore */
    }
    await repo.updateCapture(c.id, { audio_path: null });
    n++;
  }
  return n;
}

export const formatBytes = (b: number) =>
  b < 1024 ? `${b} B` : b < 1024 ** 2 ? `${(b / 1024).toFixed(0)} KB` : b < 1024 ** 3 ? `${(b / 1024 ** 2).toFixed(1)} MB` : `${(b / 1024 ** 3).toFixed(2)} GB`;
