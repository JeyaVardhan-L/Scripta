import { b64Decode, b64Encode, b64UrlEncode, utf8Decode, utf8Encode } from '../src/core/bytes';
import { buildGraph } from '../src/core/graph';
import { driveRemote } from '../src/core/driveStore';
import { githubRemote } from '../src/core/githubStore';
import type { RemoteStore } from '../src/core/remoteStore';
import { syncOnce } from '../src/core/syncEngine';
import type { Item } from '../src/core/types';
import {
  buildVault,
  decodePairing,
  decryptVault,
  emptyState,
  encodePairing,
  encryptVault,
  fingerprint,
  mergeStates,
  pairingUrl,
  syncConfigSchema,
  syncLabel,
  type GithubSyncConfig,
  type VaultState,
} from '../src/core/vault';
import { applyResortToState, buildResortRequest, planResort } from '../src/core/resort';

const item = (id: string, p: Partial<Item> = {}): Item => ({
  id,
  type: 'task',
  text: `text ${id}`,
  person: null,
  due_date: null,
  status: 'open',
  count: 1,
  created_at: 1,
  updated_at: 1,
  last_seen_at: 1,
  deleted_at: null,
  ...p,
});

const key = new Uint8Array(32).map((_, i) => i * 7);
const nonce = new Uint8Array(24).map((_, i) => 255 - i);

describe('bytes', () => {
  it('round-trips unicode and base64', () => {
    const s = 'héllo ✓ 🪣 नमस्ते';
    expect(utf8Decode(utf8Encode(s))).toBe(s);
    expect(utf8Encode(s)).toEqual(new Uint8Array(Buffer.from(s, 'utf8')));
    for (let n = 0; n < 40; n++) {
      const b = new Uint8Array(n).map((_, i) => (i * 37 + n) & 255);
      expect(b64Encode(b)).toBe(Buffer.from(b).toString('base64'));
      expect(b64Decode(b64Encode(b))).toEqual(b);
      expect(b64Decode(b64UrlEncode(b))).toEqual(b);
    }
  });
});

describe('mergeStates', () => {
  it('newest edit wins per item, both sides keep new rows', () => {
    const local: VaultState = { ...emptyState(), items: [item('a', { text: 'local', updated_at: 5 }), item('b')] };
    const remote: VaultState = { ...emptyState(), items: [item('a', { text: 'remote', updated_at: 9 }), item('c')] };
    const m = mergeStates(local, remote, 'local');
    expect(m.items.map((i) => i.id)).toEqual(['a', 'b', 'c']);
    expect(m.items.find((i) => i.id === 'a')!.text).toBe('remote');
  });

  it('tombstones beat everything and drop sources and links', () => {
    const local: VaultState = {
      ...emptyState(),
      items: [item('a', { updated_at: 99 }), item('b')],
      sources: [{ item_id: 'a', capture_id: 'c1', excerpt: 'x', created_at: 1 }],
      links: [{ item_id_a: 'a', item_id_b: 'b' }],
    };
    const remote: VaultState = { ...emptyState(), purged: [{ id: 'a', purged_at: 10 }] };
    const m = mergeStates(local, remote, 'local');
    expect(m.items.map((i) => i.id)).toEqual(['b']);
    expect(m.sources).toEqual([]);
    expect(m.links).toEqual([]);
    expect(m.purged).toEqual([{ id: 'a', purged_at: 10 }]);
  });

  it('is idempotent and fingerprint ignores order', () => {
    const a: VaultState = { ...emptyState(), items: [item('x'), item('y')] };
    const b: VaultState = { ...emptyState(), items: [item('y'), item('x')] };
    expect(fingerprint(a)).toBe(fingerprint(b));
    const m = mergeStates(a, b, 'local');
    expect(fingerprint(mergeStates(m, m, 'local'))).toBe(fingerprint(m));
  });
});

describe('encryption and pairing', () => {
  it('round-trips and rejects a wrong key', () => {
    const v = buildVault({ ...emptyState(), items: [item('a', { text: 'secret ✓' })] }, 123, 'test');
    const enc = encryptVault(v, key, nonce);
    expect(enc).not.toContain('secret');
    expect(decryptVault(enc, key).items[0]!.text).toBe('secret ✓');
    expect(() => decryptVault(enc, new Uint8Array(32))).toThrow(/different sync key/);
  });

  it('pairing code survives a URL', () => {
    const cfg: GithubSyncConfig = {
      provider: 'github',
      owner: 'me',
      repo: 'idea_bucket_data',
      token: 'github_pat_abcdefghijkl',
      key: b64UrlEncode(key),
    };
    const url = pairingUrl('https://x.github.io/idea_bucket/', cfg);
    expect(url.startsWith('https://x.github.io/idea_bucket/#pair=')).toBe(true);
    expect(decodePairing(url.split('#pair=')[1]!)).toEqual(cfg);
    expect(encodePairing(cfg)).not.toMatch(/[+/=]/);
  });

  it('Drive pairing carries only the key and the account', () => {
    const cfg = { provider: 'drive' as const, account: 'me@example.com', key: b64UrlEncode(key) };
    const code = encodePairing(cfg);
    expect(decodePairing(code)).toEqual(cfg);
    expect(utf8Decode(b64Decode(code))).not.toContain('token');
    expect(syncLabel(cfg)).toBe('Google Drive (me@example.com)');
  });

  it('configs saved before Drive existed still load as GitHub', () => {
    const old = { owner: 'me', repo: 'data', token: 'github_pat_abcdefghijkl', key: b64UrlEncode(key) };
    expect(syncConfigSchema.parse(old)).toEqual({ ...old, provider: 'github' });
  });
});

describe('syncOnce against a fake GitHub', () => {
  function fakeGithub() {
    let file: { sha: string; content: string } | null = null;
    let n = 0;
    const fetchImpl = async (url: string, init: RequestInit) => {
      const json = (status: number, body: unknown) =>
        ({ ok: status < 300, status, json: async () => body }) as Response;
      if (url.includes('/contents/') && (!init.method || init.method === 'GET')) {
        return file ? json(200, { sha: file.sha, encoding: 'base64', content: file.content }) : json(404, {});
      }
      if (url.includes('/contents/') && init.method === 'PUT') {
        const body = JSON.parse(String(init.body)) as { content: string; sha?: string };
        if ((file?.sha ?? undefined) !== body.sha) return json(409, {});
        file = { sha: `s${++n}`, content: body.content };
        return json(201, { content: { sha: file.sha } });
      }
      return json(200, {}); // repo exists
    };
    return {
      fetchImpl,
      get file() {
        return file;
      },
    };
  }

  it('phone pushes, web pulls, web edit flows back', async () => {
    const gh = fakeGithub();
    const cfg: GithubSyncConfig = {
      provider: 'github',
      owner: 'me',
      repo: 'data',
      token: 'github_pat_abcdefghijkl',
      key: b64UrlEncode(key),
    };
    await twoDevices(githubRemote(cfg, 'test', gh.fetchImpl));
  });
});

async function twoDevices(store: RemoteStore) {
  let phone: VaultState = { ...emptyState(), items: [item('a')] };
  let web: VaultState = emptyState();
  const deps = (side: 'phone' | 'web') => ({
    key,
    store,
    device: side,
    side,
    loadLocal: async () => (side === 'phone' ? phone : web),
    saveLocal: async (m: VaultState) => {
      if (side === 'phone') phone = m;
      else web = m;
    },
    randomBytes: (k: number) => new Uint8Array(k).map(() => Math.floor(Math.random() * 256)),
  });
  expect((await syncOnce(deps('phone'))).pushed).toBe(true);
  const r = await syncOnce(deps('web'));
  expect(r.pulled).toBe(true);
  expect(r.pushed).toBe(false);
  expect(web.items.map((i) => i.id)).toEqual(['a']);
  web = { ...web, items: [item('a', { status: 'done', updated_at: 50 })] };
  expect((await syncOnce(deps('web'))).pushed).toBe(true);
  await syncOnce(deps('phone'));
  expect(phone.items[0]!.status).toBe('done');
  // nothing changed → no write
  expect((await syncOnce(deps('phone'))).pushed).toBe(false);
}

describe('syncOnce against a fake Google Drive', () => {
  function fakeDrive() {
    const files = new Map<string, { rev: number; body: string; name: string }>();
    let n = 0;
    let expired = true; // first token is stale, to exercise the 401 retry
    const tokens: boolean[] = [];
    const fetchImpl = async (url: string, init: RequestInit = {}) => {
      const auth = (init.headers as Record<string, string>).Authorization;
      const json = (status: number, body: unknown) =>
        ({ ok: status < 300, status, json: async () => body, text: async () => String(body) }) as Response;
      if (auth === 'Bearer old' && expired) return json(401, {});
      const u = new URL(url);
      const method = init.method ?? 'GET';
      const meta = (id: string) => ({ id, headRevisionId: `r${files.get(id)!.rev}` });
      if (u.pathname === '/drive/v3/files' && method === 'GET') {
        expect(u.searchParams.get('spaces')).toBe('appDataFolder');
        return json(200, { files: [...files.keys()].map(meta) });
      }
      if (u.pathname === '/drive/v3/files' && method === 'POST') {
        const body = JSON.parse(String(init.body)) as { name: string; parents: string[] };
        expect(body.parents).toEqual(['appDataFolder']);
        const id = `f${++n}`;
        files.set(id, { rev: 0, body: '', name: body.name });
        return json(200, { id });
      }
      const id = u.pathname.split('/').pop()!;
      const f = files.get(id);
      if (!f) return json(404, {});
      if (method === 'GET' && u.searchParams.get('alt') === 'media') return json(200, f.body);
      if (method === 'GET') return json(200, meta(id));
      if (method === 'PATCH' && u.pathname.startsWith('/upload/')) {
        f.body = String(init.body);
        f.rev++;
        return json(200, meta(id));
      }
      return json(400, {});
    };
    const auth = {
      getToken: async (fresh: boolean) => {
        tokens.push(fresh);
        if (fresh) expired = false;
        return expired ? 'old' : 'new';
      },
    };
    return { fetchImpl, auth, files, tokens };
  }

  it('phone pushes, web pulls, web edit flows back', async () => {
    const d = fakeDrive();
    await twoDevices(driveRemote(d.auth, d.fetchImpl));
    expect(d.files.size).toBe(1);
    expect(d.tokens.slice(0, 2)).toEqual([false, true]);
  });

  it('a stale version is a conflict, and sync retries past it', async () => {
    const d = fakeDrive();
    const store = driveRemote(d.auth, d.fetchImpl);
    const first = await store.write('one', null);
    await store.write('two', first);
    await expect(store.write('three', first)).rejects.toMatchObject({ kind: 'conflict' });
    await expect(store.write('again', null)).rejects.toMatchObject({ kind: 'conflict' });
    expect((await store.read())!.text).toBe('two');
  });
});

describe('AI re-sort', () => {
  const state: VaultState = {
    ...emptyState(),
    captures: [
      {
        id: 'aaaaaaaa-1111',
        transcript: 'fix linkedin and make x look good and post templates',
        status: 'processed',
        error: null,
        created_at: 1000,
        duration_ms: 1,
      },
      {
        id: 'bbbbbbbb-2222',
        transcript: 'prepare for gate',
        status: 'processed',
        error: null,
        created_at: 2000,
        duration_ms: 1,
      },
    ],
    items: [
      item('i-one-1234', { text: 'Fix LinkedIn', status: 'done' }),
      item('i-two-5678', { text: 'Polish X' }),
      item('i-three-999', { text: 'Gate' }),
    ],
    sources: [
      { item_id: 'i-one-1234', capture_id: 'aaaaaaaa-1111', excerpt: 'fix linkedin', created_at: 1 },
      { item_id: 'i-two-5678', capture_id: 'aaaaaaaa-1111', excerpt: 'make x look good', created_at: 1 },
      { item_id: 'i-three-999', capture_id: 'bbbbbbbb-2222', excerpt: 'prepare for gate', created_at: 1 },
    ],
  };

  it('exports short ids and instructions', () => {
    const req = buildResortRequest(state, new Date(5000)) as {
      captures: { id: string }[];
      current_items: { id: string; from: string[] }[];
      instructions: string;
    };
    expect(req.captures.map((c) => c.id)).toEqual(['c:aaaaaaaa', 'c:bbbbbbbb']);
    expect(req.current_items[0]!.from).toEqual(['c:aaaaaaaa']);
    expect(req.instructions).toMatch(/One coherent intention/);
  });

  it('imports a chat answer, trashes only covered items', () => {
    const answer =
      'Here you go:\n```json\n' +
      JSON.stringify({
        format: 'idea-bucket-resort-result',
        items: [
          {
            type: 'Task',
            text: 'Build personal brand: fix LinkedIn; polish X',
            person: null,
            due_date: null,
            status: 'open',
            from: [{ capture: 'c:aaaaaaaa', excerpt: 'fix linkedin' }],
            replaces: ['i:i-one-12'],
            related: [1],
          },
          { type: 'idea', text: 'Posting templates', from: ['c:aaaaaaaa'], related: [0] },
        ],
      }) +
      '\n```';
    let n = 0;
    const plan = planResort(answer, state, 9000, () => `new${++n}`);
    expect(plan.items.map((i) => i.id)).toEqual(['new1', 'new2']);
    expect(plan.items[0]!.created_at).toBe(1000);
    expect(plan.trashIds.sort()).toEqual(['i-one-1234', 'i-two-5678']);
    expect(plan.links).toEqual([{ item_id_a: 'new1', item_id_b: 'new2' }]);
    expect(plan.warnings.join(' ')).toMatch(/1 existing item/);
    const after = applyResortToState(state, plan, 9000);
    expect(
      after.items
        .filter((i) => !i.deleted_at)
        .map((i) => i.id)
        .sort(),
    ).toEqual(['i-three-999', 'new1', 'new2']);
  });

  it('rejects garbage', () => {
    expect(() => planResort('hello', state, 1, () => 'x')).toThrow(/not valid JSON/);
  });
});

describe('graph', () => {
  it('links items said together, related, by person and by similar words', () => {
    const s: VaultState = {
      ...emptyState(),
      items: [
        item('a', { text: 'Fix LinkedIn profile headline', person: 'Priya' }),
        item('b', { text: 'Polish LinkedIn profile banner' }),
        item('c', { text: 'Prepare for GATE exam', person: 'priya' }),
        item('d', { text: 'gone', deleted_at: 5 }),
      ],
      sources: [
        { item_id: 'a', capture_id: 'k', excerpt: '', created_at: 0 },
        { item_id: 'c', capture_id: 'k', excerpt: '', created_at: 0 },
      ],
      links: [{ item_id_a: 'b', item_id_b: 'c' }],
    };
    const g = buildGraph(s);
    expect(g.nodes.map((n) => n.id).sort()).toEqual(['a', 'b', 'c', 'capture:k', 'person:priya']);
    const kinds = Object.fromEntries(g.edges.map((e) => [`${e.source}-${e.target}`, e.kind]));
    expect(kinds['a-capture:k']).toBe('together');
    expect(kinds['c-capture:k']).toBe('together');
    expect(kinds['b-c']).toBe('related');
    expect(kinds['a-b']).toBe('similar');
    expect(g.nodes.find((n) => n.id === 'person:priya')!.weight).toBe(2);
  });
});
