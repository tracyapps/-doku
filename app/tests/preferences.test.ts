// End-to-end: the settings that follow an account. Fresh SQLite DB → migrate
// → magic-link sign-in → save → the most recent change wins → export → delete.
import test from 'node:test'; import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

test('preferences: saved to the account, with the most recent change winning', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'doku-prefs-'));
  process.env.AUTH_SQLITE_FILE = join(dir, 'auth.sqlite');
  process.env.BETTER_AUTH_URL = 'http://127.0.0.1:5173';
  delete process.env.DATABASE_URL; delete process.env.RESEND_API_KEY;
  const { getMigrations } = await import('better-auth/db/migration');
  const { authOptions } = await import('../server/auth.ts');
  await (await getMigrations(authOptions)).runMigrations();
  const { makeApp } = await import('../server/app.ts');
  const { createStore } = await import('../server/store.ts');
  const server = makeApp(createStore(join(dir, 'db.json'))).listen(0);
  await new Promise<void>((r) => server.on('listening', r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const origin = { Origin: 'http://127.0.0.1:5173' };
  const logs: string[] = []; const log = console.log; console.log = (...a) => { logs.push(a.join(' ')); };
  const call = async (path: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}) => {
    const r = await fetch(`${base}/api${path}`, { method: init.method, headers: { 'Content-Type': 'application/json', ...origin, ...init.headers }, body: init.body });
    return { status: r.status, body: await r.json().catch(() => ({})) as any };
  };
  const put = (headers: Record<string, string>, settings: unknown, changedAt?: string) =>
    call('/me/preferences', { method: 'PUT', headers, body: JSON.stringify({ settings, ...(changedAt ? { changedAt } : {}) }) });
  const stored = () => {
    const db = new DatabaseSync(process.env.AUTH_SQLITE_FILE!, { readOnly: true });
    try { return db.prepare('select data, changedAt, updatedAt from preference').all(); } finally { db.close(); }
  };
  try {
    const t1 = '2026-12-14T10:00:00.000Z';
    assert.equal((await put({}, { theme: 'paper' }, t1)).status, 401, 'a guest has no account to save to');
    await call('/auth/sign-in/magic-link', { method: 'POST', body: JSON.stringify({ email: 'sue@example.com', callbackURL: '/profile/' }) });
    const link = logs.join('\n').match(/http\S+magic-link\/verify\S+/)![0];
    const v = await fetch(link.replace('http://127.0.0.1:5173', base), { redirect: 'manual', headers: origin });
    const auth = { Authorization: `Bearer ${v.headers.get('set-auth-token')}` };
    const cookie = { Cookie: v.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') };
    assert.equal((await call('/me', { headers: auth })).body.preferences, null, 'nothing is saved before a device saves');

    // Refused: a value a setting cannot hold, a missing time, no settings at all.
    assert.equal((await put(auth, { theme: 'nope' }, t1)).status, 400);
    assert.equal((await put(auth, { matches: 'yes' }, t1)).status, 400);
    assert.equal((await put(auth, { input: 'foot' }, t1)).status, 400);
    assert.equal((await put(auth, { theme: 'paper' })).status, 400);
    assert.equal((await put(auth, 'paper', t1)).status, 400);
    assert.equal((await call('/me', { headers: auth })).body.preferences, null, 'a refused save stores nothing');

    // The first save. A number size suits one screen, so it is not kept.
    const first = await put(auth, { theme: 'paper', input: 'value', size: 1.2 }, t1);
    assert.equal(first.status, 200);
    assert.deepEqual(first.body, { settings: { theme: 'paper', input: 'value' }, changedAt: t1 });
    assert.deepEqual((await call('/me', { headers: auth })).body.preferences, first.body);
    assert.deepEqual((await call('/me', { headers: cookie })).body.preferences, first.body, 'the cookie session reads the same account');

    // An older change loses, even when it arrives later.
    const older = await put(auth, { theme: 'night' }, '2026-12-14T09:00:00.000Z');
    assert.equal(older.body.settings.theme, 'paper'); assert.equal(older.body.changedAt, t1);

    // A newer change wins and leaves every other setting alone.
    const t2 = '2026-12-14T10:05:00.000Z';
    const newer = await put(auth, { conflicts: true }, t2);
    assert.deepEqual(newer.body, { settings: { theme: 'paper', input: 'value', conflicts: true }, changedAt: t2 });

    // The same instant from two devices has to end the same way for both, so
    // the server keeps one by a fixed rule (the text that sorts later) and
    // shows every device the winner.
    const before = stored();
    assert.deepEqual((await put(auth, { conflicts: true }, t2)).body, newer.body, 'a repeat of what is stored changes nothing');
    assert.deepEqual(stored(), before);
    assert.deepEqual((await put(auth, { font: 'mono' }, t2)).body, newer.body, 'this one sorts earlier, so it loses');
    assert.deepEqual((await call('/me', { headers: auth })).body.preferences, newer.body);
    const tie = await put(auth, { theme: 'plum' }, t2);
    assert.deepEqual(tie.body, { settings: { theme: 'plum', input: 'value', conflicts: true }, changedAt: t2 }, 'this one sorts later, so it is kept');

    // A setting this server does not know yet is kept for a newer client to read.
    const t3 = '2026-12-14T10:10:00.000Z';
    assert.equal((await put(auth, { futureSetting: 'on' }, t3)).body.settings.futureSetting, 'on');
    assert.equal((await put(auth, { celebrations: false }, t3)).body.settings.futureSetting, 'on', 'and a later change does not erase it');

    // A device clock running far ahead is brought back to just past now.
    const far = await put(auth, { weight: 700 }, '2027-06-01T00:00:00.000Z');
    const ahead = Date.parse(far.body.changedAt as string) - Date.now();
    assert.ok(ahead > 60_000 && ahead <= 2 * 60 * 1000 + 5_000, `trimmed to about two minutes ahead, was ${ahead} ms`);

    // Export includes the settings; deleting the account deletes them.
    assert.deepEqual((await call('/me/export', { headers: auth })).body.preferences, far.body);
    assert.equal((await call('/me', { method: 'DELETE', headers: auth })).status, 200);
    assert.deepEqual(stored(), []);
  } finally {
    console.log = log;
    await new Promise<void>((r) => server.close(() => r()));
    await rm(dir, { recursive: true, force: true });
  }
});
