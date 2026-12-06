import { describe, expect, it } from 'vitest';
import { board } from '../board';
import { chooseDetectiveMove, chooseMrXMove } from '../bots';
import { applyDecoy, applyDoubleMove, applyMove, createGame, defaultRules, juniorRules, juniorZone, legalMoves, toMrXPrivate, toPublic, type EngineState } from './index';
import type { Rules, TwistKind } from '../types';

function seeded(seed = 11) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

function game(variety: Partial<Rules['variety']> = {}, rules: Partial<Rules> = {}, seed = 11): EngineState {
  const base = defaultRules();
  return createGame({ rules: { ...base, ...rules, variety: { ...base.variety, ...variety } }, mrxPlayerId: 'x', detectiveIds: ['d1', 'd2', 'd3'], board, random: seeded(seed), now: 1000 });
}

/** Put the game on a detective's turn with a given twist in force. */
function withTwist(g: EngineState, kind: TwistKind): EngineState {
  const s = structuredClone(g);
  s.twist = { round: s.round, kind };
  return s;
}

function mrxFirstMove(g: EngineState): EngineState {
  const m = legalMoves(g, board, 'x')[0];
  const r = applyMove(g, board, 'x', m.to, m.tickets[0], 2000);
  expect(r.result.ok).toBe(true);
  return r.state;
}

/** Plays a whole game with computer players. */
function playOut(g: EngineState, rnd = seeded(5)): EngineState {
  for (let i = 0; i < 400 && g.phase === 'playing'; i++) {
    const pid = g.activePlayerId!;
    if (pid === 'x') {
      const plan = chooseMrXMove(g, board, rnd);
      if (!plan) break;
      if (plan.wantDouble) {
        g = applyDoubleMove(g, 'x', 2000).state;
        continue;
      }
      g = applyMove(g, board, 'x', plan.move.to, plan.move.ticket, 2000).state;
    } else {
      const c = chooseDetectiveMove(g, board, pid, rnd);
      if (!c) break;
      const r = applyMove(g, board, pid, c.to, c.ticket, 2000);
      expect(r.result.ok).toBe(true);
      g = r.state;
    }
  }
  return g;
}

describe('game variety: twists', () => {
  it('tube strike closes the underground for everyone', () => {
    const g = withTwist(mrxFirstMove(game({ twists: true })), 'tube_strike');
    for (const id of ['d1', 'd2', 'd3']) expect(legalMoves(g, board, id).some((m) => m.transport === 'underground')).toBe(false);
  });

  it('rush hour charges two bus tickets, free taxis charge nothing', () => {
    let g = mrxFirstMove(game({ twists: true }));
    const pid = g.activePlayerId!;
    const rush = withTwist(g, 'rush_hour');
    const bus = legalMoves(rush, board, pid).find((m) => m.transport === 'bus');
    if (bus) {
      expect(bus.cost).toBe(2);
      const after = applyMove(rush, board, pid, bus.to, 'bus', 2000).state;
      expect(after.detectives[pid].tickets.bus).toBe(g.detectives[pid].tickets.bus - 2);
    }
    const taxis = withTwist(g, 'taxi_rank');
    const taxi = legalMoves(taxis, board, pid).find((m) => m.transport === 'taxi')!;
    expect(taxi.cost).toBe(0);
    g = applyMove(taxis, board, pid, taxi.to, 'taxi', 2000).state;
    expect(g.detectives[pid].tickets.taxi).toBe(10);
  });

  it('fog hides the ticket and cancels a reveal; spotlight forces one', () => {
    const g = game({ twists: true }, { revealRounds: [1, 3] });
    const fogged = withTwist(g, 'fog');
    const m = legalMoves(fogged, board, 'x').find((o) => o.tickets.includes('taxi'))!;
    const after = applyMove(fogged, board, 'x', m.to, 'taxi', 2000).state;
    const pub = toPublic(after);
    expect(pub.mrx.log[0].revealed).toBe(false);
    expect(pub.mrx.log[0].ticket).toBe('black');
    expect(pub.mrx.lastRevealed).toBeNull();

    const lit = withTwist(game({ twists: true }, { revealRounds: [3] }), 'spotlight');
    const m2 = legalMoves(lit, board, 'x')[0];
    const pub2 = toPublic(applyMove(lit, board, 'x', m2.to, m2.tickets[0], 2000).state);
    expect(pub2.mrx.log[0].revealed).toBe(true);
    expect(pub2.mrx.lastRevealed?.station).toBe(lit.mrx.station);
  });

  it('twists turn up now and then, and only when switched on', () => {
    const on = playOut(game({ twists: true }, { rounds: 24 }));
    const off = playOut(game({}, { rounds: 24 }));
    const rounds = on.round;
    const count = on.events.filter((e) => e.type === 'twist').length;
    if (rounds >= 8) expect(count).toBeGreaterThan(0);
    expect(off.events.some((e) => e.type === 'twist')).toBe(false);
  });
});

describe('game variety: Mr. X decoy', () => {
  it('shows his decoy as a sighting, only once, and owns up after the game', () => {
    const g = game({ decoy: true });
    const target = board.ids.find((id) => id !== g.mrx.station && !Object.values(g.detectives).some((d) => d.station === id))!;
    expect(toMrXPrivate(g).decoyAvailable).toBe(true);
    const planted = applyDecoy(g, board, 'x', target);
    expect(planted.result.ok).toBe(true);
    expect(applyDecoy(planted.state, board, 'x', target).result.ok).toBe(false);
    const moved = mrxFirstMove(planted.state);
    const pub = toPublic(moved);
    expect(pub.mrx.sighting).toEqual({ round: 1, station: target });
    expect(pub.mrx.decoyUsed).toBeNull();
    expect(toMrXPrivate(moved).decoyAvailable).toBe(false);
    const done = playOut(moved);
    if (done.phase === 'finished') expect(toPublic(done).mrx.decoyUsed).toEqual({ round: 1, station: target });
  });

  it('is refused when the rule is off or a detective is there', () => {
    const off = game();
    expect(applyDecoy(off, board, 'x', 1).result.ok).toBe(false);
    const on = game({ decoy: true });
    expect(applyDecoy(on, board, 'x', on.detectives.d1.station).result.ok).toBe(false);
  });
});

describe('game variety: junior mode', () => {
  it('keeps everyone inside a smaller area', () => {
    const zone = juniorZone(board);
    expect(zone.length).toBeGreaterThanOrEqual(40);
    expect(zone.length).toBeLessThan(board.ids.length);
    const g = createGame({ rules: juniorRules(defaultRules()), mrxPlayerId: 'x', detectiveIds: ['d1', 'd2', 'd3'], board, random: seeded(3), now: 1000 });
    expect(g.rules.rounds).toBe(12);
    expect(zone).toContain(g.mrx.station);
    for (const d of Object.values(g.detectives)) expect(zone).toContain(d.station);
    const done = playOut(g);
    for (const e of done.events) if (e.type === 'detective_moved') expect(zone).toContain(e.to);
    expect(zone).toContain(done.mrx.station);
  });
});
