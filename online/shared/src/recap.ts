import { board as defaultBoard, type Board } from './board';
import type { GameRecord, PublicGameState, Ticket } from './types';

/** One move in the order it happened, with Mr. X's hidden stations filled in (only valid after game over). */
export interface ReplayStep {
  kind: 'mrx' | 'detective';
  round: number;
  playerId: string;
  from: number;
  to: number;
  ticket: Ticket;
  revealed: boolean;
}

export interface PlayerStat {
  id: string;
  name: string;
  role: 'mrx' | 'detective';
  moves: number;
  tickets: Partial<Record<Ticket, number>>;
  stationsVisited: number;
  /** Average number of steps between this detective and Mr. X at the end of each round. */
  avgDistance: number | null;
  /** Smallest gap to Mr. X at the end of any round. */
  closest: number | null;
}

export interface Award {
  id: string;
  title: string;
  playerId: string | null;
  who: string;
  detail: string;
}

export interface Recap {
  steps: ReplayStep[];
  starts: { mrx: number; detectives: Record<string, number> };
  stats: PlayerStat[];
  awards: Award[];
  /** Smallest detective-to-Mr. X gap at the end of each round: how much pressure he was under. */
  pressure: Array<{ round: number; dist: number }>;
  totals: { rounds: number; revealsSeen: number; doubleMoves: number; ferryCrossings: number; blackTickets: number; hiddenStreak: number; durationMs: number };
  catcherId: string | null;
  headline: string;
}

/** Walking distance between stations without ferries (detectives can never use them). */
function distancesFrom(board: Board, src: number): Map<number, number> {
  const d = new Map<number, number>([[src, 0]]);
  const q = [src];
  for (let i = 0; i < q.length; i++) {
    const cur = q[i];
    for (const n of board.neighbours(cur)) {
      if (n.transport === 'ferry' || d.has(n.to)) continue;
      d.set(n.to, d.get(cur)! + 1);
      q.push(n.to);
    }
  }
  return d;
}

export function buildRecap(game: PublicGameState, nameOf: (id: string) => string, board: Board = defaultBoard): Recap {
  const steps: ReplayStep[] = [];
  let mi = 0;
  let doubles = 0;
  for (const e of game.events) {
    if (e.type === 'mrx_moved') {
      const entry = game.mrx.log[mi++];
      if (!entry || typeof entry.from !== 'number' || typeof entry.station !== 'number') continue;
      steps.push({ kind: 'mrx', round: entry.round, playerId: game.mrxPlayerId, from: entry.from, to: entry.station, ticket: entry.ticket, revealed: entry.revealed });
    } else if (e.type === 'detective_moved') {
      steps.push({ kind: 'detective', round: e.round, playerId: e.playerId, from: e.from, to: e.to, ticket: e.ticket, revealed: false });
    } else if (e.type === 'mrx_double_move') doubles += 1;
  }

  const starts = { mrx: steps.find((s) => s.kind === 'mrx')?.from ?? game.mrx.finalStation ?? 0, detectives: {} as Record<string, number> };
  for (const id of game.detectiveOrder) starts.detectives[id] = steps.find((s) => s.kind === 'detective' && s.playerId === id)?.from ?? game.detectives[id].station;

  // Walk the game once, measuring the gap after every move.
  const pos: Record<string, number> = { ...starts.detectives };
  let x = starts.mrx;
  const sumDist: Record<string, number> = {};
  const cnt: Record<string, number> = {};
  const closest: Record<string, number> = {};
  const roundMin = new Map<number, number>();
  const visited: Record<string, Set<number>> = { [game.mrxPlayerId]: new Set([starts.mrx]) };
  for (const id of game.detectiveOrder) visited[id] = new Set([starts.detectives[id]]);
  for (const s of steps) {
    if (s.kind === 'mrx') x = s.to;
    else pos[s.playerId] = s.to;
    visited[s.playerId]?.add(s.to);
    if (s.kind === 'detective' || s.kind === 'mrx') {
      const dx = distancesFrom(board, x);
      let min = Infinity;
      for (const id of game.detectiveOrder) {
        const dd = dx.get(pos[id]) ?? 99;
        min = Math.min(min, dd);
        if (s.kind === 'detective' && s.playerId === id) {
          sumDist[id] = (sumDist[id] ?? 0) + dd;
          cnt[id] = (cnt[id] ?? 0) + 1;
          closest[id] = Math.min(closest[id] ?? 99, dd);
        }
      }
      if (s.kind === 'detective') roundMin.set(s.round, Math.min(roundMin.get(s.round) ?? 99, min));
    }
  }
  const pressure = [...roundMin.entries()].sort((a, b) => a[0] - b[0]).map(([round, dist]) => ({ round, dist }));

  const stat = (id: string, role: 'mrx' | 'detective'): PlayerStat => {
    const mine = steps.filter((s) => s.playerId === id);
    const tickets: Partial<Record<Ticket, number>> = {};
    for (const s of mine) tickets[s.ticket] = (tickets[s.ticket] ?? 0) + 1;
    return {
      id,
      name: nameOf(id),
      role,
      moves: mine.length,
      tickets,
      stationsVisited: visited[id]?.size ?? 0,
      avgDistance: role === 'detective' && cnt[id] ? sumDist[id] / cnt[id] : null,
      closest: role === 'detective' && id in closest ? closest[id] : null,
    };
  };
  const stats = [stat(game.mrxPlayerId, 'mrx'), ...game.detectiveOrder.map((id) => stat(id, 'detective'))];
  const dets = stats.filter((s) => s.role === 'detective');

  const lastDet = [...steps].reverse().find((s) => s.kind === 'detective');
  const catcherId = game.winner === 'detectives' && lastDet && lastDet.to === game.mrx.finalStation ? lastDet.playerId : null;
  const ferry = steps.filter((s) => s.kind === 'mrx' && board.linkTransports(s.from, s.to).length > 0 && board.linkTransports(s.from, s.to).every((t) => t === 'ferry')).length;
  let streak = 0;
  let best = 0;
  for (const e of game.mrx.log) {
    streak = e.revealed ? 0 : streak + 1;
    best = Math.max(best, streak);
  }
  const mrxName = nameOf(game.mrxPlayerId);
  const mrxStat = stats[0];
  const durationMs = game.startedAt && game.events.length ? Math.max(0, game.events[game.events.length - 1].at - game.startedAt) : 0;

  const awards: Award[] = [];
  const add = (id: string, title: string, playerId: string | null, detail: string) => awards.push({ id, title, playerId, who: playerId ? nameOf(playerId) : '', detail });
  if (catcherId) add('catcher', 'The Arrest', catcherId, `Made the final move onto Mr. X at station ${game.mrx.finalStation}.`);
  const hound = [...dets].filter((d) => d.avgDistance !== null).sort((a, b) => a.avgDistance! - b.avgDistance!)[0];
  if (hound) add('bloodhound', 'Bloodhound', hound.id, `Stayed closest to the trail, ${hound.avgDistance!.toFixed(1)} steps from Mr. X on average.`);
  const tight = [...dets].filter((d) => d.closest !== null).sort((a, b) => a.closest! - b.closest!)[0];
  if (tight && tight.closest !== null && tight.closest <= 2) add('closecall', 'Closest call', tight.id, tight.closest <= 1 ? 'Ended a round right next to Mr. X.' : 'Got within two steps of Mr. X.');
  if (game.winner === 'mrx') add('ghost', 'The Ghost', game.mrxPlayerId, `Slipped through ${game.mrx.log.length} rounds without being caught.`);
  else if (best >= 3) add('ghost', 'Hard to find', game.mrxPlayerId, `Stayed hidden for ${best} rounds in a row.`);
  const roamer = [...stats].sort((a, b) => b.stationsVisited - a.stationsVisited)[0];
  if (roamer) add('roamer', 'Globetrotter', roamer.id, `Visited ${roamer.stationsVisited} different stations.`);
  const tube = [...dets].sort((a, b) => (b.tickets.underground ?? 0) - (a.tickets.underground ?? 0))[0];
  if (tube && (tube.tickets.underground ?? 0) >= 3) add('tube', 'Tube regular', tube.id, `Rode the underground ${tube.tickets.underground} times.`);
  const bus = [...dets].sort((a, b) => (b.tickets.bus ?? 0) - (a.tickets.bus ?? 0))[0];
  if (bus && (bus.tickets.bus ?? 0) >= 4) add('bus', 'Bus pass', bus.id, `Took the bus ${bus.tickets.bus} times.`);
  if (ferry > 0) add('ferry', 'Sea legs', game.mrxPlayerId, `Crossed the river by ferry ${ferry} time${ferry === 1 ? '' : 's'}.`);
  if (doubles > 0) add('double', 'Double or nothing', game.mrxPlayerId, `Played ${doubles} double move${doubles === 1 ? '' : 's'}.`);

  const hostEnded = (game.winReason ?? '').startsWith('The host');
  const headline = hostEnded
    ? `The host ended the game in round ${game.round}`
    : game.winner === 'mrx'
      ? `${mrxName} escaped after ${game.mrx.log.length} rounds`
      : catcherId
        ? `${nameOf(catcherId)} caught ${mrxName} in round ${game.round}`
        : `${mrxName} was caught in round ${game.round}`;

  return {
    steps,
    starts,
    stats,
    awards,
    pressure,
    totals: { rounds: game.mrx.log.length, revealsSeen: game.mrx.log.filter((e) => e.revealed).length, doubleMoves: doubles, ferryCrossings: ferry, blackTickets: mrxStat.tickets.black ?? 0, hiddenStreak: best, durationMs },
    catcherId,
    headline,
  };
}

/** Compact summary the server stores for each finished game. */
export function toRecord(game: PublicGameState, nameOf: (id: string) => string, finishedAt: number, board: Board = defaultBoard): GameRecord {
  const r = buildRecap(game, nameOf, board);
  // Season points. Mr. X earns one point per four rounds he survives, plus 3 for getting away. Detectives each earn 2 for
  // the arrest, and the one who made it earns 1 more.
  const points: Record<string, number> = {};
  const mrxName = nameOf(game.mrxPlayerId);
  points[mrxName] = Math.floor(r.totals.rounds / 4) + (game.winner === 'mrx' ? 3 : 0);
  for (const id of game.detectiveOrder) points[nameOf(id)] = game.winner === 'detectives' ? 2 + (id === r.catcherId ? 1 : 0) : 0;
  return {
    points,
    id: String(game.startedAt ?? finishedAt),
    finishedAt,
    winner: game.winner ?? 'detectives',
    reason: game.winReason ?? '',
    rounds: r.totals.rounds,
    durationMs: r.totals.durationMs,
    mrx: nameOf(game.mrxPlayerId),
    detectives: game.detectiveOrder.map(nameOf),
    catcher: r.catcherId ? nameOf(r.catcherId) : null,
    headline: r.headline,
    route: game.mrx.log.map((e) => e.station ?? 0),
  };
}

/** Mr. X rotates: the person who has been Mr. X the fewest times goes next, ties broken by seating order after the last one. */
export function nextMrx<T extends { id: string; name: string; approved: boolean }>(players: T[], records: GameRecord[]): T | undefined {
  const seated = players.filter((p) => p.approved);
  if (!seated.length) return undefined;
  const counts = new Map<string, number>(seated.map((p) => [p.name, 0]));
  for (const r of records) counts.set(r.mrx, (counts.get(r.mrx) ?? 0) + 1);
  const lastIdx = seated.findIndex((p) => p.name === records.at(-1)?.mrx);
  const ordered = [...seated.slice(lastIdx + 1), ...seated.slice(0, lastIdx + 1)];
  return ordered.sort((a, b) => (counts.get(a.name) ?? 0) - (counts.get(b.name) ?? 0))[0];
}
