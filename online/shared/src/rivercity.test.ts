import { describe, expect, it } from 'vitest';
import { BOARDS, MAP_SETUP, startsOn } from './board';
import { chooseDetectiveMove, chooseMrXMove } from './bots';
import { applyDoubleMove, applyMove, createGame, defaultRules, juniorRules, type EngineState } from './engine';

const rc = BOARDS.rivercity;

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

/** One full computer-only game. Returns the finished state, failing the test on any illegal move. */
function play(seed: number, detectives: number, rules = defaultRules()): EngineState {
  const rnd = seeded(seed);
  const own = MAP_SETUP.rivercity!;
  const r = { ...rules, mrxStartStations: startsOn('rivercity', 'mrx', rules.mrxStartStations), detectiveStartStations: startsOn('rivercity', 'detective', rules.detectiveStartStations), revealRounds: rules.revealRounds.length ? rules.revealRounds : own.revealRounds };
  const ids = Array.from({ length: detectives }, (_, i) => `d${i}`);
  let g = createGame({ rules: r, mrxPlayerId: 'x', detectiveIds: ids, board: rc, random: rnd, now: 1000 });
  for (let i = 0; i < 600 && g.phase === 'playing'; i++) {
    const pid = g.activePlayerId!;
    if (pid === 'x') {
      const plan = chooseMrXMove(g, rc, rnd)!;
      if (plan.wantDouble) {
        g = applyDoubleMove(g, 'x').state;
        continue;
      }
      const res = applyMove(g, rc, 'x', plan.move.to, plan.move.ticket, 2000 + i);
      expect(res.result.ok).toBe(true);
      g = res.state;
    } else {
      const c = chooseDetectiveMove(g, rc, pid, rnd)!;
      const res = applyMove(g, rc, pid, c.to, c.ticket, 2000 + i);
      expect(res.result.ok).toBe(true);
      g = res.state;
    }
  }
  return g;
}

describe('River City map data', () => {
  const ids = new Set(rc.ids);
  it('has the shape the engine expects', () => {
    expect(rc.data.name).toBe('River City');
    expect(rc.data.width).toBe(2250);
    expect(rc.data.height).toBe(1500);
    expect(rc.data.printed).toBe(true);
    expect(rc.stations.size).toBe(196);
    expect(rc.data.links.length).toBe(452);
    expect([...ids].sort((a, b) => a - b)).toEqual(Array.from({ length: 196 }, (_, i) => i + 1));
    const count = (t: string) => rc.data.links.filter((l) => l.transport === t).length;
    expect([count('taxi'), count('bus'), count('underground'), count('ferry')]).toEqual([338, 92, 19, 3]);
  });

  it('links point at real stations, with no duplicates', () => {
    const seen = new Set<string>();
    for (const l of rc.data.links) {
      expect(ids.has(l.a) && ids.has(l.b)).toBe(true);
      expect(l.a).not.toBe(l.b);
      const k = `${Math.min(l.a, l.b)}-${Math.max(l.a, l.b)}-${l.transport}`;
      expect(seen.has(k)).toBe(false);
      seen.add(k);
    }
  });

  it('station types match their links, and every station has a taxi', () => {
    for (const s of rc.stations.values()) {
      expect(s.types).toContain('taxi');
      expect(s.types).not.toContain('ferry');
      const have = new Set(rc.neighbours(s.id).map((n) => n.transport).filter((t) => t !== 'ferry'));
      expect(new Set(s.types)).toEqual(have);
    }
  });

  it('is connected, and connected by taxi alone', () => {
    for (const only of [null, 'taxi'] as const) {
      const seen = new Set<number>([1]);
      const q = [1];
      for (let i = 0; i < q.length; i++) for (const n of rc.neighbours(q[i])) if ((!only || n.transport === only) && !seen.has(n.to)) (seen.add(n.to), q.push(n.to));
      expect(seen.size).toBe(196);
    }
  });

  it('keeps every station inside the artwork, with matching normalised positions', () => {
    for (const s of rc.stations.values()) {
      expect(s.x).toBeGreaterThan(0);
      expect(s.x).toBeLessThan(2250);
      expect(s.y).toBeGreaterThan(0);
      expect(s.y).toBeLessThan(1500);
      expect(Math.abs(s.nx - s.x / 2250)).toBeLessThan(0.0001);
      expect(Math.abs(s.ny - s.y / 1500)).toBeLessThan(0.0001);
    }
  });

  it('has valid start cards, with Mr. X well away from every detective start', () => {
    const own = MAP_SETUP.rivercity!;
    expect(own.mrxStartStations.length).toBe(13);
    expect(own.detectiveStartStations.length).toBe(18);
    for (const s of [...own.mrxStartStations, ...own.detectiveStartStations]) expect(ids.has(s)).toBe(true);
    for (const x of own.mrxStartStations) for (const d of own.detectiveStartStations) expect(rc.neighbours(x).some((n) => n.to === d)).toBe(false);
    expect(own.revealRounds.every((r) => r >= 1 && r <= 24)).toBe(true);
  });
});

describe('River City gameplay', () => {
  it('computer-only games finish with legal moves at every table size', () => {
    for (const n of [2, 3, 4, 5, 6]) {
      for (const seed of [3, 11, 29]) {
        const g = play(seed, n);
        expect(g.phase).toBe('finished');
        expect(g.winner === 'mrx' || g.winner === 'detectives').toBe(true);
      }
    }
  });

  it('junior mode, twists and decoy all work on it', () => {
    const base = defaultRules();
    const rules = juniorRules({ ...base, variety: { twists: true, decoy: true, junior: true } });
    rules.variety = { twists: true, decoy: true, junior: true };
    for (const seed of [5, 17]) {
      const g = play(seed, 4, rules);
      expect(g.phase).toBe('finished');
      expect(g.zone && g.zone.length > 20).toBe(true);
    }
  });

  it('is reasonably balanced: neither side wins nearly every game', () => {
    let mrx = 0;
    const games = 60;
    for (let i = 0; i < games; i++) if (play(100 + i, 5).winner === 'mrx') mrx++;
    expect(mrx / games).toBeGreaterThan(0.15);
    expect(mrx / games).toBeLessThan(0.9);
  });
});
