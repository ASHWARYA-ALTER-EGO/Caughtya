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
