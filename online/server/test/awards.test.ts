import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BOARDS, levelFromXp } from '@sy/shared';
import type { EngineState } from '@sy/shared';
import { Accounts } from '../src/accounts';
import { awardForGame } from '../src/awards';
import type { Room } from '../src/rooms';

let dir = '';
let accounts: Accounts;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'sy-award-'));
  accounts = new Accounts(dir);
});
afterAll(() => {
  accounts.stop();
  rmSync(dir, { recursive: true, force: true });
});

const board = BOARDS.classic ?? Object.values(BOARDS)[0];

/** A finished game with one Mr. X and two detectives, just enough for the award rules. */
function finishedGame(winner: 'mrx' | 'detectives', opts: { rounds?: number; mrxStation?: number; caughtAt?: number } = {}): EngineState {
  const rounds = opts.rounds ?? 12;
  const mrxStation = opts.mrxStation ?? 100;
  return {
    phase: 'finished',
    winner,
    round: rounds,
    mrxPlayerId: 'x',
    mrx: { station: mrxStation, log: [{ round: 1, ticket: 'black', revealed: false, station: mrxStation }], tickets: {} },
    detectives: {
      d1: { station: opts.caughtAt ?? 5, tickets: {}, stuck: false },
      d2: { station: 60, tickets: {}, stuck: false },
    },
    events: [{ type: 'double_move', at: Date.now(), round: 2, playerId: 'x' }],
    startedAt: Date.now() - 600_000,
  } as unknown as EngineState;
}

function room(seats: Array<{ id: string; accountId?: string; bot?: boolean }>): Room {
  const players = new Map();
  for (const s of seats) players.set(s.id, { id: s.id, name: s.id, sockets: new Set(), accountId: s.accountId, bot: s.bot });
  return { players, mapId: 'classic' } as unknown as Room;
}

describe('experience when a game finishes', () => {
  it('gives it to signed-in players and skips guests and bots', async () => {
    const x = await accounts.signUp('awardmrx', 'the-hidden-one-1', 'x');
    const d = await accounts.signUp('awarddet', 'the-chasing-one-1', 'x');
    if (!x.ok || !d.ok) throw new Error('setup');
    const r = room([
      { id: 'x', accountId: x.account.id },
      { id: 'd1', accountId: d.account.id },
      { id: 'd2' }, // a guest
    ]);
    const out = awardForGame(r, finishedGame('detectives', { caughtAt: 100 }), accounts, board);
    expect(out.map((o) => o.playerId).sort()).toEqual(['d1', 'x']);
    expect(x.account.xp).toBeGreaterThan(0);
    expect(d.account.xp).toBeGreaterThan(x.account.xp); // the winner gets more
    expect(d.account.deeds.wins).toBe(1);
    expect(d.account.deeds.detectiveWins).toBe(1);
    expect(x.account.deeds.wins).toBeUndefined();
  });

  it('gives the capture only to the detective who made the arrest', async () => {
    const one = await accounts.signUp('arrester', 'got-him-at-last-1', 'x');
    const two = await accounts.signUp('bystanderd', 'stood-elsewhere-1', 'x');
    if (!one.ok || !two.ok) throw new Error('setup');
    const r = room([
      { id: 'x' },
      { id: 'd1', accountId: one.account.id },
      { id: 'd2', accountId: two.account.id },
    ]);
    awardForGame(r, finishedGame('detectives', { mrxStation: 100, caughtAt: 100 }), accounts, board);
    expect(one.account.deeds.captures).toBe(1);
    expect(two.account.deeds.captures).toBeUndefined();
  });

  it('counts an escape and the black tickets for Mr. X when he gets away', async () => {
    const x = await accounts.signUp('escapist', 'never-caught-me-1', 'x');
    if (!x.ok) throw new Error('setup');
    awardForGame(room([{ id: 'x', accountId: x.account.id }, { id: 'd1' }]), finishedGame('mrx'), accounts, board);
    expect(x.account.deeds.escapes).toBe(1);
    expect(x.account.deeds.mrxWins).toBe(1);
    expect(x.account.deeds.blackTickets).toBe(1);
    expect(x.account.deeds.doubleMoves).toBe(1);
  });

  it('is worth nothing for a game that ended almost at once', async () => {
    const a = await accounts.signUp('quitterfast', 'restart-farming-1', 'x');
    if (!a.ok) throw new Error('setup');
    awardForGame(room([{ id: 'x', accountId: a.account.id }, { id: 'd1' }]), finishedGame('mrx', { rounds: 1 }), accounts, board);
    expect(a.account.xp).toBe(0);
    expect(a.account.deeds.games).toBe(1); // it still happened, it is just not worth experience
  });

  it('gives nothing for a game that has not finished', async () => {
    const a = await accounts.signUp('midgame', 'still-playing-on-1', 'x');
    if (!a.ok) throw new Error('setup');
    const g = { ...finishedGame('mrx'), phase: 'playing' } as unknown as EngineState;
    expect(awardForGame(room([{ id: 'x', accountId: a.account.id }]), g, accounts, board)).toEqual([]);
    expect(a.account.xp).toBe(0);
  });

  it('levels a player up over several games and reports the new unlocks', async () => {
    const a = await accounts.signUp('grinder', 'many-games-played-1', 'x');
    if (!a.ok) throw new Error('setup');
    const r = room([{ id: 'x', accountId: a.account.id }, { id: 'd1' }, { id: 'd2' }]);
    let sawLevelUp = false;
    let sawUnlock = false;
    for (let i = 0; i < 4; i++) {
      const [out] = awardForGame(r, finishedGame('mrx'), accounts, board);
      sawLevelUp ||= out.levelUp;
      sawUnlock ||= out.newUnlocks.length > 0;
    }
    expect(sawLevelUp).toBe(true);
    expect(sawUnlock).toBe(true);
    expect(levelFromXp(a.account.xp)).toBeGreaterThan(1);
  });
});

describe('scoring and achievements', () => {
  it('itemises the score and pays an achievement bonus once', async () => {
    const a = await accounts.signUp('achiever_one', 'long-pass-phrase-1', 'x');
    if (!a.ok) throw new Error('setup');
    const first = awardForGame(room([{ id: 'x', accountId: a.account.id }, { id: 'd1' }]), finishedGame('mrx', { rounds: 12 }), accounts, board);
    expect(first[0].lines.map((l) => l.label)).toContain('Finished the game');
    expect(first[0].lines.map((l) => l.label)).toContain('First game today');
    expect(first[0].newAchievements).toContain('first_steps');
    expect(first[0].xp).toBeGreaterThan(first[0].lines.reduce((n, l) => n + l.xp, 0) - 1);
    const second = awardForGame(room([{ id: 'x', accountId: a.account.id }, { id: 'd1' }]), finishedGame('mrx', { rounds: 12 }), accounts, board);
    expect(second[0].newAchievements).not.toContain('first_steps');
    expect(second[0].lines.map((l) => l.label)).not.toContain('First game today');
  });
  it('counts a real game only with 2+ people and a proper length, which is what opens Old Smoke', async () => {
    const a = await accounts.signUp('realone', 'plays-for-real-1', 'x');
    const b = await accounts.signUp('realtwo', 'plays-for-real-2', 'x');
    if (!a.ok || !b.ok) throw new Error('setup');
    // Solo against computers, and a game that ended at once: neither counts.
    awardForGame(room([{ id: 'x', accountId: a.account.id }, { id: 'd1', bot: true }, { id: 'd2', bot: true }]), finishedGame('detectives', { caughtAt: 100 }), accounts, board);
    awardForGame(room([{ id: 'x', accountId: a.account.id }, { id: 'd1', accountId: b.account.id }]), finishedGame('detectives', { rounds: 1, caughtAt: 100 }), accounts, board);
    expect(a.account.deeds.realGames).toBeUndefined();
    for (let i = 0; i < 3; i++) awardForGame(room([{ id: 'x', accountId: a.account.id }, { id: 'd1', accountId: b.account.id }]), finishedGame('detectives', { caughtAt: 100 }), accounts, board);
    expect(a.account.deeds.realGames).toBe(3);
    expect(b.account.deeds.realGames).toBe(3);
  });
});
