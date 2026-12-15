// Why the client drops a saved sign-in token and retries on the cookie after a
// 401, and forgets the token before signing out. Fresh SQLite DB, real server.
import test from 'node:test'; import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os'; import { join } from 'node:path';

test('sign-in: an ended token takes the place of a session cookie that is still good', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'doku-token-'));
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
  /** A fresh sign-in with its own session: another device opening the account. */
  const signIn = async () => {
    await fetch(`${base}/api/auth/sign-in/magic-link`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...origin }, body: JSON.stringify({ email: 'sue@example.com', callbackURL: '/profile/' }) });
    const links = logs.join('\n').match(/http\S+magic-link\/verify\S+/g)!;
    const v = await fetch(links.at(-1)!.replace('http://127.0.0.1:5173', base), { redirect: 'manual', headers: origin });
    return { token: v.headers.get('set-auth-token')!, cookie: v.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') };
  };
  const signOut = (headers: Record<string, string>) => fetch(`${base}/api/auth/sign-out`, { method: 'POST', headers: { ...origin, ...headers } });
  const me = (headers: Record<string, string>) => fetch(`${base}/api/me`, { headers: { ...origin, ...headers } });
  try {
    const old = await signIn(), laptop = await signIn();
    assert.equal((await me({ Cookie: laptop.cookie })).status, 200);
    assert.equal((await signOut({ Authorization: `Bearer ${old.token}` })).status, 200, 'the other device signs out');
    // The laptop's cookie alone is still good. Beside it, the ended token
    // takes its place and the account comes back as signed out.
    assert.equal((await me({ Cookie: laptop.cookie })).status, 200);
    assert.equal((await me({ Cookie: laptop.cookie, Authorization: `Bearer ${old.token}` })).status, 401);
    // Signing out with that token still sent clears the browser's cookie, but
    // the cookie's own session lives on in the database.
    assert.equal((await signOut({ Cookie: laptop.cookie, Authorization: `Bearer ${old.token}` })).status, 200);
    assert.equal((await me({ Cookie: laptop.cookie })).status, 200, 'that session was never revoked');
    // Without the token, the cookie's session is the one that ends.
    assert.equal((await signOut({ Cookie: laptop.cookie })).status, 200);
    assert.equal((await me({ Cookie: laptop.cookie })).status, 401);
  } finally {
    console.log = log;
    await new Promise<void>((r) => server.close(() => r()));
    await rm(dir, { recursive: true, force: true });
  }
});
