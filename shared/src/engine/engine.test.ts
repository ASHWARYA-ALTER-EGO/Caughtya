import { describe, expect, it } from 'vitest';
import { board } from '../board';
import {
  applyDoubleMove,
  applyMove,
  applyTimerExpiry,
  setPaused,
  canUseDoubleMove,
  createGame,
  defaultRules,
  legalMoves,
  skipTurn,
  toMrXPrivate,
  toPublic,
  type EngineState,
} from './index';
import type { Ticket } from '../types';

const D = ['d1', 'd2', 'd3', 'd4', 'd5'];

function seeded(seed = 7) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

function newGame(overrides: Partial<ReturnType<typeof defaultRules>> = {}, detectives = D) {
  return createGame({ rules: { ...defaultRules(), ...overrides }, mrxPlayerId: 'x', detectiveIds: detectives, board, random: seeded(), now: 1000 });
}

/** Play the active player's first legal move, preferring a given ticket. */
function autoMove(state: EngineState, prefer?: Ticket): EngineState {
  const pid = state.activePlayerId!;
  const moves = legalMoves(state, board, pid);
  expect(moves.length).toBeGreaterThan(0);
  const m = moves.find((o) => prefer && o.tickets.includes(prefer)) ?? moves[0];
  const ticket = prefer && m.tickets.includes(prefer) ? prefer : m.tickets[0];
  const r = applyMove(state, board, pid, m.to, ticket, 2000);
  expect(r.result.ok).toBe(true);
  return r.state;
}

describe('board data', () => {
  it('has 199 stations and 468 links', () => {
    expect(board.data.stations).toHaveLength(199);
    expect(board.data.links).toHaveLength(468);
  });
  it('every station has at least one taxi link and links are symmetric', () => {
    for (const id of board.ids) {
      const n = board.neighbours(id);
      expect(n.some((x) => x.transport === 'taxi')).toBe(true);
      for (const x of n) expect(board.hasLink(x.to, id, x.transport)).toBe(true);
    }
  });
  it('matches well-known links', () => {
    expect(board.hasLink(1, 46, 'underground')).toBe(true);
    expect(board.hasLink(108, 115, 'ferry')).toBe(true);
    expect(board.hasLink(1, 8, 'taxi')).toBe(true);
    expect(board.hasLink(32, 43, 'taxi')).toBe(false);
  });
});

describe('game setup', () => {
  it('deals distinct start stations and opens on round 1 with Mr. X to move', () => {
    const g = newGame();
    const stations = Object.values(g.detectives).map((d) => d.station);
    expect(new Set(stations).size).toBe(5);
    expect(stations).not.toContain(g.mrx.station);
    expect(g.round).toBe(1);
    expect(g.turn).toBe('mrx');
    expect(g.activePlayerId).toBe('x');
    expect(g.mrx.tickets).toEqual({ taxi: 4, bus: 3, underground: 3, black: 5, double: 2 });
    const three = newGame({}, ['d1', 'd2', 'd3']);
    expect(three.mrx.tickets.black).toBe(3);
    expect(newGame({ blackTicketsPerDetective: false }, ['d1', 'd2']).mrx.tickets.black).toBe(5);
    expect(g.detectives.d1.tickets).toEqual({ taxi: 10, bus: 8, underground: 4, black: 0, double: 0 });
  });
});

describe('movement validation', () => {
  it('rejects moves out of turn', () => {
    const g = newGame();
    const r = applyMove(g, board, 'd1', board.neighbours(g.detectives.d1.station)[0].to, 'taxi');
    expect(r.result).toEqual({ ok: false, error: 'It is not your turn' });
    expect(r.state).toBe(g);
  });
  it('rejects a move along a non-existent link', () => {
    const g = newGame();
    const far = board.ids.find((id) => !board.neighbours(g.mrx.station).some((n) => n.to === id))!;
    expect(applyMove(g, board, 'x', far, 'taxi').result.ok).toBe(false);
  });
  it('rejects a ticket the player does not hold', () => {
    const g = newGame({ mrxTickets: { taxi: 0, bus: 0, underground: 0, black: 2, double: 0 } });
    const taxiLink = board.neighbours(g.mrx.station).find((n) => n.transport === 'taxi')!;
    expect(applyMove(g, board, 'x', taxiLink.to, 'taxi').result.ok).toBe(false);
    expect(applyMove(g, board, 'x', taxiLink.to, 'black').result.ok).toBe(true);
  });
  it('detectives cannot ride the ferry or enter another detective', () => {
    const g = newGame();
    for (const id of D) {
      const moves = legalMoves(g, board, id);
      expect(moves.every((m) => m.transport !== 'ferry')).toBe(true);
      const others = D.filter((o) => o !== id).map((o) => g.detectives[o].station);
      expect(moves.every((m) => !others.includes(m.to))).toBe(true);
    }
  });
  it('Mr. X cannot stop on a detective by default', () => {
    const g = newGame();
    const occupied = Object.values(g.detectives).map((d) => d.station);
    expect(legalMoves(g, board, 'x').every((m) => !occupied.includes(m.to))).toBe(true);
  });
});

describe('ticket flow', () => {
  it('consumes the ticket and hands detective tickets to Mr. X', () => {
    let g = newGame();
    g = autoMove(g, 'taxi'); // Mr. X
    expect(g.mrx.tickets.taxi).toBe(3);
    expect(g.turn).toBe('detectives');
    const active = g.activePlayerId!;
    const before = g.detectives[active].tickets.taxi;
    g = autoMove(g, 'taxi');
    expect(g.detectives[active].tickets.taxi).toBe(before - 1);
    expect(g.mrx.tickets.taxi).toBe(4);
  });
  it('a detective with no tickets is skipped; all stuck ends in a Mr. X win', () => {
    let g = newGame({ detectiveTickets: { taxi: 0, bus: 0, underground: 0, black: 0, double: 0 } });
    g = autoMove(g);
    expect(g.phase).toBe('finished');
    expect(g.winner).toBe('mrx');
  });
});

describe('turn order and rounds', () => {
  it('cycles Mr. X then every detective in order, then increments the round', () => {
    let g = newGame();
    g = autoMove(g);
    const seen: string[] = [];
    while (g.turn === 'detectives') {
      seen.push(g.activePlayerId!);
      g = autoMove(g);
    }
    expect(seen).toEqual(D);
    expect(g.round).toBe(2);
    expect(g.activePlayerId).toBe('x');
  });
  it('host can skip a detective turn but not Mr. X', () => {
    let g = newGame();
    expect(skipTurn(g, board, true).result.ok).toBe(false);
    g = autoMove(g);
    const r = skipTurn(g, board, true);
    expect(r.result.ok).toBe(true);
    expect(r.state.movedThisRound).toContain('d1');
    expect(r.state.activePlayerId).toBe('d2');
  });
});

describe('hidden information and reveals', () => {
  it('public state never contains the secret station before a reveal', () => {
    let g = newGame();
    g = autoMove(g, 'taxi');
    const pub = toPublic(g);
    expect(JSON.stringify(pub)).not.toContain('"station":' + g.mrx.station + ',"revealed":false');
    expect(pub.mrx.log[0].station).toBeUndefined();
    expect(pub.mrx.log[0].ticket).toBe('taxi');
    expect(pub.mrx.tickets).toBeNull();
    expect(pub.mrx.finalStation).toBeNull();
    expect(toMrXPrivate(g).station).toBe(g.mrx.station);
  });
  it('reveals on scheduled rounds only', () => {
    let g = newGame();
    for (let round = 1; round <= 3; round++) {
      g = autoMove(g); // Mr. X
      while (g.turn === 'detectives' && g.phase === 'playing') g = autoMove(g);
      if (g.phase !== 'playing') return; // an early capture is a legal outcome of auto play
    }
    const pub = toPublic(g);
    expect(pub.mrx.log.map((e) => e.revealed)).toEqual([false, false, true]);
    expect(pub.mrx.lastRevealed?.round).toBe(3);
    // The reveal discloses where Mr. X WAS before the round-3 move (= destination of move 2), never the new station.
    expect(pub.mrx.log[2].station).toBeUndefined();
    expect(pub.mrx.log[2].from).toBe(g.mrx.log[1].station);
    expect(pub.mrx.lastRevealed?.station).toBe(g.mrx.log[1].station);
    expect(pub.mrx.lastRevealed?.station).not.toBe(g.mrx.station);
    expect(JSON.stringify(pub.mrx)).not.toContain('"station":' + g.mrx.station);
    expect(toMrXPrivate(g).station).toBe(g.mrx.log[2].station);
    expect(toMrXPrivate(g).nextReveal).toBe(8);
  });
  it('consecutive reveals each disclose the previous station; private history stays complete', () => {
    let g = newGame({ rounds: 6, revealRounds: [2, 3, 4] });
    for (let round = 1; round <= 4 && g.phase === 'playing'; round++) {
      g = autoMove(g);
      while (g.turn === 'detectives' && g.phase === 'playing') g = autoMove(g);
    }
    if (g.phase !== 'playing') return;
    const pub = toPublic(g);
    for (const r of [2, 3, 4]) {
      const e = pub.mrx.log[r - 1];
      expect(e.revealed).toBe(true);
      expect(e.from).toBe(g.mrx.log[r - 2].station);
      expect(e.station).toBeUndefined();
    }
    const reveals = pub.events.filter((e) => e.type === 'mrx_revealed') as Array<{ station: number }>;
    expect(reveals.map((e) => e.station)).toEqual([g.mrx.log[0].station, g.mrx.log[1].station, g.mrx.log[2].station]);
    expect(toMrXPrivate(g).log.map((e) => e.station)).toEqual(g.mrx.log.map((e) => e.station));
    expect(toMrXPrivate(g).log).toHaveLength(4);
  });
  it('black ticket hides the transport in the public log', () => {
    let g = newGame();
    g = autoMove(g, 'black');
    expect(toPublic(g).mrx.log[0].ticket).toBe('black');
  });
});

describe('double move', () => {
  it('grants two consecutive Mr. X moves across two log slots', () => {
    let g = newGame();
    expect(canUseDoubleMove(g)).toBe(true);
    const r = applyDoubleMove(g, 'x');
    expect(r.result.ok).toBe(true);
    g = r.state;
    expect(g.mrx.tickets.double).toBe(1);
    g = autoMove(g);
    expect(g.turn).toBe('mrx');
    expect(g.round).toBe(2);
    expect(canUseDoubleMove(g)).toBe(false);
    g = autoMove(g);
    expect(g.turn).toBe('detectives');
    expect(g.mrx.log.map((e) => e.round)).toEqual([1, 2]);
  });
  it('is not allowed on the final round', () => {
    const g = newGame({ rounds: 1, revealRounds: [1] });
    expect(canUseDoubleMove(g)).toBe(false);
  });
});

describe('victory conditions', () => {
  it('detectives win by moving onto Mr. X', () => {
    let g = newGame({ mrxCannotEnterDetectiveStation: true });
    g = autoMove(g);
    // Place the active detective adjacent to Mr. X by taxi for a deterministic capture.
    const active = g.activePlayerId!;
    const link = board.neighbours(g.mrx.station).find((n) => n.transport === 'taxi')!;
    const forced = structuredClone(g);
    forced.detectives[active].station = link.to;
    const r = applyMove(forced, board, active, g.mrx.station, 'taxi');
    expect(r.result.ok).toBe(true);
    expect(r.state.phase).toBe('finished');
    expect(r.state.winner).toBe('detectives');
    expect(toPublic(r.state).mrx.finalStation).toBe(g.mrx.station);
    expect(toPublic(r.state).mrx.log.every((e) => typeof e.station === 'number')).toBe(true);
  });
  it('Mr. X wins after the last round', () => {
    let g = newGame({ rounds: 2, revealRounds: [] });
    let guard = 0;
    while (g.phase === 'playing' && guard++ < 50) g = autoMove(g);
    expect(g.phase).toBe('finished');
    if (g.winner === 'mrx') expect(g.winReason).toMatch(/completed all 2 moves/);
  });
  it('Mr. X with no legal move loses', () => {
    const g = newGame({ mrxTickets: { taxi: 0, bus: 0, underground: 0, black: 0, double: 0 }, blackTicketsPerDetective: false });
    expect(g.phase).toBe('finished');
    expect(g.winner).toBe('detectives');
  });
});

describe('turn timer', () => {
  const timed = (over: Partial<ReturnType<typeof defaultRules>['timer']>) =>
    newGame({ timer: { enabled: true, detectiveSeconds: 30, mrxSeconds: 45, doubleMoveSeconds: 60, warningSeconds: 10, onExpire: 'pause', graceSeconds: 15, ...over } });
  it('exposes a deadline from the turn start and the configured limit', () => {
    const g = timed({});
    expect(toPublic(g).turnDeadline).toBe(1000 + 45_000);
    const d = autoMove(g); // detectives' turn, started at now=2000 inside autoMove
    expect(toPublic(d).turnDeadline).toBe(2000 + 30_000);
    expect(toPublic(timed({ enabled: false })).turnDeadline).toBeNull();
    expect(toPublic(newGame()).turnDeadline).not.toBeNull(); // timer is on by default
  });
  it('does nothing before the deadline and pauses on expiry when configured', () => {
    const g = autoMove(timed({ onExpire: 'pause' }));
    expect(applyTimerExpiry(g, board, 2000 + 29_000)).toBe(g);
    const p = applyTimerExpiry(g, board, 2000 + 31_000);
    expect(p.phase).toBe('paused');
    expect(p.events.at(-1)).toMatchObject({ type: 'timer_expired', action: 'pause' });
  });
  it('ends a detective turn on expiry when configured, but never skips Mr. X', () => {
    const g = autoMove(timed({ onExpire: 'end_turn' }));
    const first = g.activePlayerId;
    const n = applyTimerExpiry(g, board, 2000 + 31_000);
    expect(n.activePlayerId).not.toBe(first);
    expect(n.events.some((e) => e.type === 'timer_expired')).toBe(true);
    const x = timed({ onExpire: 'end_turn' });
    const px = applyTimerExpiry(x, board, 1000 + 46_000);
    expect(px.phase).toBe('paused');
    expect(px.mrx.log).toHaveLength(0);
  });
  it('grants one grace period, then falls back to pausing', () => {
    const g = autoMove(timed({ onExpire: 'grace', graceSeconds: 15 }));
    const gr = applyTimerExpiry(g, board, 2000 + 31_000);
    expect(gr.graceUsed).toBe(true);
    expect(toPublic(gr).turnDeadline).toBe(2000 + 45_000);
    expect(applyTimerExpiry(gr, board, 2000 + 40_000)).toBe(gr);
    expect(applyTimerExpiry(gr, board, 2000 + 46_000).phase).toBe('paused');
  });
  it('pausing stops the clock and resuming starts the turn with a fresh clock', () => {
    const g = autoMove(timed({}));
    const p = setPaused(g, true, 2000 + 10_000);
    expect(toPublic(p).turnDeadline).toBeNull();
    const r = setPaused(p, false, 2000 + 20_000);
    // A full turn from the moment of resuming, so a turn that timed out can never resume straight into "time is up".
    expect(toPublic(r).turnDeadline).toBe(2000 + 20_000 + 30_000);
  });
});

describe('full random games', () => {
  it('always terminate with a winner and a consistent log', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const rnd = seeded(seed);
      let g = createGame({ rules: defaultRules(), mrxPlayerId: 'x', detectiveIds: D, board, random: rnd, now: 0 });
      let guard = 0;
      while (g.phase === 'playing' && guard++ < 2000) {
        const pid = g.activePlayerId!;
        if (pid === 'x' && canUseDoubleMove(g) && rnd() < 0.1) {
          g = applyDoubleMove(g, 'x').state;
          continue;
        }
        const moves = legalMoves(g, board, pid);
        const m = moves[Math.floor(rnd() * moves.length)];
        const t = m.tickets[Math.floor(rnd() * m.tickets.length)];
        const r = applyMove(g, board, pid, m.to, t);
        expect(r.result.ok).toBe(true);
        g = r.state;
      }
      expect(g.phase).toBe('finished');
      expect(g.winner).not.toBeNull();
      const rounds = g.mrx.log.map((e) => e.round);
      expect(rounds).toEqual(rounds.map((_, i) => i + 1));
      expect(g.mrx.log.length).toBeLessThanOrEqual(24);
    }
  });
});
