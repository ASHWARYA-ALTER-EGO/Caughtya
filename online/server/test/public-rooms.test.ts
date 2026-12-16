import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as connect, type Socket } from 'socket.io-client';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/index';

let url = '';
let close: () => void;
let dir = '';
let token = '';

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'sy-pub-'));
  const app = createApp(dir);
  await new Promise<void>((r) => app.http.listen(0, r));
  url = `http://127.0.0.1:${(app.http.address() as AddressInfo).port}`;
  close = () => {
    app.accounts.stop();
    app.http.close();
  };
  const r = (await (
    await fetch(`${url}/api/auth/signup`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'publicplayer', password: 'joining-strangers-1' }) })
  ).json()) as { token: string };
  token = r.token;
});
afterAll(() => {
  close();
  rmSync(dir, { recursive: true, force: true });
});

const sock = () => connect(url, { transports: ['websocket'], forceNew: true, reconnection: false });
const ready = (s: Socket) => new Promise<void>((r) => (s.connected ? r() : s.once('connect', () => r())));
const call = <T>(s: Socket, ev: string, p: unknown) =>
  new Promise<T>((r) => {
    const t = setTimeout(() => r({ ok: false, error: 'timeout' } as T), 4000);
    s.emit(ev, p, (x: T) => {
      clearTimeout(t);
      r(x);
    });
  });

type Reply = { ok: boolean; error?: string; code?: string };

describe('public rooms need a player card', () => {
  it('refuses quick play with no account, and says why', async () => {
    const s = sock();
    await ready(s);
    const r = await call<Reply>(s, 'quick:play', { name: 'Sneaky' });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/player card/i);
    s.close();
  });

  it('refuses a forged or expired account token', async () => {
    const s = sock();
    await ready(s);
    for (const bad of ['', 'x'.repeat(40), `${token}tampered`]) {
      const r = await call<Reply>(s, 'quick:play', { name: 'Sneaky', accountToken: bad });
      expect(r.ok).toBe(false);
    }
    s.close();
  });

  it('lets a signed-in player start and join a public room', async () => {
    const a = sock();
    await ready(a);
    const made = await call<Reply>(a, 'quick:play', { name: 'Publicplayer', accountToken: token });
    expect(made.ok).toBe(true);
    expect(made.code).toBeTruthy();
    a.close();
  });

  it('refuses making a public room by hand without an account', async () => {
    const s = sock();
    await ready(s);
    const r = await call<Reply>(s, 'online:create', { roomName: 'Open to all', name: 'Sneaky', isPublic: true });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/player card/i);
    s.close();
  });

  it('still lets a guest make and join a private room', async () => {
    const host = sock();
    await ready(host);
    const made = await call<Reply>(host, 'online:create', { roomName: 'Friends only', name: 'GuestHost', isPublic: false });
    expect(made.ok).toBe(true);
    const friend = sock();
    await ready(friend);
    const joined = await call<Reply>(friend, 'player:join', { code: made.code, name: 'GuestFriend' });
    expect(joined.ok).toBe(true);
    host.close();
    friend.close();
  });

  it('refuses joining a public room by code without an account', async () => {
    const owner = sock();
    await ready(owner);
    const made = await call<Reply>(owner, 'quick:play', { name: 'Publicplayer', accountToken: token });
    expect(made.ok).toBe(true);
    const sneak = sock();
    await ready(sneak);
    const joined = await call<Reply>(sneak, 'player:join', { code: made.code, name: 'Sneaky' });
    expect(joined.ok).toBe(false);
    expect(joined.error).toMatch(/player card/i);
    owner.close();
    sneak.close();
  });

  it('refuses a room code that is not a public room', async () => {
    const s = sock();
    await ready(s);
    const r = await call<Reply>(s, 'quick:play', { name: 'Publicplayer', accountToken: token, code: 'ZZZZZZ' });
    expect(r.ok).toBe(false);
    s.close();
  });

  it('lists open public rooms over HTTP', async () => {
    const j = (await (await fetch(`${url}/api/public-rooms`)).json()) as { ok: boolean; rooms: Array<{ code: string; players: number; max: number }> };
    expect(j.ok).toBe(true);
    expect(Array.isArray(j.rooms)).toBe(true);
    for (const r of j.rooms) {
      expect(r.players).toBeGreaterThan(0);
      expect(r.players).toBeLessThanOrEqual(r.max);
    }
  });
});
