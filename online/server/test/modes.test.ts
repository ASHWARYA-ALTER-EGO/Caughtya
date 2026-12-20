import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as connect, type Socket } from 'socket.io-client';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/index';
import { defaultRules, juniorRules, type ClientView } from '@sy/shared';

let url = '';
let close: () => void;
let dir = '';
beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'sy-modes-'));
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

describe('game modes online', () => {
  it('junior mode with twists and decoy starts, shades a smaller map and accepts a decoy from Mr. X', async () => {
    const host = connect(url, { transports: ['websocket'], forceNew: true, reconnection: false });
    await new Promise<void>((r) => host.once('connect', () => r()));
    let last: ClientView | null = null;
    host.on('view', (v: ClientView) => (last = v));
    const made = await call<Reply>(host, 'online:create', { roomName: 'Modes', name: 'Hosty', isPublic: false });
    expect(made.ok).toBe(true);
    const rules = juniorRules(defaultRules());
    rules.variety = { twists: true, decoy: true, junior: true };
    expect((await call<Reply>(host, 'host:action', { type: 'updateRules', rules })).ok).toBe(true);
    expect((await call<Reply>(host, 'host:action', { type: 'fillBots' })).ok).toBe(true);
    expect((await call<Reply>(host, 'host:action', { type: 'assignRole', playerId: (last as ClientView | null)!.room.players[0].id, role: 'mrx' })).ok).toBe(true);
    const started = await call<Reply>(host, 'host:action', { type: 'start' });
    expect(started.ok).toBe(true);
    await new Promise((r) => setTimeout(r, 300));
    const g = (last as ClientView | null)!.room.game!;
    expect(g.zone && g.zone.length > 20 && g.zone.length < 120).toBe(true);
    expect(g.rounds).toBe(12);
    const v = (last as ClientView | null)!;
    expect(v.mrxPrivate?.decoyAvailable).toBe(true);
    host.close();
  });
});
