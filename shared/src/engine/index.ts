import type { Board } from '../board';
import type {
  GameEvent,
  MoveOption,
  MoveResult,
  MrXLogEntry,
  MrXPrivateState,
  Phase,
  PublicGameState,
  Role,
  Turn,
  Rules,
  Ticket,
  TicketSet,
  TimerRules,
  Transport,
  TwistKind,
  Winner,
} from '../types';

/** Full, authoritative state. Contains Mr. X's secret station: never ship this to clients. */
export interface EngineState {
  version: number;
  phase: Phase;
  round: number;
  turn: Turn;
  activePlayerId: string | null;
  mrxPlayerId: string;
  detectiveOrder: string[];
  movedThisRound: string[];
  detectives: Record<string, DetectiveState>;
  mrx: MrXState;
  rules: Rules;
  winner: Winner | null;
  winReason: string | null;
  events: GameEvent[];
  startedAt: number | null;
  turnStartedAt: number | null;
  pausedAt: number | null;
  /** Grace already granted for the current turn. */
  graceUsed: boolean;
  /** Fixed per game, so twists and witness reports replay identically after an undo. */
  seed?: number;
  /** The twist in force (only for twist.round). */
  twist?: { round: number; kind: TwistKind } | null;
  /** Junior mode: the stations in play. */
  zone?: number[] | null;
}

export interface DetectiveState {
  playerId: string;
  station: number;
  tickets: TicketSet;
  stuck: boolean;
}

export interface MrXState {
  station: number;
  tickets: TicketSet;
  log: Array<Required<MrXLogEntry>>;
  /** True from the double-move declaration until the second move is made. */
  doubleMoveInProgress: boolean;
  /** 0 = no double move pending, 1 = first move pending, 2 = second move pending. */
  doubleStep: 0 | 1 | 2;
  /** Witness report for one round (true, or the decoy). */
  sighting?: { round: number; station: number } | null;
  /** Decoy chosen for his next move, waiting to be shown. */
  decoyPending?: number | null;
  /** The decoy he planted this game (one per game). */
  decoy?: { round: number; station: number } | null;
}

/** Official Ravensburger start cards. */
export const OFFICIAL_MRX_STARTS = [35, 45, 51, 71, 78, 104, 106, 127, 132, 146, 166, 170, 172];
export const OFFICIAL_DETECTIVE_STARTS = [13, 26, 29, 34, 50, 53, 91, 94, 103, 112, 117, 132, 138, 141, 155, 174, 197, 198];

export function defaultRules(): Rules {
  return {
    rounds: 24,
    revealRounds: [3, 8, 13, 18, 24],
    detectiveTickets: { taxi: 10, bus: 8, underground: 4, black: 0, double: 0 },
    mrxTickets: { taxi: 4, bus: 3, underground: 3, black: 5, double: 2 },
    blackTicketsPerDetective: true,
    detectiveTicketsToMrX: true,
    showDetectiveTickets: true,
    mrxCannotEnterDetectiveStation: true,
    showMrXTicketType: true,
    mrxStartStations: [...OFFICIAL_MRX_STARTS],
    detectiveStartStations: [...OFFICIAL_DETECTIVE_STARTS],
    timer: { enabled: true, detectiveSeconds: 45, mrxSeconds: 45, doubleMoveSeconds: 45, warningSeconds: 15, onExpire: 'end_turn', graceSeconds: 15 },
    variety: { twists: false, decoy: false, junior: false },
  };
}

/** Junior mode settings: a short game with Mr. X shown often and plenty of tickets. */
export function juniorRules(base: Rules): Rules {
  return {
    ...base,
    rounds: 12,
    revealRounds: [2, 4, 6, 8, 10, 12],
    detectiveTickets: { taxi: 14, bus: 10, underground: 5, black: 0, double: 0 },
    mrxTickets: { taxi: 6, bus: 4, underground: 2, black: 2, double: 1 },
    blackTicketsPerDetective: false,
    timer: { ...base.timer, enabled: false },
    variety: { ...base.variety, junior: true },
  };
}

const TWIST_KINDS: TwistKind[] = ['tube_strike', 'rush_hour', 'taxi_rank', 'fog', 'spotlight'];

/** A number in [0,1) fixed by the game's seed and a round, so undo and replays agree. */
function roll(state: EngineState, round: number, salt: number): number {
  let h = ((state.seed ?? 7) ^ Math.imul(round + 1, 2654435761) ^ Math.imul(salt + 3, 40503)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 2246822507) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function activeTwist(state: EngineState): TwistKind | null {
  return state.twist && state.twist.round === state.round ? state.twist.kind : null;
}

/** Junior mode play area: the stations within a few taxi hops of the middle of the map. */
export function juniorZone(board: Board): number[] {
  const all = board.data.stations;
  const mid = all.reduce((best, s) => ((s.nx - 0.5) ** 2 + (s.ny - 0.5) ** 2 < (best.nx - 0.5) ** 2 + (best.ny - 0.5) ** 2 ? s : best), all[0]);
  for (let depth = 5; depth < 12; depth++) {
    const seen = new Map<number, number>([[mid.id, 0]]);
    const q = [mid.id];
    for (let i = 0; i < q.length; i++) {
      const d = seen.get(q[i])!;
      if (d >= depth) continue;
      for (const n of board.neighbours(q[i])) {
        if (n.transport !== 'taxi' || seen.has(n.to)) continue;
        seen.set(n.to, d + 1);
        q.push(n.to);
      }
    }
    if (seen.size >= Math.min(70, all.length)) return [...seen.keys()].sort((a, b) => a - b);
  }
  return all.map((s) => s.id);
}

export function validateTimer(t: TimerRules): string | null {
  if (!t || typeof t !== 'object') return 'Bad timer settings';
  for (const k of ['detectiveSeconds', 'mrxSeconds', 'doubleMoveSeconds', 'warningSeconds', 'graceSeconds'] as const) {
    const v = t[k];
    if (!Number.isInteger(v) || v < 0 || v > 3600) return 'Timer values must be whole seconds up to 3600';
  }
  if (t.enabled && (t.detectiveSeconds < 5 || t.mrxSeconds < 5)) return 'Turn time must be at least 5 seconds';
  if (!['end_turn', 'grace', 'pause'].includes(t.onExpire)) return 'Unknown timer expiry action';
  return null;
}

/** Seconds allowed for the current turn, or null when the timer is off. */
export function turnLimitSeconds(state: EngineState): number | null {
  const t = state.rules.timer;
  if (!t?.enabled) return null;
  if (state.turn === 'mrx') return state.mrx.doubleMoveInProgress && t.doubleMoveSeconds > 0 ? t.doubleMoveSeconds : t.mrxSeconds;
  return t.detectiveSeconds;
}

/** Absolute deadline for the current turn (server time), or null. */
export function turnDeadline(state: EngineState): number | null {
  const limit = turnLimitSeconds(state);
  if (limit === null || state.phase !== 'playing' || !state.turnStartedAt) return null;
  return state.turnStartedAt + (limit + (state.graceUsed ? state.rules.timer.graceSeconds : 0)) * 1000;
}

/** Apply the configured expiry action if the current turn has run out. Returns the input when nothing changed. */
export function applyTimerExpiry(input: EngineState, board: Board, now: number = Date.now()): EngineState {
  const deadline = turnDeadline(input);
  if (deadline === null || now < deadline || !input.activePlayerId) return input;
  const t = input.rules.timer;
  const playerId = input.activePlayerId;
  if (t.onExpire === 'grace' && !input.graceUsed && t.graceSeconds > 0) {
    const state = clone(input);
    state.version += 1;
    state.graceUsed = true;
    pushEvent(state, { type: 'timer_grace', at: now, round: state.round, playerId, seconds: t.graceSeconds });
    return state;
  }
  if (t.onExpire === 'end_turn' && input.turn === 'detectives') {
    const r = skipTurn(input, board, false, now);
    if (r.result.ok) {
      r.state.events.splice(r.state.events.length - 1, 0, { type: 'timer_expired', at: now, round: input.round, playerId, action: 'end_turn' });
      return r.state;
    }
  }
  // Mr. X can never be skipped, and 'pause' asks the host to decide.
  const state = setPaused(input, true, now);
  if (state === input) return input;
  pushEvent(state, { type: 'timer_expired', at: now, round: state.round, playerId, action: 'pause' });
  return state;
}

export const TICKETS: Ticket[] = ['taxi', 'bus', 'underground', 'black', 'double'];
export const TRANSPORTS: Transport[] = ['taxi', 'bus', 'underground', 'ferry'];

export function validateRules(r: Rules): string | null {
  if (!Number.isInteger(r.rounds) || r.rounds < 1 || r.rounds > 60) return 'Rounds must be between 1 and 60';
  if (!Array.isArray(r.revealRounds) || r.revealRounds.some((x) => !Number.isInteger(x) || x < 1 || x > r.rounds))
    return 'Reveal rounds must be within the round count';
  for (const set of [r.detectiveTickets, r.mrxTickets]) {
    for (const t of TICKETS) {
      const v = set?.[t];
      if (!Number.isInteger(v) || v < 0 || v > 99) return 'Ticket count for ' + t + ' must be 0-99';
    }
  }
  if (!Array.isArray(r.mrxStartStations) || r.mrxStartStations.length < 1) return 'Need at least one Mr. X start station';
  if (!Array.isArray(r.detectiveStartStations) || r.detectiveStartStations.length < 1) return 'Need at least one detective start station';
  const terr = validateTimer(r.timer);
  if (terr) return terr;
  if (!r.variety || typeof r.variety !== 'object' || !['twists', 'decoy', 'junior'].every((k) => typeof (r.variety as unknown as Record<string, unknown>)[k] === 'boolean'))
    return 'Bad game variety settings';
  return null;
}

function clone<T>(x: T): T {
  return structuredClone(x);
}

function pick<T>(arr: T[], random: () => number): T {
  return arr[Math.floor(random() * arr.length)];
}

export interface CreateGameOptions {
  rules: Rules;
  mrxPlayerId: string;
  detectiveIds: string[];
  board: Board;
  random?: () => number;
  now?: number;
}

/** Deal start positions and open the game on round 1 with Mr. X to move. */
export function createGame(opts: CreateGameOptions): EngineState {
  const { rules, mrxPlayerId, detectiveIds, board } = opts;
  const random = opts.random ?? Math.random;
  const now = opts.now ?? Date.now();
  if (detectiveIds.length < 1) throw new Error('At least one detective is required');
  const err = validateRules(rules);
  if (err) throw new Error(err);

  const zone = rules.variety?.junior ? juniorZone(board) : null;
  const inZone = (s: number) => !zone || zone.includes(s);
  let detectivePool = rules.detectiveStartStations.filter((s) => board.has(s) && inZone(s));
  let mrxPool = rules.mrxStartStations.filter((s) => board.has(s) && inZone(s));
  if (zone) {
    // The start cards may miss the small area: deal from the area itself, keeping Mr. X a little apart.
    if (detectivePool.length < detectiveIds.length + 2) detectivePool = zone.filter((s) => s % 3 === 0);
    if (detectivePool.length < detectiveIds.length) detectivePool = [...zone];
    if (mrxPool.length < 2) mrxPool = zone.filter((s) => s % 3 === 1);
    if (!mrxPool.length) mrxPool = [...zone];
  }
  if (detectivePool.length < detectiveIds.length) throw new Error('Not enough detective start stations for this many detectives');
  if (mrxPool.length === 0) throw new Error('No valid Mr. X start stations');

  const detectives: Record<string, DetectiveState> = {};
  const used = new Set<number>();
  for (const id of detectiveIds) {
    let s = pick(detectivePool, random);
    while (used.has(s)) s = pick(detectivePool, random);
    used.add(s);
    detectives[id] = { playerId: id, station: s, tickets: { ...rules.detectiveTickets }, stuck: false };
  }
  const freeMrx = mrxPool.filter((s) => !used.has(s));
  const mrxStation = pick(freeMrx.length ? freeMrx : mrxPool, random);

  const state: EngineState = {
    version: 1,
    phase: 'playing',
    round: 1,
    turn: 'mrx',
    activePlayerId: mrxPlayerId,
    mrxPlayerId,
    detectiveOrder: [...detectiveIds],
    movedThisRound: [],
    detectives,
    mrx: {
      station: mrxStation,
      tickets: { ...rules.mrxTickets, black: rules.blackTicketsPerDetective ? detectiveIds.length : rules.mrxTickets.black },
      log: [],
      doubleMoveInProgress: false,
      doubleStep: 0,
    },
    rules: clone(rules),
    winner: null,
    winReason: null,
    events: [{ type: 'game_started', at: now }],
    startedAt: now,
    turnStartedAt: now,
    pausedAt: null,
    graceUsed: false,
    seed: Math.floor(random() * 2 ** 31),
    twist: null,
    zone,
  };
  return checkMrXCornered(state, board, now);
}

function occupiedByDetective(state: EngineState, station: number): boolean {
  return Object.values(state.detectives).some((d) => d.station === station);
}

/** Legal moves for a player, given tickets, links and occupancy. Detectives never ride the ferry. */
export function legalMoves(state: EngineState, board: Board, playerId: string): MoveOption[] {
  if (playerId === state.mrxPlayerId) return mrxMoves(state, board);
  const d = state.detectives[playerId];
  if (!d) return [];
  const out: MoveOption[] = [];
  for (const n of board.neighbours(d.station)) {
    if (n.transport === 'ferry') continue;
    if (!linkOpen(state, n.transport, n.to)) continue;
    const cost = rideCost(state, n.transport, true);
    if (d.tickets[n.transport] < Math.max(1, cost)) continue;
    if (occupiedByDetective(state, n.to)) continue;
    out.push({ to: n.to, transport: n.transport, tickets: [n.transport], ...(cost !== 1 ? { cost } : {}) });
  }
  return out;
}

/** Twists and junior mode can close links for this round. */
function linkOpen(state: EngineState, transport: Transport, to: number): boolean {
  if (state.zone && !state.zone.includes(to)) return false;
  if (activeTwist(state) === 'tube_strike' && transport === 'underground') return false;
  return true;
}

/** Tickets a ride takes this round: rush hour buses cost two, free taxis cost nothing for detectives. */
export function rideCost(state: EngineState, ticket: Ticket | Transport, detective: boolean): number {
  const tw = activeTwist(state);
  if (tw === 'rush_hour' && ticket === 'bus') return 2;
  if (tw === 'taxi_rank' && detective && ticket === 'taxi') return 0;
  return 1;
}

function mrxMoves(state: EngineState, board: Board): MoveOption[] {
  const out: MoveOption[] = [];
  const t = state.mrx.tickets;
  for (const n of board.neighbours(state.mrx.station)) {
    if (state.rules.mrxCannotEnterDetectiveStation && occupiedByDetective(state, n.to)) continue;
    if (!linkOpen(state, n.transport, n.to)) continue;
    const tickets: Ticket[] = [];
    if (n.transport !== 'ferry' && t[n.transport] >= rideCost(state, n.transport, false)) tickets.push(n.transport);
    if (t.black > 0) tickets.push('black');
    if (tickets.length) out.push({ to: n.to, transport: n.transport, tickets, ...(n.transport === 'bus' && rideCost(state, 'bus', false) !== 1 ? { cost: rideCost(state, 'bus', false) } : {}) });
  }
  return out;
}

export function canUseDoubleMove(state: EngineState): boolean {
  return (
    state.phase === 'playing' &&
    state.turn === 'mrx' &&
    !state.mrx.doubleMoveInProgress &&
    state.mrx.tickets.double > 0 &&
    state.round < state.rules.rounds
  );
}

function pushEvent(state: EngineState, e: GameEvent) {
  state.events.push(e);
}

function finish(state: EngineState, winner: Winner, reason: string, now: number): EngineState {
  state.phase = 'finished';
  state.winner = winner;
  state.winReason = reason;
  state.activePlayerId = null;
  pushEvent(state, { type: 'game_over', at: now, winner, reason });
  return state;
}

function checkMrXCornered(state: EngineState, board: Board, now: number): EngineState {
  if (state.phase !== 'playing' || state.turn !== 'mrx') return state;
  if (mrxMoves(state, board).length === 0) {
    return finish(state, 'detectives', 'Mr. X has no legal move and is cornered', now);
  }
  return state;
}

/** Advance to the next detective that can move; end the round when none remain. */
function advanceDetectives(state: EngineState, board: Board, now: number): EngineState {
  for (const id of state.detectiveOrder) {
    if (state.movedThisRound.includes(id)) continue;
    const d = state.detectives[id];
    if (legalMoves(state, board, id).length > 0) {
      d.stuck = false;
      state.activePlayerId = id;
      state.turnStartedAt = now;
      state.graceUsed = false;
      return state;
    }
    d.stuck = true;
    state.movedThisRound.push(id);
    pushEvent(state, { type: 'detective_stuck', at: now, round: state.round, playerId: id });
  }
  const anyMoved = state.events.some((e) => e.type === 'detective_moved' && e.round === state.round);
  const allStuck = state.detectiveOrder.every((id) => state.detectives[id].stuck);
  if (allStuck && !anyMoved) {
    return finish(state, 'mrx', 'Every detective is out of tickets or boxed in', now);
  }
  if (state.round >= state.rules.rounds) {
    return finish(state, 'mrx', 'Mr. X completed all ' + state.rules.rounds + ' moves without being caught', now);
  }
  state.round += 1;
  state.turn = 'mrx';
  state.activePlayerId = state.mrxPlayerId;
  state.movedThisRound = [];
  state.turnStartedAt = now;
  state.graceUsed = false;
  for (const d of Object.values(state.detectives)) d.stuck = false;
  rollTwist(state, now);
  return checkMrXCornered(state, board, now);
}

/** About one round in three brings a twist, never the same one twice running. */
function rollTwist(state: EngineState, now: number) {
  const prev = state.twist?.kind ?? null;
  state.twist = null;
  if (!state.rules.variety?.twists || state.round < 2) return;
  if (roll(state, state.round, 1) >= 0.34) return;
  const reveal = state.rules.revealRounds.includes(state.round);
  const last = state.round >= state.rules.rounds;
  const pool = TWIST_KINDS.filter((k) => k !== prev && !(k === 'spotlight' && reveal) && !(k === 'fog' && last));
  const kind = pool[Math.floor(roll(state, state.round, 2) * pool.length)];
  state.twist = { round: state.round, kind };
  pushEvent(state, { type: 'twist', at: now, round: state.round, kind });
}

/** Apply a move. Returns a new state on success (the input is never mutated). */
export function applyMove(
  input: EngineState,
  board: Board,
  playerId: string,
  to: number,
  ticket: Ticket,
  now: number = Date.now(),
): { state: EngineState; result: MoveResult } {
  const fail = (error: string) => ({ state: input, result: { ok: false, error } as MoveResult });
  if (input.phase !== 'playing') return fail('The game is not in progress');
  if (input.activePlayerId !== playerId) return fail('It is not your turn');
  if (!Number.isInteger(to) || !board.has(to)) return fail('Unknown station');
  if (ticket === 'double') return fail('Declare the double move first, then move');
  const options = legalMoves(input, board, playerId);
  const opt = options.find((o) => o.to === to && o.tickets.includes(ticket));
  if (!opt) return fail('That move is not legal with that ticket');

  const state = clone(input);
  state.version += 1;

  if (playerId === state.mrxPlayerId) {
    state.mrx.tickets[ticket] -= ticket === 'black' ? 1 : rideCost(state, ticket, false);
    const from = state.mrx.station;
    state.mrx.station = to;
    const tw = activeTwist(state);
    const fog = tw === 'fog';
    // Reveal rule: on a reveal round the public learns the station Mr. X is LEAVING (his position before this move),
    // never the destination. Captured in the same state transition as the move, so reconnecting clients see the same thing.
    const revealed = (state.rules.revealRounds.includes(state.round) && !fog) || tw === 'spotlight';
    state.mrx.log.push({ round: state.round, ticket, station: to, from, revealed, fog });
    pushEvent(state, {
      type: 'mrx_moved',
      at: now,
      round: state.round,
      ticket: state.rules.showMrXTicketType && !fog ? ticket : 'black',
      revealed,
      ...(revealed ? { station: from } : {}),
    });
    if (revealed) pushEvent(state, { type: 'mrx_revealed', at: now, round: state.round, station: from });
    // Witness reports (decoy rule): his planted decoy, or now and then a true sighting of where he just left.
    state.mrx.sighting = null;
    if (state.rules.variety?.decoy && !revealed) {
      const pending = state.mrx.decoyPending ?? null;
      let seen: number | null = null;
      if (pending !== null) {
        seen = pending;
        state.mrx.decoy = { round: state.round, station: pending };
        state.mrx.decoyPending = null;
      } else if (!fog && state.round >= 2 && roll(state, state.round, 3) < 0.25) seen = from;
      if (seen !== null) {
        state.mrx.sighting = { round: state.round, station: seen };
        pushEvent(state, { type: 'sighting', at: now, round: state.round, station: seen });
      }
    }

    if (occupiedByDetective(state, to)) {
      return { state: finish(state, 'detectives', 'Mr. X walked into a detective', now), result: { ok: true } };
    }

    if (state.mrx.doubleStep === 1) {
      // First half done: the second move fills the next log slot, still Mr. X's turn.
      state.mrx.doubleStep = 2;
      state.round += 1;
      state.turnStartedAt = now;
      state.graceUsed = false;
      return { state: checkMrXCornered(state, board, now), result: { ok: true } };
    }
    state.mrx.doubleStep = 0;
    state.mrx.doubleMoveInProgress = false;
    state.turn = 'detectives';
    state.movedThisRound = [];
    return { state: advanceDetectives(state, board, now), result: { ok: true } };
  }

  const d = state.detectives[playerId];
  const from = d.station;
  const cost = rideCost(state, ticket, true);
  d.tickets[ticket] -= cost;
  if (state.rules.detectiveTicketsToMrX) state.mrx.tickets[ticket] += cost;
  d.station = to;
  state.movedThisRound.push(playerId);
  pushEvent(state, { type: 'detective_moved', at: now, round: state.round, playerId, from, to, ticket });
  if (to === state.mrx.station) {
    return { state: finish(state, 'detectives', 'Mr. X was caught at station ' + to, now), result: { ok: true } };
  }
  return { state: advanceDetectives(state, board, now), result: { ok: true } };
}

/** Mr. X declares a double move: his next two moves fill consecutive log slots before the detectives move. */
export function applyDoubleMove(input: EngineState, playerId: string, now: number = Date.now()): { state: EngineState; result: MoveResult } {
  const fail = (error: string) => ({ state: input, result: { ok: false, error } as MoveResult });
  if (input.phase !== 'playing') return fail('The game is not in progress');
  if (playerId !== input.mrxPlayerId || input.activePlayerId !== playerId) return fail('Only Mr. X may do that, on his turn');
  if (!canUseDoubleMove(input)) return fail('No double move available right now');
  const state = clone(input);
  state.version += 1;
  state.mrx.tickets.double -= 1;
  state.mrx.doubleMoveInProgress = true;
  state.mrx.doubleStep = 1;
  pushEvent(state, { type: 'mrx_double_move', at: now, round: state.round });
  return { state, result: { ok: true } };
}

/** Decoy rule: once per game, on his turn, Mr. X picks a station a "witness" will report after his next move. */
export function applyDecoy(input: EngineState, board: Board, playerId: string, station: number): { state: EngineState; result: MoveResult } {
  const fail = (error: string) => ({ state: input, result: { ok: false, error } as MoveResult });
  if (input.phase !== 'playing') return fail('The game is not in progress');
  if (playerId !== input.mrxPlayerId || input.activePlayerId !== playerId) return fail('Only Mr. X may do that, on his turn');
  if (!input.rules.variety?.decoy) return fail('The decoy rule is off in this game');
  if (input.mrx.decoy || input.mrx.decoyPending != null) return fail('You have already used your decoy');
  if (!Number.isInteger(station) || !board.has(station)) return fail('Unknown station');
  if (input.zone && !input.zone.includes(station)) return fail('That station is outside the play area');
  if (station === input.mrx.station) return fail('Pick somewhere you are not');
  if (occupiedByDetective(input, station)) return fail('A detective is standing there');
  const tw = activeTwist(input);
  if ((input.rules.revealRounds.includes(input.round) && tw !== 'fog') || tw === 'spotlight') return fail('Everyone sees you this round, so a decoy would not work');
  const state = clone(input);
  state.version += 1;
  state.mrx.decoyPending = station;
  return { state, result: { ok: true } };
}

/** Host skips the active detective (e.g. disconnected). Mr. X cannot be skipped: his log must stay contiguous. */
export function skipTurn(input: EngineState, board: Board, byHost: boolean, now: number = Date.now()): { state: EngineState; result: MoveResult } {
  const fail = (error: string) => ({ state: input, result: { ok: false, error } as MoveResult });
  if (input.phase !== 'playing') return fail('The game is not in progress');
  if (input.turn !== 'detectives' || !input.activePlayerId) return fail('The Mr. X turn cannot be skipped. Pause the game instead.');
  const state = clone(input);
  state.version += 1;
  const skipped = state.activePlayerId as string;
  state.movedThisRound.push(skipped);
  pushEvent(state, { type: 'turn_skipped', at: now, round: state.round, playerId: skipped, byHost });
  return { state: advanceDetectives(state, board, now), result: { ok: true } };
}

export function setPaused(input: EngineState, paused: boolean, now: number = Date.now()): EngineState {
  if (paused && input.phase !== 'playing') return input;
  if (!paused && input.phase !== 'paused') return input;
  const state = clone(input);
  state.version += 1;
  state.phase = paused ? 'paused' : 'playing';
  if (paused) state.pausedAt = now;
  else {
    // Resuming always gives the player a fresh clock. Carrying the old one over could resume straight into "time is up" and pause again.
    state.turnStartedAt = now;
    state.graceUsed = false;
    state.pausedAt = null;
  }
  pushEvent(state, { type: paused ? 'paused' : 'resumed', at: now });
  return state;
}

export function endGame(input: EngineState, winner: Winner, reason: string, now: number = Date.now()): EngineState {
  if (input.phase === 'finished') return input;
  const state = clone(input);
  state.version += 1;
  return finish(state, winner, reason, now);
}

export function resetTickets(input: EngineState, now: number = Date.now()): EngineState {
  const state = clone(input);
  state.version += 1;
  for (const d of Object.values(state.detectives)) d.tickets = { ...state.rules.detectiveTickets };
  state.mrx.tickets = { ...state.rules.mrxTickets, black: state.rules.blackTicketsPerDetective ? state.detectiveOrder.length : state.rules.mrxTickets.black };
  pushEvent(state, { type: 'tickets_reset', at: now });
  return state;
}

/** Broadcast-safe projection. Mr. X's station appears only in revealed log slots (and the whole route after game over). */
export function toPublic(state: EngineState): PublicGameState {
  const finished = state.phase === 'finished';
  const log: MrXLogEntry[] = state.mrx.log.map((e) => ({
    round: e.round,
    ticket: state.rules.showMrXTicketType && (!e.fog || finished) ? e.ticket : 'black',
    revealed: e.revealed,
    ...(e.fog ? { fog: true } : {}),
    ...(e.revealed || finished ? { from: e.from } : {}),
    ...(finished ? { station: e.station } : {}),
  }));
  const revealedEntries = state.mrx.log.filter((e) => e.revealed);
  const last = revealedEntries.length ? revealedEntries[revealedEntries.length - 1] : null;
  const detectives: PublicGameState['detectives'] = {};
  for (const d of Object.values(state.detectives)) {
    detectives[d.playerId] = {
      playerId: d.playerId,
      station: d.station,
      tickets: state.rules.showDetectiveTickets ? { ...d.tickets } : null,
      stuck: d.stuck,
    };
  }
  return {
    version: state.version,
    phase: state.phase,
    round: state.round,
    turn: state.turn,
    activePlayerId: state.activePlayerId,
    mrxPlayerId: state.mrxPlayerId,
    detectiveOrder: [...state.detectiveOrder],
    movedThisRound: [...state.movedThisRound],
    detectives,
    mrx: {
      tickets: null,
      log,
      lastRevealed: last ? { round: last.round, station: last.from } : null,
      doubleMoveInProgress: state.mrx.doubleMoveInProgress,
      finalStation: finished ? state.mrx.station : null,
      sighting: state.mrx.sighting && state.mrx.sighting.round >= state.round - (state.turn === 'mrx' ? 1 : 0) ? { ...state.mrx.sighting } : null,
      decoyUsed: finished && state.mrx.decoy ? { ...state.mrx.decoy } : null,
    },
    twist: activeTwist(state) ? { round: state.round, kind: activeTwist(state)! } : null,
    zone: state.zone ? [...state.zone] : null,
    revealRounds: [...state.rules.revealRounds],
    rounds: state.rules.rounds,
    winner: state.winner,
    winReason: state.winReason,
    events: state.events.map((e) => ({ ...e })),
    startedAt: state.startedAt,
    turnStartedAt: state.turnStartedAt,
    turnDeadline: turnDeadline(state),
    pausedAt: state.pausedAt,
  };
}

export function toMrXPrivate(state: EngineState): MrXPrivateState {
  const next = state.rules.revealRounds.filter((r) => r >= state.round).sort((a, b) => a - b)[0] ?? null;
  return {
    station: state.mrx.station,
    tickets: { ...state.mrx.tickets },
    log: state.mrx.log.map((e) => ({ ...e })),
    nextReveal: next,
    doubleMoveInProgress: state.mrx.doubleMoveInProgress,
    decoyAvailable: !!state.rules.variety?.decoy && !state.mrx.decoy && state.mrx.decoyPending == null,
    decoy: state.mrx.decoy ? { ...state.mrx.decoy } : state.mrx.decoyPending != null ? { round: state.round, station: state.mrx.decoyPending } : null,
  };
}
