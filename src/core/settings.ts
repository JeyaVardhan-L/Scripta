import { z } from 'zod';

export const DEFAULT_BASE_URL = 'https://integrate.api.nvidia.com/v1';
export const DEFAULT_MODEL = 'nvidia/nemotron-3-ultra-550b-a55b';

/** Other chat models on the same provider and key, tried in order when the main model is down. */
export const DEFAULT_OTHER_MODELS = [
  'nvidia/nemotron-3.5-lightning-30b-a3b',
  'qwen/qwen4-35b-a3b',
  'z-ai/glm-5.3-flash',
  'minimaxai/minimax-m3.1-flash',
  'moonshotai/kimi-k3.1-pro',
  'google/gemma-3-12b-it',
];

export function parseModelList(s: string): string[] {
  return s.split(/[\s,]+/).map((m) => m.trim()).filter(Boolean);
}

/** null = never edited: the NVIDIA list on NVIDIA, nothing elsewhere. */
export function otherModelsFor(baseUrl: string, stored: string | null): string[] {
  if (stored !== null) return parseModelList(stored);
  return /nvidia\.com/i.test(baseUrl) ? DEFAULT_OTHER_MODELS : [];
}

export const WHISPER_MODELS = {
  'base.en': { file: 'ggml-base.en.bin', sizeMb: 142, label: 'base.en (better, ~142 MB)' },
  'tiny.en': { file: 'ggml-tiny.en.bin', sizeMb: 75, label: 'tiny.en (faster, ~75 MB)' },
  base: { file: 'ggml-base.bin', sizeMb: 142, label: 'base (any language, ~142 MB)' },
} as const;
export type WhisperModelId = keyof typeof WHISPER_MODELS;

export const settingsSchema = z.object({
  baseUrl: z.string().trim().min(1).catch(DEFAULT_BASE_URL),
  model: z.string().trim().min(1).catch(DEFAULT_MODEL),
  whisperModel: z.enum(['base.en', 'tiny.en', 'base']).catch('base.en'),
  /** Backup AI provider, used when the main one is down or rate-limited. Empty base URL = off. */
  fallbackBaseUrl: z.string().trim().catch(''),
  fallbackModel: z.string().trim().catch(''),
  otherModels: z.string().nullable().catch(null),
  audioRetentionDays: z.coerce.number().int().min(0).max(3650).catch(7),
  digestEnabled: z.boolean().catch(true),
  digestHour: z.coerce.number().int().min(0).max(23).catch(21),
  digestMinute: z.coerce.number().int().min(0).max(59).catch(0),
  silenceSeconds: z.coerce.number().min(1).max(30).catch(4),
  /** paper (light, default), night (dark) or follow the phone */
  appearance: z.enum(['paper', 'night', 'system']).catch('paper'),
  /** set once the first-run setup guide is finished or skipped */
  onboarded: z.boolean().catch(false),
});

export type Settings = z.infer<typeof settingsSchema>;
export const DEFAULT_SETTINGS: Settings = settingsSchema.parse({});

/** Key/value persistence: SQLite in the app, an in-memory map in tests. */
export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

const SETTINGS_KEY = 'settings.v1';

export async function loadSettings(store: KeyValueStore): Promise<Settings> {
  const raw = await store.get(SETTINGS_KEY);
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    return settingsSchema.parse(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(store: KeyValueStore, patch: Partial<Settings>): Promise<Settings> {
  const current = await loadSettings(store);
  const next = settingsSchema.parse({ ...current, ...patch });
  await store.set(SETTINGS_KEY, JSON.stringify(next));
  return next;
}

/** English-only models are faster and more accurate for English; `base` detects the language. */
export function whisperLanguage(id: WhisperModelId): string {
  return id.endsWith('.en') ? 'en' : 'auto';
}

export function whisperModelUrl(id: WhisperModelId): string {
  return `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/${WHISPER_MODELS[id].file}`;
}
