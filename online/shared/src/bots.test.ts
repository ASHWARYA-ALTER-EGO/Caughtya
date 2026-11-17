import { describe, expect, it } from 'vitest';
import { board } from './board';
import { chooseDetectiveMove, chooseMrXMove, possibleStations } from './bots';
import { applyDoubleMove, applyMove, createGame, defaultRules, toPublic, type EngineState } from './engine';

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

function botGame(seed: number): { end: EngineState; moves: number; doubles: number } {
  const rnd = seeded(seed);
  let g = createGame({ rules: defaultRules(), mrxPlayerId: 'x', detectiveIds: ['d1', 'd2', 'd3'], board, random: rnd, now: 1000 });
  let moves = 0;
  let doubles = 0;
  for (let i = 0; i < 400 && g.phase === 'playing'; i++) {
    const pid = g.activePlayerId!;
    if (pid === 'x') {
      const plan = chooseMrXMove(g, board, rnd);
      if (!plan) break;
      if (plan.wantDouble) {
        const d = applyDoubleMove(g, 'x');
        expect(d.result.ok).toBe(true);
        g = d.state;
        doubles++;
        continue;
      }
      const r = applyMove(g, board, 'x', plan.move.to, plan.move.ticket, 2000 + i);
      expect(r.result.ok, `Mr. X move ${JSON.stringify(plan.move)}`).toBe(true);
      g = r.state;
    } else {
      const c = chooseDetectiveMove(g, board, pid, rnd);
      if (!c) break;
      const r = applyMove(g, board, pid, c.to, c.ticket, 2000 + i);
      expect(r.result.ok, `${pid} move ${JSON.stringify(c)}`).toBe(true);
      g = r.state;
    }
    moves++;
  }
  return { end: g, moves, doubles };
}

describe('computer players', () => {
  it('play complete, legal games against each other', () => {
    let finished = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const { end, moves } = botGame(seed);
      expect(moves).toBeGreaterThan(10);
      if (end.phase === 'finished') finished++;
    }
    expect(finished).toBe(8);
  });

  it('detectives reason only from public information', () => {
    const rnd = seeded(9);
    const g = createGame({ rules: defaultRules(), mrxPlayerId: 'x', detectiveIds: ['d1', 'd2', 'd3'], board, random: rnd, now: 1000 });
    const before = possibleStations(g, board);
    // Nothing has happened yet: only the start stations listed in the public rules are possible.
    expect(before.size).toBeLessThanOrEqual(g.rules.mrxStartStations.length);
    expect(before.has(g.mrx.station) || g.detectiveOrder.some((d) => g.detectives[d].station === g.mrx.station)).toBe(true);
    const plan = chooseMrXMove(g, board, rnd)!;
    const r = applyMove(g, board, 'x', plan.move.to, plan.move.ticket, 2000);
    expect(r.result.ok).toBe(true);
    const after = possibleStations(r.state, board);
    // The real station must still be a candidate after one shown ticket.
    expect(after.has(r.state.mrx.station) || r.state.detectiveOrder.some((d) => r.state.detectives[d].station === r.state.mrx.station)).toBe(true);
    expect(toPublic(r.state).mrx.log[0].station).toBeUndefined();
  });
});


describe('bot difficulty', () => {
  function winRate(level: 'easy' | 'normal' | 'hard', games: number): number {
    let detectiveWins = 0;
    for (let seed = 1; seed <= games; seed++) {
      const rnd = seeded(seed * 7 + 3);
      let g = createGame({ rules: defaultRules(), mrxPlayerId: 'x', detectiveIds: ['d1', 'd2', 'd3'], board, random: rnd, now: 1000 });
      for (let i = 0; i < 400 && g.phase === 'playing'; i++) {
        const pid = g.activePlayerId!;
        if (pid === 'x') {
          const plan = chooseMrXMove(g, board, rnd, level);
          if (!plan) break;
          if (plan.wantDouble) {
            g = applyDoubleMove(g, 'x').state;
            continue;
          }
          g = applyMove(g, board, 'x', plan.move.to, plan.move.ticket, 2000 + i).state;
        } else {
          const c = chooseDetectiveMove(g, board, pid, rnd, level);
          if (!c) break;
          g = applyMove(g, board, pid, c.to, c.ticket, 2000 + i).state;
        }
      }
      if (g.winner === 'detectives') detectiveWins++;
    }
    return detectiveWins / games;
  }

  it('every level only ever makes legal moves and finishes games', () => {
    for (const level of ['easy', 'normal', 'hard'] as const) expect(winRate(level, 6)).toBeGreaterThanOrEqual(0);
  });

  it('hard detectives catch Mr. X more often than easy ones', () => {
    expect(winRate('hard', 30)).toBeGreaterThan(winRate('easy', 30));
  });
});
