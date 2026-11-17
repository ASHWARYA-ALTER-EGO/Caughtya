import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as connect, type Socket } from 'socket.io-client';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import type { ClientView, HostAction } from '@sy/shared';
import { createApp } from '../src/index';

let url = '';
let close: () => void;
let dir = '';

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'sy-test-'));
  const { http } = createApp(dir);
  await new Promise<void>((r) => http.listen(0, r));
  url = `http://localhost:${(http.address() as AddressInfo).port}`;
  close = () => http.close();
});
afterAll(() => {
  close();
  rmSync(dir, { recursive: true, force: true });
});

function client(): Socket {
  return connect(url, { transports: ['websocket'], forceNew: true });
}
function call<T = unknown>(s: Socket, ev: string, payload: unknown): Promise<T> {
  return new Promise((r) => s.emit(ev, payload, r));
}
function nextView(s: Socket, pred: (v: ClientView) => boolean = () => true): Promise<ClientView> {
  return new Promise((resolve) => {
    const h = (v: ClientView) => {
      if (pred(v)) {
        s.off('view', h);
        resolve(v);
      }
    };
    s.on('view', h);
  });
}
const host = (s: Socket, a: HostAction) => call<{ ok: boolean; error?: string }>(s, 'host:action', a);

describe('rooms and hidden information over sockets', () => {
  it('runs a lobby, hides Mr. X from detectives and the TV, and plays moves', async () => {
    const tv = client();
    const created = await call<{ ok: true; code: string; hostToken: string }>(tv, 'host:create', { roomName: 'Test night' });
    expect(created.ok).toBe(true);
    const code = created.code;

    const x = client();
    const joinedX = await call<{ ok: true; playerId: string; token: string }>(x, 'player:join', { code, name: 'Moriarty', requestedRole: 'mrx' });
    expect(joinedX.ok).toBe(true);
    const d1 = client();
    const joinedD1 = await call<{ ok: true; playerId: string; token: string }>(d1, 'player:join', { code, name: 'Lestrade' });
    const d2 = client();
    const joinedD2 = await call<{ ok: true; playerId: string; token: string }>(d2, 'player:join', { code, name: 'Gregson' });

    // Duplicate name rejected, bad code rejected
    expect((await call<{ ok: boolean }>(client(), 'player:join', { code, name: 'lestrade' })).ok).toBe(false);
    expect((await call<{ ok: boolean }>(client(), 'player:join', { code: 'ZZZZ', name: 'Nobody' })).ok).toBe(false);

    // Players cannot act as host
    expect((await call<{ ok: boolean }>(d1, 'host:action', { type: 'start' })).ok).toBe(false);

    // Online: joiners are let in automatically, so a start is allowed straight away; approving again is harmless.
    for (const id of [joinedX.playerId, joinedD1.playerId, joinedD2.playerId]) await host(tv, { type: 'approve', playerId: id });
    await host(tv, { type: 'assignRole', playerId: joinedX.playerId, role: 'mrx' });
    await host(tv, { type: 'assignRole', playerId: joinedD1.playerId, role: 'detective' });
    await host(tv, { type: 'assignRole', playerId: joinedD2.playerId, role: 'detective' });

    const [tvView, xView, d1View] = await Promise.all([
      nextView(tv, (v) => v.room.phase === 'playing'),
      nextView(x, (v) => v.room.phase === 'playing'),
      nextView(d1, (v) => v.room.phase === 'playing'),
      host(tv, { type: 'start' }),
    ]);

    // Secret station only on Mr. X's socket
    expect(xView.mrxPrivate?.station).toBeTypeOf('number');
    expect(xView.legalMoves?.length).toBeGreaterThan(0);
    expect(tvView.mrxPrivate).toBeUndefined();
    expect(d1View.mrxPrivate).toBeUndefined();
    expect(d1View.legalMoves).toBeUndefined();
    const secret = xView.mrxPrivate!.station;
    const leaks = (v: ClientView) => {
      const s = JSON.stringify({ ...v, mrxPrivate: undefined, legalMoves: undefined });
      return s.includes(`"station":${secret}`) && !Object.values(v.room.game!.detectives).some((d) => d.station === secret);
    };
    expect(leaks(tvView)).toBe(false);
    expect(leaks(d1View)).toBe(false);

    // Detective cannot move out of turn; replay with wrong version rejected
    const g = xView.room.game!;
    const badTurn = await call<{ ok: boolean; error: string }>(d1, 'player:move', { version: g.version, to: 1, ticket: 'taxi' });
    expect(badTurn.ok).toBe(false);
    const m = xView.legalMoves![0];
    const stale = await call<{ ok: boolean }>(x, 'player:move', { version: g.version - 1, to: m.to, ticket: m.tickets[0] });
    expect(stale.ok).toBe(false);

    const [afterMove] = await Promise.all([
      nextView(d1, (v) => v.room.game!.round === 1 && v.room.game!.turn === 'detectives'),
      call<{ ok: boolean }>(x, 'player:move', { version: g.version, to: m.to, ticket: m.tickets[0] }),
    ]);
    expect(afterMove.room.game!.mrx.log[0].station).toBeUndefined();
    expect(afterMove.room.game!.events.some((e) => e.type === 'mrx_moved')).toBe(true);
    expect(afterMove.legalMoves?.length).toBeGreaterThan(0);

    // Detective moves and ticket is handed to Mr. X
    const dm = afterMove.legalMoves![0];
    const [xAfter] = await Promise.all([
      nextView(x, (v) => v.room.game!.activePlayerId !== joinedD1.playerId),
      call(d1, 'player:move', { version: afterMove.room.game!.version, to: dm.to, ticket: dm.tickets[0] }),
    ]);
    expect(xAfter.mrxPrivate!.tickets[dm.tickets[0]]).toBe(xView.mrxPrivate!.tickets[dm.tickets[0]] - (m.tickets[0] === dm.tickets[0] ? 1 : 0) + 1);

    // Undo restores the previous board and bumps the version
    const vBefore = xAfter.room.game!.version;
    const [undone] = await Promise.all([nextView(tv, (v) => v.room.game!.version > vBefore), host(tv, { type: 'undo' })]);
    expect(undone.room.game!.activePlayerId).toBe(joinedD1.playerId);
    expect(undone.room.game!.events.at(-1)?.type).toBe('undo');

    // Reconnect with token restores the seat; a wrong token does not
    d1.disconnect();
    const d1b = client();
    expect((await call<{ ok: boolean }>(d1b, 'player:auth', { code, playerId: joinedD1.playerId, token: 'nope' })).ok).toBe(false);
    const [reView] = await Promise.all([
      nextView(d1b, (v) => v.you.kind === 'player'),
      call<{ ok: boolean }>(d1b, 'player:auth', { code, playerId: joinedD1.playerId, token: joinedD1.token }),
    ]);
    expect(reView.you).toEqual({ kind: 'player', playerId: joinedD1.playerId });
    expect(reView.legalMoves?.length).toBeGreaterThan(0);

    // Host skips the detective, pause blocks moves, resume allows
    await host(tv, { type: 'skipTurn' });
    await host(tv, { type: 'pause' });
    const paused = await nextView(d2, (v) => v.room.phase === 'paused');
    expect(paused.room.phase).toBe('paused');
    expect((await call<{ ok: boolean }>(d2, 'player:move', { version: paused.room.game!.version, to: 1, ticket: 'taxi' })).ok).toBe(false);
    await host(tv, { type: 'resume' });

    // End game: full route becomes public
    const [ended] = await Promise.all([nextView(tv, (v) => v.room.phase === 'finished'), host(tv, { type: 'end', winner: 'mrx' })]);
    expect(ended.room.game!.winner).toBe('mrx');
    expect(ended.room.game!.mrx.finalStation).toBeTypeOf('number');
    expect(ended.room.game!.mrx.log.every((e) => typeof e.station === 'number')).toBe(true);

    for (const s of [tv, x, d1b, d2]) s.disconnect();
  });

  it('rejects host auth with a bad token and spectators see only public data', async () => {
    const tv = client();
    const created = await call<{ ok: true; code: string; hostToken: string }>(tv, 'host:create', {});
    const bad = await call<{ ok: boolean }>(client(), 'host:auth', { code: created.code, hostToken: 'x' });
    expect(bad.ok).toBe(false);
    const spec = client();
    const [v] = await Promise.all([nextView(spec), call(spec, 'spectate', { code: created.code })]);
    expect(v.you).toEqual({ kind: 'spectator' });
    expect(v.room.code).toBe(created.code);
    tv.disconnect();
    spec.disconnect();
  });
});
