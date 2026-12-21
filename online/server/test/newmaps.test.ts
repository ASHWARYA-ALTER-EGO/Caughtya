import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as connect, type Socket } from 'socket.io-client';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/index';
import { MAP_SETUP, type ClientView } from '@sy/shared';

let url = '';
let close: () => void;
let dir = '';
beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'sy-rc-'));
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
const call = <T>(s: Socket, ev: string, p?: unknown) =>
  new Promise<T>((r) => {
    const t = setTimeout(() => r({ ok: false, error: 'timeout' } as T), 4000);
    s.emit(ev, p, (x: T) => {
      clearTimeout(t);
      r(x);
    });
  });
type Reply = { ok: boolean; error?: string; code?: string };

describe('new maps online', () => {
  it('a room made on River City starts a game on its own stations and reveal schedule, and moves are accepted', async () => {
    const host = connect(url, { transports: ['websocket'], forceNew: true, reconnection: false });
    await new Promise<void>((r) => host.once('connect', () => r()));
    let last: ClientView | null = null;
    host.on('view', (v: ClientView) => (last = v));
    const made = await call<Reply>(host, 'online:create', { roomName: 'RC', name: 'Hosty', isPublic: false, mapId: 'rivercity' });
    expect(made.ok).toBe(true);
    await new Promise((r) => setTimeout(r, 200));
    expect((last as ClientView | null)!.room.mapId).toBe('rivercity');
    expect((await call<Reply>(host, 'host:action', { type: 'fillBots' })).ok).toBe(true);
    const me = (last as ClientView | null)!.room.players.find((p) => !p.bot)!;
    expect((await call<Reply>(host, 'host:action', { type: 'assignRole', playerId: me.id, role: 'mrx' })).ok).toBe(true);
    expect((await call<Reply>(host, 'host:action', { type: 'start' })).ok).toBe(true);
    await new Promise((r) => setTimeout(r, 400));
    const v = last as ClientView | null;
    const g = v!.room.game!;
    const own = MAP_SETUP.rivercity!;
    expect(v!.mrxPrivate && own.mrxStartStations.includes(v!.mrxPrivate.station)).toBe(true);
    for (const id of g.detectiveOrder) expect(own.detectiveStartStations.includes(g.detectives[id].station)).toBe(true);
    expect(g.revealRounds).toEqual(own.revealRounds);
    // Mr. X (the host) makes a real move with a legal option the server sent.
    const opt = v!.legalMoves![0];
    const mv = await call<Reply>(host, 'player:move', { to: opt.to, ticket: opt.tickets[0], version: g.version });
    expect(mv.ok).toBe(true);
    host.close();
  });

  it('Old Smoke is locked for guests, for room creation and for switching in the lobby; the new maps are open', async () => {
    const guest = connect(url, { transports: ['websocket'], forceNew: true, reconnection: false });
    await new Promise<void>((r) => guest.once('connect', () => r()));
    const locked = await call<Reply>(guest, 'online:create', { roomName: 'L', name: 'Guesty', isPublic: false, mapId: 'classic' });
    expect(locked.ok).toBe(false);
    expect(String(locked.error)).toMatch(/locked/);
    for (const mapId of ['highcombe', 'saltcove', 'twinrivers']) {
      const h = connect(url, { transports: ['websocket'], forceNew: true, reconnection: false });
      await new Promise<void>((r) => h.once('connect', () => r()));
      let v: ClientView | null = null;
      h.on('view', (x: ClientView) => (v = x));
      expect((await call<Reply>(h, 'online:create', { roomName: 'N', name: 'Hosty', isPublic: false, mapId })).ok).toBe(true);
      await new Promise((r) => setTimeout(r, 150));
      expect((v as ClientView | null)!.room.mapId).toBe(mapId);
      const sw = await call<Reply>(h, 'host:action', { type: 'setMap', mapId: 'classic' });
      expect(sw.ok).toBe(false);
      h.close();
    }
    guest.close();
  });

  it('night maps are locked for guests, and the owner route stays hidden without server settings', async () => {
    const g = connect(url, { transports: ['websocket'], forceNew: true, reconnection: false });
    await new Promise<void>((r) => g.once('connect', () => r()));
    const r = await call<Reply>(g, 'online:create', { roomName: 'N', name: 'Guesty', isPublic: false, mapId: 'saltcove-night' });
    expect(r.ok).toBe(false);
    g.close();
    expect((await fetch(`${url}/api/owner/claim`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status).toBe(401);
  });

  it('a map the server does not know is refused', async () => {
    const host = connect(url, { transports: ['websocket'], forceNew: true, reconnection: false });
    await new Promise<void>((r) => host.once('connect', () => r()));
    await call<Reply>(host, 'online:create', { roomName: 'RC2', name: 'Hosty', isPublic: false });
    const r = await call<Reply>(host, 'host:action', { type: 'setMap', mapId: 'atlantis' });
    expect(r.ok).toBe(false);
    host.close();
  });
});
