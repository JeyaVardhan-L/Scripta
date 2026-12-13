import { extractWithFallback, LlmError, shouldFallBack } from '../src/core/llmClient';
import { whisperLanguage } from '../src/core/settings';

const main = { baseUrl: 'https://main.example/v1', apiKey: 'a', model: 'm1' };
const backup = { baseUrl: 'https://backup.example/v1', apiKey: 'b', model: 'm2' };
const valid = JSON.stringify({ items: [{ type: 'task', text: 'Do it', person: null, due_date: null, match: { kind: 'new', id: null } }] });

function resp(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}
const ok = () => resp(200, { choices: [{ message: { content: valid } }] });

describe('backup AI provider', () => {
  it('falls back on rate limits and outages, not on a bad key', () => {
    expect(shouldFallBack(new LlmError('x', 'transient', null, 429))).toBe(true);
    expect(shouldFallBack(new LlmError('x', 'config', null, 404))).toBe(true);
    expect(shouldFallBack(new LlmError('x', 'config', null, 401))).toBe(false);
    expect(shouldFallBack(new Error('x'))).toBe(false);
  });

  it('uses the backup when the main provider is down', async () => {
    const f = jest.fn(async (url: string) => (url.startsWith('https://main') ? resp(503, 'down') : ok()));
    const out = await extractWithFallback(main, backup, 'hi', f);
    expect(out.usedFallback).toBe(true);
    expect(out.result.items).toHaveLength(1);
  });

  it('does not call the backup when the main provider works', async () => {
    const f = jest.fn(async () => ok());
    const out = await extractWithFallback(main, backup, 'hi', f);
    expect(out.usedFallback).toBe(false);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('keeps the main error when no backup is set', async () => {
    const f = jest.fn(async () => resp(429, 'slow down'));
    await expect(extractWithFallback(main, null, 'hi', f)).rejects.toMatchObject({ kind: 'transient' });
  });
});

describe('speech language', () => {
  it('pins English models to English and lets the multilingual model detect', () => {
    expect(whisperLanguage('base.en')).toBe('en');
    expect(whisperLanguage('base')).toBe('auto');
  });
});
