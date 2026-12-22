import { describe, expect, it } from 'vitest';
import { BOARDS, MAP_SETUP, mapLockReason, startsOn, type MapId } from './board';
import { chooseDetectiveMove, chooseMrXMove } from './bots';
import { applyDoubleMove, applyMove, createGame, defaultRules, juniorRules, type EngineState } from './engine';

const NEW: { id: MapId; name: string }[] = [
  { id: 'rivercity', name: 'Port Marlowe' },
  { id: 'highcombe', name: 'Vesper Heights' },
  { id: 'saltcove', name: 'Sable Bay' },
  { id: 'twinrivers', name: 'Fork Haven' },
  { id: 'lockhaven', name: 'Venn Locks' },
  { id: 'highcombe-night', name: 'Vesper After Dark' },
  { id: 'saltcove-night', name: 'Sable Midnight' },
  { id: 'twinrivers-night', name: 'Fork Haven Noir' },
  { id: 'lockhaven-night', name: 'Venn Locks After Hours' },
];

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

/** One full computer-only game. Returns the finished state, failing the test on any illegal move. */
function play(map: MapId, seed: number, detectives: number, rules = defaultRules()): EngineState {
  const rc = BOARDS[map];
  const rnd = seeded(seed);
  const own = MAP_SETUP[map]!;
  const r = { ...rules, mrxStartStations: startsOn(map, 'mrx', rules.mrxStartStations), detectiveStartStations: startsOn(map, 'detective', rules.detectiveStartStations), revealRounds: rules.revealRounds.length ? rules.revealRounds : own.revealRounds };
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

for (const { id, name } of NEW) {
describe(`${name} map data`, () => {
  const rc = BOARDS[id];
  const ids = new Set(rc.ids);
  it('has the shape the engine expects', () => {
    expect(rc.data.name).toBe(name);
    expect(rc.data.width).toBe(2250);
    expect(rc.data.height).toBe(1500);
    expect(rc.data.printed).toBe(true);
    const n = rc.stations.size;
    expect(n).toBeGreaterThan(150);
    expect([...ids].sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i + 1));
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
      expect(seen.size).toBe(rc.stations.size);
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
    const own = MAP_SETUP[id]!;
    expect(own.mrxStartStations.length).toBe(13);
    expect(own.detectiveStartStations.length).toBe(18);
    for (const s of [...own.mrxStartStations, ...own.detectiveStartStations]) expect(ids.has(s)).toBe(true);
    for (const x of own.mrxStartStations) for (const d of own.detectiveStartStations) expect(rc.neighbours(x).some((n) => n.to === d)).toBe(false);
    expect(own.revealRounds.every((r) => r >= 1 && r <= 24)).toBe(true);
  });
});

describe(`${name} gameplay`, () => {
  it('computer-only games finish with legal moves at every table size', () => {
    for (const n of [2, 3, 4, 5, 6]) {
      for (const seed of [3, 11, 29]) {
        const g = play(id, seed, n);
        expect(g.phase).toBe('finished');
        expect(g.winner === 'mrx' || g.winner === 'detectives').toBe(true);
      }
    }
  }, 60_000);

  it('junior mode, twists and decoy all work on it', () => {
    const base = defaultRules();
    const rules = juniorRules({ ...base, variety: { twists: true, decoy: true, junior: true } });
    rules.variety = { twists: true, decoy: true, junior: true };
    for (const seed of [5, 17]) {
      const g = play(id, seed, 4, rules);
      expect(g.phase).toBe('finished');
      expect(g.zone && g.zone.length > 20).toBe(true);
    }
  }, 60_000);

  it('is reasonably balanced: neither side wins nearly every game', () => {
    let mrx = 0;
    const games = 60;
    for (let i = 0; i < games; i++) if (play(id, 100 + i, 5).winner === 'mrx') mrx++;
    expect(mrx / games).toBeGreaterThan(0.3);
    expect(mrx / games).toBeLessThan(0.8);
  }, 60_000);
});
}

describe('map locks', () => {
  it('night maps open only with their achievement, Old Smoke with real games, the owner opens everything', () => {
    expect(mapLockReason('highcombe-night', { deeds: { games: 99, wins: 99 }, achieved: [] })).toMatch(/Getting the hang of it/);
    expect(mapLockReason('highcombe-night', { achieved: ['regular'] })).toBeNull();
    expect(mapLockReason('saltcove-night', { achieved: ['regular'] })).not.toBeNull();
    expect(mapLockReason('twinrivers-night', { achieved: ['inspector_10'] })).toBeNull();
    expect(mapLockReason('twinrivers-night', null, true)).not.toBeNull(); // the owner's classic switch never opens night maps
    expect(mapLockReason('classic', { achieved: ['centurion'] })).toMatch(/Hall of fame/);
    expect(mapLockReason('classic', { achieved: ['hall_250'] })).toBeNull();
    expect(mapLockReason('illustrated', { achieved: [] })).toMatch(/Hall of fame/);
    expect(mapLockReason('illustrated', { achieved: ['hall_250'] })).toBeNull();
    expect(mapLockReason('classic', null, true)).not.toBeNull(); // no switch opens it for everyone
    for (const id of ['classic', 'highcombe-night', 'saltcove-night', 'twinrivers-night'] as const) expect(mapLockReason(id, { owner: true })).toBeNull();
    expect(mapLockReason('illustrated', null)).not.toBeNull();
  });
});
