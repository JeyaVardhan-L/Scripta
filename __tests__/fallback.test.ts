import { extractWithChain, extractWithFallback, LlmError, shouldFallBack } from '../src/core/llmClient';
import { DEFAULT_OTHER_MODELS, otherModelsFor, parseModelList, whisperLanguage } from '../src/core/settings';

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

describe('model chain', () => {
  const m = (model: string) => ({ baseUrl: 'https://x.example/v1', apiKey: 'k', model });
  const byModel = (map: Record<string, () => Response>) =>
    jest.fn((_url: string, init: RequestInit) => Promise.resolve(map[JSON.parse(String(init.body)).model]!()));

  it('skips a degraded model and a model with no content, then succeeds on the third', async () => {
    const f = byModel({
      a: () => resp(400, { detail: 'DEGRADED function cannot be invoked' }),
      b: () => resp(200, { choices: [{ message: { content: null } }] }),
      c: ok,
    });
    const out = await extractWithChain([m('a'), m('b'), m('c')], 'hi', f);
    expect(out.usedIndex).toBe(2);
    expect(f).toHaveBeenCalledTimes(3);
  });

  it('stops at once when the main key is rejected', async () => {
    const f = byModel({ a: () => resp(401, {}), b: ok });
    await expect(extractWithChain([m('a'), m('b')], 'hi', f)).rejects.toMatchObject({ status: 401 });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('reports a transient error when every model is down', async () => {
    const f = byModel({ a: () => resp(503, {}), b: () => resp(503, {}) });
    await expect(extractWithChain([m('a'), m('b')], 'hi', f)).rejects.toMatchObject({ kind: 'transient' });
  });

  it('uses the NVIDIA list by default and nothing on other providers', () => {
    expect(otherModelsFor('https://integrate.api.nvidia.com/v1', null)).toEqual(DEFAULT_OTHER_MODELS);
    expect(otherModelsFor('https://api.groq.com/openai/v1', null)).toEqual([]);
    expect(otherModelsFor('https://integrate.api.nvidia.com/v1', '')).toEqual([]);
    expect(parseModelList('a, b\nc')).toEqual(['a', 'b', 'c']);
  });
});
