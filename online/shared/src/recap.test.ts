import { describe, expect, it } from 'vitest';
import { board } from './board';
import { applyMove, createGame, defaultRules, legalMoves, toPublic, type EngineState } from './engine';
import { buildRecap, toRecord } from './recap';

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

function playOut(seed: number): EngineState {
  const rnd = seeded(seed);
  let g = createGame({ rules: defaultRules(), mrxPlayerId: 'x', detectiveIds: ['d1', 'd2', 'd3'], board, random: rnd, now: 1000 });
  for (let i = 0; i < 600 && g.phase === 'playing'; i++) {
    const pid = g.activePlayerId!;
    const moves = legalMoves(g, board, pid);
    if (!moves.length) break;
    const m = moves[Math.floor(rnd() * moves.length)];
    const r = applyMove(g, board, pid, m.to, m.tickets[0], 2000 + i);
    if (!r.result.ok) break;
    g = r.state;
  }
  return g;
}

describe('recap', () => {
  it('rebuilds the whole game from public state after game over', () => {
    for (const seed of [3, 11, 29]) {
      const g = playOut(seed);
      if (g.phase !== 'finished') continue;
      const pub = toPublic(g);
      const r = buildRecap(pub, (id) => id);
      const mrxSteps = r.steps.filter((s) => s.kind === 'mrx');
      expect(mrxSteps.length).toBe(g.mrx.log.length);
      // Mr. X's replayed route is contiguous and ends where the game says he ended.
      mrxSteps.forEach((s, i) => i > 0 && expect(s.from).toBe(mrxSteps[i - 1].to));
      expect(mrxSteps.at(-1)!.to).toBe(g.mrx.station);
      expect(r.starts.mrx).toBe(mrxSteps[0].from);
      expect(r.stats[0].role).toBe('mrx');
      expect(r.headline.length).toBeGreaterThan(5);
      const rec = toRecord(pub, (id) => id, 5000);
      expect(rec.route.length).toBe(g.mrx.log.length);
    }
  });

  it('does not expose hidden origins while the game is running', () => {
    const rnd = seeded(5);
    const g = createGame({ rules: defaultRules(), mrxPlayerId: 'x', detectiveIds: ['d1', 'd2', 'd3'], board, random: rnd, now: 1000 });
    const mv = legalMoves(g, board, 'x')[0];
    const next = applyMove(g, board, 'x', mv.to, mv.tickets[0], 2000).state;
    const entry = toPublic(next).mrx.log[0];
    expect(entry.station).toBeUndefined();
    expect(entry.from).toBeUndefined();
  });
});

describe('game night', () => {
  it('scores a game and rotates Mr. X fairly', async () => {
    const { nextMrx } = await import('./recap');
    const players = [
      { id: 'a', name: 'Ann', approved: true },
      { id: 'b', name: 'Ben', approved: true },
      { id: 'c', name: 'Cat', approved: true },
    ];
    const rec = (mrx: string) => ({ id: mrx, finishedAt: 0, winner: 'mrx' as const, reason: '', rounds: 24, durationMs: 0, mrx, detectives: players.map((p) => p.name).filter((n) => n !== mrx), catcher: null, headline: '', route: [], points: {} });
    expect(nextMrx(players, [])?.name).toBe('Ann');
    expect(nextMrx(players, [rec('Ann')])?.name).toBe('Ben');
    expect(nextMrx(players, [rec('Ann'), rec('Ben')])?.name).toBe('Cat');
    expect(nextMrx(players, [rec('Ann'), rec('Ben'), rec('Cat')])?.name).toBe('Ann');
  });

  it('gives Mr. X points for surviving and escaping, detectives for the arrest', () => {
    const g = playOut(3);
    if (g.phase !== 'finished') return;
    const pub = toPublic(g);
    const rec = toRecord(pub, (id) => id, 9000, board);
    expect(Object.keys(rec.points).sort()).toEqual(['d1', 'd2', 'd3', 'x']);
    if (g.winner === 'mrx') expect(rec.points.x).toBeGreaterThanOrEqual(3);
    else expect(['d1', 'd2', 'd3'].filter((k) => rec.points[k] >= 2).length).toBe(3);
  });
});
