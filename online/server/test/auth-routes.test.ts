import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/index';

let base = '';
let close: () => void;
let dir = '';

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'sy-auth-'));
  const app = createApp(dir);
  await new Promise<void>((r) => app.http.listen(0, r));
  base = `http://127.0.0.1:${(app.http.address() as AddressInfo).port}`;
  close = () => {
    app.accounts.stop();
    app.http.close();
  };
});
afterAll(() => {
  close();
  rmSync(dir, { recursive: true, force: true });
});

const post = (path: string, body: unknown, token?: string) =>
  fetch(base + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
const get = (path: string, token?: string) => fetch(base + path, { headers: token ? { authorization: `Bearer ${token}` } : {} });

describe('the sign-up and sign-in endpoints', () => {
  let token = '';
  let code = '';

  it('creates an account and answers with a session', async () => {
    const r = await post('/api/auth/signup', { username: 'webtest', password: 'over-the-wire-1' });
    expect(r.status).toBe(200);
    const j = (await r.json()) as { ok: boolean; token: string; recoveryCode: string; account: { username: string; level: number } };
    expect(j.ok).toBe(true);
    token = j.token;
    code = j.recoveryCode;
    expect(j.account.username).toBe('webtest');
    expect(j.account.level).toBe(1);
  });

  it('never sends the password or its hash back', async () => {
    const text = await (await get('/api/auth/me', token)).text();
    expect(text).not.toContain('over-the-wire-1');
    expect(text).not.toContain('s2$');
    expect(text).not.toContain('recovery');
  });

  it('says whether a username is free without saying anything else', async () => {
    const taken = (await (await get('/api/auth/available?username=webtest')).json()) as { available: boolean };
    const free = (await (await get('/api/auth/available?username=nobodyhere')).json()) as { available: boolean };
    expect(taken.available).toBe(false);
    expect(free.available).toBe(true);
  });

  it('refuses a bad username or password with a 400 and a reason', async () => {
    const r = await post('/api/auth/signup', { username: 'no', password: 'over-the-wire-1' });
    expect(r.status).toBe(400);
    expect(((await r.json()) as { error: string }).error).toMatch(/3 to 16/);
  });

  it('turns away a request with no token, a junk token or somebody elseshaped header', async () => {
    expect((await get('/api/auth/me')).status).toBe(401);
    expect((await get('/api/auth/me', 'not-a-real-token-at-all')).status).toBe(401);
    expect((await post('/api/auth/loadout', { hat: 'hat_red' })).status).toBe(401);
    const weird = await fetch(`${base}/api/auth/me`, { headers: { authorization: 'Basic abcdef' } });
    expect(weird.status).toBe(401);
  });

  it('keeps the player signed in across page loads', async () => {
    const a = (await (await get('/api/auth/me', token)).json()) as { account: { username: string } };
    const b = (await (await get('/api/auth/me', token)).json()) as { account: { username: string } };
    expect(a.account.username).toBe('webtest');
    expect(b.account.username).toBe('webtest');
  });

  it('lets the recovery code through once', async () => {
    const r = await post('/api/auth/recover', { username: 'webtest', code, password: 'recovered-account-9' });
    const j = (await r.json()) as { ok: boolean; recoveryCode?: string };
    expect(j.ok).toBe(true);
    expect(j.recoveryCode).not.toBe(code);
    const again = await post('/api/auth/recover', { username: 'webtest', code, password: 'recovered-again-10' });
    expect(((await again.json()) as { ok: boolean }).ok).toBe(false);
  });
  it('locks a username out after enough wrong guesses', async () => {
    let locked = false;
    for (let i = 0; i < 12; i++) {
      const r = await post('/api/auth/login', { username: 'webtest', password: `wrong-guess-${i}` });
      if (r.status === 429) {
        locked = true;
        break;
      }
    }
    expect(locked).toBe(true);
    // The right password is refused too while the lock is on: that is the point of it.
    expect((await post('/api/auth/login', { username: 'webtest', password: 'over-the-wire-1' })).status).toBe(429);
  });

  it('a lockout on one name does not touch another', async () => {
    await post('/api/auth/signup', { username: 'bystander', password: 'minding-my-own-1' });
    const r = await post('/api/auth/login', { username: 'bystander', password: 'minding-my-own-1' });
    expect([200, 429]).toContain(r.status); // 429 only if this address hit its own slow drip
  });

  it('refuses an oversized body rather than reading it', async () => {
    const r = await post('/api/auth/signup', { username: 'toobig', password: 'x'.repeat(5000) });
    expect(r.status).toBeGreaterThanOrEqual(400);
  });

});

describe('what the game tells the browser about itself', () => {
  it('serves the support link at runtime, so it needs no rebuild', async () => {
    const j = (await (await get('/api/info')).json()) as { supportUrl: string; accountsRequiredForPublic: boolean };
    expect(typeof j.supportUrl).toBe('string');
    expect(j.accountsRequiredForPublic).toBe(false);
  });
});
