/**
 * Giving out experience when a game finishes.
 *
 * Only seats belonging to a signed-in account earn anything, and only once per game. Everything counted
 * here is read from the finished game on the server, never sent up by a player, so there is nothing to
 * forge: a client cannot claim a win it did not have.
 */
import { xpBreakdown, type Deeds, type XpLine } from '@sy/shared';
import type { EngineState } from '@sy/shared';
import type { Accounts } from './accounts.js';
import type { Room } from './rooms.js';

/** Games that ended almost at once are not worth experience: it stops a pair farming quick restarts. */
const MIN_ROUNDS = 3;

export interface Awarded {
  playerId: string;
  accountId: string;
  /** What this game was worth, with achievement bonuses. */
  xp: number;
  /** Where the figure came from, line by line. */
  lines: XpLine[];
  /** Their experience in total after this game. */
  total: number;
  level: number;
  levelUp: boolean;
  newUnlocks: string[];
  newAchievements: string[];
}

/**
 * Works out what each signed-in player earned. The game must be finished; the caller guarantees it runs
 * once per game.
 */
export function awardForGame(room: Room, game: EngineState, accounts: Accounts, board: { neighbours: (s: number) => Array<{ to: number }> }): Awarded[] {
  if (game.phase !== 'finished' || !game.winner) return [];
  const seats = [...room.players.values()];
  const humans = seats.filter((p) => !p.bot).length;
  const rounds = Math.max(0, game.round);
  const out: Awarded[] = [];

  // Everyone who was actually at the table, so "different players met" counts real people only.
  const metIds = seats.map((p) => p.accountId).filter((id): id is string => !!id);

  for (const seat of seats) {
    if (seat.bot || !seat.accountId) continue;
    const account = accounts.get(seat.accountId);
    if (!account) continue;

    const isMrX = seat.id === game.mrxPlayerId;
    const role = isMrX ? ('mrx' as const) : ('detective' as const);
    // A seat that never had a role (somebody who sat out) earns nothing.
    if (!isMrX && !game.detectives[seat.id]) continue;
    const won = game.winner === (isMrX ? 'mrx' : 'detectives');

    const deeds: Deeds = { games: 1 };
    const mine = myMoves(game, seat.id, isMrX);
    deeds.moves = mine.total;
    if (mine.tube) deeds.tubeRides = mine.tube;
    if (rounds >= 18) deeds.longGames = 1;
    if (humans >= 5) deeds.fullTable = 1;
    if (humans >= 2 && rounds >= MIN_ROUNDS) deeds.realGames = 1;
    const today = new Date().toISOString().slice(0, 10);
    const firstToday = account.lastPlayDay !== today;
    if (firstToday) deeds.daysPlayed = 1;
    if (won) deeds.wins = 1;
    if (won && isMrX) {
      deeds.mrxWins = 1;
      deeds.escapes = 1;
    }
    if (won && !isMrX) deeds.detectiveWins = 1;
    // Only the detective who actually made the arrest gets the capture.
    const arrest = !isMrX && game.winner === 'detectives' && caughtBy(game) === seat.id;
    if (arrest) {
      deeds.captures = 1;
      if (rounds <= 10) deeds.quickCatches = 1;
      if (rounds >= 20) deeds.lateCatches = 1;
    }
    if (isMrX) {
      deeds.doubleMoves = countEvents(game, 'mrx_double_move') + countEvents(game, 'double_move');
      deeds.blackTickets = blackTickets(game);
    }

    const closeCall = isMrX && won && survivedNextDoor(game, board);
    if (closeCall) deeds.closeCalls = 1;

    const lines = rounds < MIN_ROUNDS ? [] : xpBreakdown({ won, role, rounds, humans, closeCall, arrest, firstToday });
    const xp = lines.reduce((n, l) => n + l.xp, 0);
    if (rounds >= MIN_ROUNDS) account.lastPlayDay = today;
    const gain = accounts.award(account, xp, deeds, metIds, rounds >= MIN_ROUNDS);
    out.push({ playerId: seat.id, accountId: account.id, xp: xp + gain.bonusXp, lines, total: gain.xp, level: gain.level, levelUp: gain.levelUp, newUnlocks: gain.newUnlocks, newAchievements: gain.newAchievements });
  }
  return out;
}

/** The detective standing on Mr. X's station when the game ended. */
function caughtBy(game: EngineState): string | null {
  const x = game.mrx?.station;
  if (x === undefined) return null;
  for (const [id, d] of Object.entries(game.detectives)) if (d.station === x) return id;
  return null;
}

function countEvents(game: EngineState, type: string): number {
  return game.events.filter((e) => e.type === type).length;
}

/** How many moves a seat made, and how many of those were underground rides. */
function myMoves(game: EngineState, seatId: string, isMrX: boolean): { total: number; tube: number } {
  if (isMrX) {
    const log = game.mrx?.log ?? [];
    return { total: log.length, tube: log.filter((l) => l.ticket === 'underground').length };
  }
  const mine = game.events.filter((e) => e.type === 'detective_moved' && e.playerId === seatId);
  return { total: mine.length, tube: mine.filter((e) => e.type === 'detective_moved' && e.ticket === 'underground').length };
}

function blackTickets(game: EngineState): number {
  return (game.mrx?.log ?? []).filter((l) => l.ticket === 'black').length;
}

/**
 * Mr. X got away while a detective was on a station next to his. Worked out from the finished game, where
 * every station is known, so it cannot be claimed falsely.
 */
function survivedNextDoor(game: EngineState, board: { neighbours: (s: number) => Array<{ to: number }> }): boolean {
  const log = game.mrx?.log ?? [];
  if (!log.length) return false;
  const last = log[log.length - 1]?.station;
  if (last === undefined) return false;
  return Object.values(game.detectives).some((d) => d.station !== last && board.neighbours(d.station).some((n) => n.to === last));
}
