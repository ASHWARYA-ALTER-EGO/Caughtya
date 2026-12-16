import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as connect, type Socket } from 'socket.io-client';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/index';
import type { ClientView } from '@sy/shared';

let url = '';
let close: () => void;
let dir = '';

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'sy-lobby-'));
  const app = createApp(dir);
  await new Promise<void>((r) => app.http.listen(0, r));
  url = `http://127.0.0.1:${(app.http.address() as AddressInfo).port}`;
  close = () => {
    app.accounts.stop();
    app.http.close();
  };
});
afterAll(() => {
  close();
  rmSync(dir, { recursive: true, force: true });
});

const sock = () => connect(url, { transports: ['websocket'], forceNew: true, reconnection: false });
const ready = (s: Socket) => new Promise<void>((r) => (s.connected ? r() : s.once('connect', () => r())));
const call = <T>(s: Socket, ev: string, p?: unknown) =>
  new Promise<T>((r) => {
    const t = setTimeout(() => r({ ok: false, error: 'timeout' } as T), 4000);
    const done = (x: T) => {
      clearTimeout(t);
      r(x);
    };
    if (p === undefined) s.emit(ev, done);
    else s.emit(ev, p, done);
  });

/** The next room view this socket is sent. */
const nextView = (s: Socket) => new Promise<ClientView>((r) => s.once('view', r));

type Reply = { ok: boolean; error?: string; code?: string; playerId?: string };

/** A room with `extra` guests sitting in it beside the host. */
async function table(extra: number) {
  const host = sock();
  await ready(host);
  const made = await call<Reply>(host, 'online:create', { roomName: 'Ready room', name: 'Hosty', isPublic: false });
  const guests: Array<{ s: Socket; id: string }> = [];
  for (let i = 0; i < extra; i++) {
    const g = sock();
    await ready(g);
    const r = await call<Reply>(g, 'player:join', { code: made.code, name: `Guest${i}` });
    guests.push({ s: g, id: r.playerId! });
  }
  // Everyone a guest brings has to be let in before they count for anything.
  for (const g of guests) await call<Reply>(host, 'host:action', { type: 'approve', playerId: g.id });
  const shut = () => {
    host.close();
    for (const g of guests) g.s.close();
  };
  return { host, code: made.code!, hostId: (made as { playerId?: string }).playerId!, guests, shut };
}

describe('lobby ready-up', () => {
  it('shows a player as ready to the whole room, and lets them take it back', async () => {
    const t = await table(1);
    const seen = nextView(t.host);
    expect((await call<Reply>(t.guests[0].s, 'lobby:ready', { ready: true })).ok).toBe(true);
    const view = await seen;
    expect(view.room.players.find((p) => p.id === t.guests[0].id)?.ready).toBe(true);

    const seen2 = nextView(t.host);
    await call<Reply>(t.guests[0].s, 'lobby:ready', { ready: false });
    expect((await seen2).room.players.find((p) => p.id === t.guests[0].id)?.ready).toBeFalsy();
    t.shut();
  });

  it('clears everyone’s ready when the host changes a setting', async () => {
    const t = await table(1);
    await call<Reply>(t.guests[0].s, 'lobby:ready', { ready: true });
    const seen = nextView(t.host);
    await call<Reply>(t.host, 'host:action', { type: 'setMap', mapId: 'illustrated' });
    const view = await seen;
    expect(view.room.players.every((p) => !p.ready)).toBe(true);
    t.shut();
  });

  it('refuses a ready from somebody who is not in the room', async () => {
    const s = sock();
    await ready(s);
    const r = await call<Reply>(s, 'lobby:ready', { ready: true });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/join the room/i);
    s.close();
  });
});

describe('vote to kick', () => {
  it('needs more than two people before a vote can be called at all', async () => {
    const t = await table(1);
    const r = await call<Reply>(t.guests[0].s, 'vote:kick', { playerId: t.hostId });
    expect(r.ok).toBe(false);
    t.shut();
  });

  it('never lets the host be voted out', async () => {
    const t = await table(3);
    const r = await call<Reply>(t.guests[0].s, 'vote:kick', { playerId: t.hostId });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/host/i);
    t.shut();
  });

  it('never lets a player vote themselves out', async () => {
    const t = await table(3);
    const r = await call<Reply>(t.guests[0].s, 'vote:kick', { playerId: t.guests[0].id });
    expect(r.ok).toBe(false);
    t.shut();
  });

  it('counts one vote each and shows the tally to everybody', async () => {
    const t = await table(3);
    const seen = nextView(t.host);
    expect((await call<Reply>(t.guests[0].s, 'vote:kick', { playerId: t.guests[2].id })).ok).toBe(true);
    const vote = (await seen).room.kickVotes[0];
    expect(vote.target).toBe(t.guests[2].id);
    expect(vote.by).toEqual([t.guests[0].id]);
    expect(vote.needed).toBeGreaterThan(1);

    // The same person voting twice changes nothing.
    await new Promise((r) => setTimeout(r, 700)); // past the per-socket throttle, so this is the real answer
    const again = await call<Reply>(t.guests[0].s, 'vote:kick', { playerId: t.guests[2].id });
    expect(again.ok).toBe(false);
    expect(again.error).toMatch(/already voted/i);
    t.shut();
  });

  it('removes the player once enough of the room has voted', async () => {
    const t = await table(3);
    const target = t.guests[2].id;
    await call<Reply>(t.guests[0].s, 'vote:kick', { playerId: target });
    const seen = nextView(t.host);
    await call<Reply>(t.guests[1].s, 'vote:kick', { playerId: target });
    const view = await seen;
    expect(view.room.players.some((p) => p.id === target)).toBe(false);
    expect(view.room.kickVotes).toHaveLength(0);
    t.shut();
  });

  it('refuses a vote against somebody who is not in the room', async () => {
    const t = await table(3);
    const r = await call<Reply>(t.guests[0].s, 'vote:kick', { playerId: 'nobody-at-all' });
    expect(r.ok).toBe(false);
    t.shut();
  });
});
