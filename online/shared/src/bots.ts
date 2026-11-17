import type { Board } from './board';
import { canUseDoubleMove, legalMoves, toPublic, type EngineState } from './engine';
import type { BotLevel, MoveOption, PublicGameState, Ticket, Transport } from './types';

/**
 * Computer players. Both sides play fair: detectives reason only from what a human could see
 * (the public travel log), and Mr. X only from the board and the detectives' positions.
 */
export interface BotChoice {
  to: number;
  ticket: Ticket;
}
type Rnd = () => number;

/** Walking distance from one station to all others, without ferries (detectives cannot use them). */
function distances(board: Board, src: number): Map<number, number> {
  const d = new Map<number, number>([[src, 0]]);
  const q = [src];
  for (let i = 0; i < q.length; i++) {
    for (const n of board.neighbours(q[i])) {
      if (n.transport === 'ferry' || d.has(n.to)) continue;
      d.set(n.to, d.get(q[i])! + 1);
      q.push(n.to);
    }
  }
  return d;
}

const TICKET_TRANSPORTS: Record<Ticket, Transport[]> = {
  taxi: ['taxi'],
  bus: ['bus'],
  underground: ['underground'],
  black: ['taxi', 'bus', 'underground', 'ferry'],
  double: ['taxi', 'bus', 'underground', 'ferry'],
};

/**
 * Where Mr. X could be right now, using only public information: the tickets he has shown and the
 * stations the detectives were told he left on reveal rounds.
 */
export function possibleStations(state: EngineState, board: Board): Set<number> {
  return possibleFromPublic(toPublic(state), state.rules.mrxStartStations, board);
}

/** The same deduction from what everyone can see. Detectives' phones use this for their "where could he be" view. */
export function possibleFromPublic(pub: PublicGameState, startList: number[], board: Board): Set<number> {
  const log = pub.mrx.log;
  // The rules (public) list where Mr. X may start, so that is the first guess.
  const starts = startList.filter((id) => board.has(id));
  let set = new Set<number>(starts.length ? starts : board.ids);
  for (const e of log) {
    if (e.revealed && typeof e.from === 'number') set = new Set([e.from]);
    const allowed = TICKET_TRANSPORTS[e.ticket] ?? TICKET_TRANSPORTS.black;
    const next = new Set<number>();
    for (const s of set) for (const n of board.neighbours(s)) if (allowed.includes(n.transport)) next.add(n.to);
    set = next;
  }
  // He cannot be standing on a detective.
  for (const id of pub.detectiveOrder) set.delete(pub.detectives[id].station);
  return set.size ? set : new Set(board.ids);
}

const DETECTIVE_TICKET_COST: Partial<Record<Ticket, number>> = { taxi: 0, bus: 0.12, underground: 0.3 };

export function chooseDetectiveMove(state: EngineState, board: Board, playerId: string, rnd: Rnd = Math.random, level: BotLevel = 'normal'): BotChoice | null {
  const moves = legalMoves(state, board, playerId);
  if (!moves.length) return null;
  // Easy detectives sometimes just wander: a random legal move, with the cheapest ticket that works.
  if (level === 'easy' && rnd() < 0.5) {
    const m = moves[Math.floor(rnd() * moves.length)];
    const ticket = m.tickets.find((t) => TICKET_TRANSPORTS[t].length === 1 && TICKET_TRANSPORTS[t][0] === m.transport) ?? m.tickets[0];
    return { to: m.to, ticket };
  }
  const noise = level === 'easy' ? 1.4 : level === 'hard' ? 0.02 : 0.25;
  const spread = level === 'hard' ? 1.7 : level === 'easy' ? 0.3 : 1;
  const sampleCap = level === 'hard' ? 220 : 90;
  const me = state.detectives[playerId];
  const possible = [...possibleStations(state, board)];
  const sample = possible.length > sampleCap ? possible.filter((_, i) => i % Math.ceil(possible.length / sampleCap) === 0) : possible;
  const others = state.detectiveOrder.filter((id) => id !== playerId).map((id) => state.detectives[id].station);
  const cache = new Map<number, Map<number, number>>();
  let best: { score: number; choice: BotChoice } | null = null;

  for (const m of moves) {
    let d = cache.get(m.to);
    if (!d) cache.set(m.to, (d = distances(board, m.to)));
    let sum = 0;
    for (const s of sample) sum += Math.min(d.get(s) ?? 9, 9);
    let score = sum / sample.length;
    if (possible.includes(m.to)) score -= Math.min(level === 'hard' ? 4 : 2.5, (level === 'hard' ? 20 : 12) / possible.length);
    // Spread out: do not pile onto the same area as a teammate.
    for (const o of others) {
      const dd = d.get(o) ?? 9;
      if (dd <= 1) score += 1.2 * spread;
      else if (dd === 2) score += 0.5 * spread;
    }
    const ticket = m.tickets.find((t) => TICKET_TRANSPORTS[t].length === 1 && TICKET_TRANSPORTS[t][0] === m.transport) ?? m.tickets[0];
    score += (DETECTIVE_TICKET_COST[ticket] ?? 0) + Math.max(0, 1 - me.tickets[ticket] / 5) * 0.1;
    score += rnd() * noise;
    if (!best || score < best.score) best = { score, choice: { to: m.to, ticket } };
  }
  return best?.choice ?? null;
}

export interface MrXPlan {
  move: BotChoice;
  /** Play a double move first (he is under pressure and has one to spend). */
  wantDouble: boolean;
}

export function chooseMrXMove(state: EngineState, board: Board, rnd: Rnd = Math.random, level: BotLevel = 'normal'): MrXPlan | null {
  const moves = legalMoves(state, board, state.mrxPlayerId);
  if (!moves.length) return null;
  const dets = state.detectiveOrder.map((id) => state.detectives[id].station);
  const fromDet = dets.map((d) => distances(board, d));
  const gapAt = (st: number) => Math.min(...fromDet.map((m) => m.get(st) ?? 9));
  const tickets = state.mrx.tickets;
  let best: { score: number; move: MoveOption } | null = null;
  const noise = level === 'easy' ? 4 : level === 'hard' ? 0.1 : 0.6;
  // Hard Mr. X also looks one step ahead: how many exits from there are not next to a detective?
  const safeExits = (st: number) => (level === 'hard' ? board.neighbours(st).filter((n) => n.transport !== 'ferry' && gapAt(n.to) >= 2).length : 0);

  for (const m of moves) {
    const ds = fromDet.map((m2) => m2.get(m.to) ?? 9);
    const dmin = Math.min(...ds);
    const avg = ds.reduce((a, b) => a + b, 0) / ds.length;
    const mobility = board.neighbours(m.to).filter((n) => n.transport !== 'ferry').length;
    const score = 3 * Math.min(dmin, 6) + avg * 0.7 + mobility * 0.25 - (dmin <= 1 ? 10 : dmin === 2 ? 3 : 0) + safeExits(m.to) * 0.9 + rnd() * noise;
    if (!best || score > best.score) best = { score, move: m };
  }
  if (!best) return null;

  const dest = best.move;
  const gapAfter = gapAt(dest.to);
  const plain = dest.tickets.filter((t) => t !== 'black' && t !== 'double');
  let ticket: Ticket;
  if (plain.length === 0) ticket = 'black';
  else if (dest.tickets.includes('black') && tickets.black > 0 && gapAfter <= 2) ticket = 'black';
  else ticket = [...plain].sort((a, b) => tickets[b] - tickets[a])[0];

  const wantDouble = canUseDoubleMove(state) && !state.mrx.doubleMoveInProgress && gapAt(state.mrx.station) <= (level === 'hard' ? 3 : level === 'easy' ? 0 : 2);
  return { move: { to: dest.to, ticket }, wantDouble };
}
