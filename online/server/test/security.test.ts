import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as connect, type Socket } from 'socket.io-client';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { ROOM_CODE_LENGTH, type ClientView } from '@sy/shared';
import { createApp } from '../src/index';
import { cleanChat, isRude } from '../src/security';

let url = '';
let close: () => void;
let dir = '';
let rooms: ReturnType<typeof createApp>['rooms'];

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'sy-sec-'));
  const app = createApp(dir);
  rooms = app.rooms;
  await new Promise<void>((r) => app.http.listen(0, r));
  url = `http://localhost:${(app.http.address() as AddressInfo).port}`;
  close = () => app.http.close();
});
afterAll(() => {
  close();
  rmSync(dir, { recursive: true, force: true });
});

const client = (): Socket => connect(url, { transports: ['websocket'], forceNew: true });
const call = <T = { ok: boolean; error?: string }>(s: Socket, ev: string, payload: unknown): Promise<T> => new Promise((r) => s.emit(ev, payload, r));
const nextView = (s: Socket, pred: (v: ClientView) => boolean = () => true): Promise<ClientView> =>
  new Promise((resolve) => {
    const h = (v: ClientView) => {
      if (pred(v)) {
        s.off('view', h);
        resolve(v);
      }
    };
    s.on('view', h);
  });

type Made = { ok: true; code: string; playerId: string; token: string };

describe('moderation helpers', () => {
  it('catches rude words, leet-speak and links', () => {
    expect(isRude('sh1t')).toBe(true);
    expect(isRude('Good game everyone')).toBe(false);
    expect(cleanChat('check https://evil.example').ok).toBe(false);
    expect(cleanChat('well played, you f u c k er').ok).toBe(false);
    const c = cleanChat('nice move you shit');
    expect(c.ok && c.text).toBe('nice move you ****');
  });
});

describe('room codes and lookups', () => {
  it('uses six-character codes and refuses malformed lookups', async () => {
    const a = client();
    const made = await call<Made>(a, 'online:create', { name: 'Asha', roomName: 'x' });
    expect(made.ok).toBe(true);
    expect(made.code).toHaveLength(ROOM_CODE_LENGTH);
    expect((await fetch(`${url}/api/rooms/ABCD`)).status).toBe(404);
    expect((await fetch(`${url}/api/rooms/${made.code}`)).status).toBe(200);
    a.close();
  });

  it('rate-limits room lookups so codes cannot be scanned', async () => {
    let limited = 0;
    for (let i = 0; i < 60; i++) {
      const r = await fetch(`${url}/api/rooms/ZZZZZZ`);
      if (r.status === 429) limited++;
    }
    expect(limited).toBeGreaterThan(0);
  });
});

describe('chat', () => {
  it('is friends-only, filtered and rate limited, and open to the room in public games', async () => {
    const ta = await cardToken('chat_amy');
    const tb = await cardToken('chat_ben');
    const a = client();
    const made = await call<Made>(a, 'online:create', { name: 'Chatty', accountToken: ta });
    const b = client();
    await call<Made>(b, 'player:join', { code: made.code, name: 'Friend', accountToken: tb });
    // Not friends yet: nobody to talk to.
    expect((await call(a, 'chat:send', { text: 'hello there' })).ok).toBe(false);
    const ask = (t: string, username: string) => fetch(`${url}/api/friends/request`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${t}` }, body: JSON.stringify({ username }) });
    expect((await ask(ta, 'chat_ben')).status).toBe(200);
    expect((await ask(tb, 'chat_amy')).status).toBe(200); // asking back makes them friends
    await new Promise((r) => setTimeout(r, 1300));
    const got = new Promise<{ text: string }>((resolve) => b.once('chat:message', resolve));
    expect((await call(a, 'chat:send', { text: 'hello there' })).ok).toBe(true);
    expect((await got).text).toBe('hello there');
    expect((await call(a, 'chat:send', { text: 'visit http://spam.example' })).ok).toBe(false);
    await new Promise((r) => setTimeout(r, 1300));
    expect((await call(a, 'chat:send', { text: 'ok' })).ok).toBe(true);
    expect((await call(a, 'chat:send', { text: 'again' })).ok).toBe(false); // too fast
    a.close();
    b.close();

    const p = client();
    const pub = await call<Made>(p, 'online:create', { name: 'Pub', isPublic: true, accountToken: await cardToken('chatpublic') });
    expect(pub.ok).toBe(true);
    // Public rooms: everyone can talk, the language filter still applies and links are refused.
    const res = await call(p, 'chat:send', { text: 'hi' });
    expect(res.ok).toBe(true);
    await new Promise((r) => setTimeout(r, 1300));
    const link = await call(p, 'chat:send', { text: 'visit www.example.com now' });
    expect(link.ok).toBe(false);
    p.close();
  });
});

/** Public rooms need a player card, so these tests make one first. */
async function cardToken(username: string): Promise<string> {
  const r = (await (
    await fetch(`${url}/api/auth/signup`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: 'public-room-player-1' }) })
  ).json()) as { token: string };
  return r.token;
}

describe('quick play', () => {
  it('puts a second stranger into the first public room', async () => {
    const a = client();
    const first = await call<Made>(a, 'quick:play', { name: 'Solo', accountToken: await cardToken('quicksolo') });
    expect(first.ok).toBe(true);
    const b = client();
    const second = await call<Made>(b, 'quick:play', { name: 'Newcomer', accountToken: await cardToken('quicknewcomer') });
    expect(second.ok).toBe(true);
    expect(second.code).toBe(first.code);
    await new Promise((r) => setTimeout(r, 2500)); // the lookup limiter was emptied by the previous test
    const list = (await (await fetch(`${url}/api/public-rooms`)).json()) as { rooms: Array<{ code: string }> };
    expect(list.rooms.some((r) => r.code === first.code)).toBe(true);
    a.close();
    b.close();
  });
});

describe('seats and tokens', () => {
  it('rejects wrong tokens, and an old token keeps working for a few minutes after rotation', async () => {
    const a = client();
    const made = await call<Made>(a, 'online:create', { name: 'Tok' });
    const room = rooms.get(made.code)!;
    const player = room.players.get(made.playerId)!;
    const s = client();
    expect((await call(s, 'player:auth', { code: made.code, playerId: made.playerId, token: 'nope' })).ok).toBe(false);
    // Make the token old so the next sign-in replaces it.
    player.tokenAt = Date.now() - 13 * 3600_000;
    const res = await call<{ ok: boolean; token?: string }>(s, 'player:auth', { code: made.code, playerId: made.playerId, token: made.token });
    expect(res.ok).toBe(true);
    expect(typeof res.token).toBe('string');
    expect(res.token).not.toBe(made.token);
    const s2 = client();
    expect((await call(s2, 'player:auth', { code: made.code, playerId: made.playerId, token: made.token })).ok).toBe(true);
    for (const x of [a, s, s2]) x.close();
  });
});

describe('cheating attempts', () => {
  it('lets only the host player run host actions, and refuses bad moves and spectator actions', async () => {
    const h = client();
    const made = await call<Made>(h, 'online:create', { name: 'Hosty' });
    const d = client();
    await call<Made>(d, 'player:join', { code: made.code, name: 'Sneaky' });
    expect((await call(d, 'host:action', { type: 'start' })).ok).toBe(false);
    expect((await call(d, 'host:action', { type: 'kick', playerId: made.playerId })).ok).toBe(false);
    const x = client();
    await call(x, 'player:join', { code: made.code, name: 'Third' });
    const playing = nextView(d, (view) => view.room.game?.phase === 'playing');
    expect((await call(h, 'host:action', { type: 'start' })).ok).toBe(true);
    const v = await playing;
    expect((await call(d, 'player:move', { version: 999, to: 1, ticket: 'taxi' })).ok).toBe(false);
    expect((await call(d, 'player:move', { version: v.room.game!.version, to: 99999, ticket: 'taxi' })).ok).toBe(false);
    const w = client();
    await call(w, 'spectate', { code: made.code });
    expect((await call(w, 'player:move', { version: 1, to: 1, ticket: 'taxi' })).ok).toBe(false);
    expect((await call(w, 'host:action', { type: 'end' })).ok).toBe(false);
    for (const c of [h, d, x, w]) c.close();
  });
});
