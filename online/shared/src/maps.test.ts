import { describe, expect, it } from 'vitest';
import { BOARDS, stationOn } from './board';
import { chooseDetectiveMove, chooseMrXMove } from './bots';
import { applyDoubleMove, applyMove, createGame, defaultRules } from './engine';

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

describe('maps', () => {
  const ill = BOARDS.illustrated;
  const classic = BOARDS.classic;

  it('the illustrated map uses the numbers printed on it', () => {
    expect(ill.stations.size).toBe(199);
    expect(ill.stations.has(200)).toBe(true);
    expect(ill.stations.has(108)).toBe(false);
    expect(classic.stations.size).toBe(199);
    expect(classic.stations.has(108)).toBe(true);
  });

  it('keeps the official connections, only renumbered', () => {
    const count = (b: typeof ill) => b.data.links.length;
    expect(count(ill)).toBe(count(classic));
    for (const l of classic.data.links) expect(ill.hasLink(stationOn('illustrated', l.a), stationOn('illustrated', l.b), l.transport)).toBe(true);
    // every station is reachable and sits inside the artwork
    const seen = new Set<number>([1]);
    const q = [1];
    for (let i = 0; i < q.length; i++) for (const n of ill.neighbours(q[i])) if (!seen.has(n.to)) (seen.add(n.to), q.push(n.to));
    expect(seen.size).toBe(199);
    for (const s of ill.stations.values()) {
      expect(s.x).toBeGreaterThan(0);
      expect(s.x).toBeLessThan(ill.data.width);
      expect(s.y).toBeGreaterThan(0);
      expect(s.y).toBeLessThan(ill.data.height);
    }
  });

  it('a full computer-player game finishes on the illustrated map', () => {
    const rnd = seeded(21);
    const rules = defaultRules();
    const m = (l: number[]) => l.map((id) => stationOn('illustrated', id));
    let g = createGame({ rules: { ...rules, mrxStartStations: m(rules.mrxStartStations), detectiveStartStations: m(rules.detectiveStartStations) }, mrxPlayerId: 'x', detectiveIds: ['d1', 'd2', 'd3'], board: ill, random: rnd, now: 1000 });
    for (let i = 0; i < 400 && g.phase === 'playing'; i++) {
      const pid = g.activePlayerId!;
      if (pid === 'x') {
        const plan = chooseMrXMove(g, ill, rnd)!;
        if (plan.wantDouble) {
          g = applyDoubleMove(g, 'x').state;
          continue;
        }
        const r = applyMove(g, ill, 'x', plan.move.to, plan.move.ticket, 2000 + i);
        expect(r.result.ok).toBe(true);
        g = r.state;
      } else {
        const c = chooseDetectiveMove(g, ill, pid, rnd)!;
        const r = applyMove(g, ill, pid, c.to, c.ticket, 2000 + i);
        expect(r.result.ok).toBe(true);
        g = r.state;
      }
    }
    expect(g.phase).toBe('finished');
  });
});
