/**
 * Giving out experience when a game finishes.
 *
 * Only seats belonging to a signed-in account earn anything, and only once per game. Everything counted
 * here is read from the finished game on the server, never sent up by a player, so there is nothing to
 * forge: a client cannot claim a win it did not have.
 */
import { xpForGame, type Deeds } from '@sy/shared';
import type { EngineState } from '@sy/shared';
import type { Accounts } from './accounts.js';
import type { Room } from './rooms.js';

/** Games that ended almost at once are not worth experience: it stops a pair farming quick restarts. */
const MIN_ROUNDS = 3;

export interface Awarded {
  playerId: string;
  accountId: string;
  xp: number;
  level: number;
  levelUp: boolean;
  newUnlocks: string[];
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
    if (won) deeds.wins = 1;
    if (won && isMrX) {
      deeds.mrxWins = 1;
      deeds.escapes = 1;
    }
    if (won && !isMrX) deeds.detectiveWins = 1;
    // Only the detective who actually made the arrest gets the capture.
    if (!isMrX && game.winner === 'detectives' && caughtBy(game) === seat.id) deeds.captures = 1;
    if (isMrX) {
      deeds.doubleMoves = countEvents(game, 'double_move');
      deeds.blackTickets = blackTickets(game);
    }

    const closeCall = isMrX && won && survivedNextDoor(game, board);
    if (closeCall) deeds.closeCalls = 1;

    const xp = rounds < MIN_ROUNDS ? 0 : xpForGame({ won, role, rounds, humans, closeCall });
    const gain = accounts.award(account, xp, deeds, metIds);
    out.push({ playerId: seat.id, accountId: account.id, ...gain });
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
