import { board, TWISTS } from '@sy/shared';
import type { GameEvent, PlayerPublic, Ticket, Transport } from '@sy/shared';
import type { IconName } from '../components/icons';

const BASE_LABEL: Record<Ticket, string> = {
  taxi: 'Taxi',
  bus: 'Bus',
  underground: 'Underground',
  black: 'Black ticket',
  double: 'Double move',
};
/** Ticket names for the map in play: a cable car on Vesper Heights, a water taxi on Venn Locks. */
export const TICKET_LABEL: Record<Ticket, string> = new Proxy(BASE_LABEL, {
  get: (t, k) => board.data.labels?.[k as string] ?? t[k as Ticket],
});
export const TICKET_ICON: Record<Ticket, IconName> = {
  taxi: 'taxi',
  bus: 'bus',
  underground: 'underground',
  black: 'black',
  double: 'double',
};
export const TRANSPORT_COLOR: Record<Transport, string> = {
  taxi: '#ffd600',
  bus: '#0f6b3e',
  underground: '#2f7ff0',
  ferry: '#f3e9d6',
};
export const TICKET_COLOR: Record<Ticket, string> = {
  taxi: '#ffd600',
  bus: '#0f6b3e',
  underground: '#2f7ff0',
  black: '#cfc6b2',
  double: '#ffd600',
};

/** Distinct, print-like token colours that read against the painted board. */
export const DETECTIVE_COLORS = ['#e0402f', '#3b7be0', '#25a07a', '#e89a1c', '#8a52d0', '#14a3a3', '#d94f82', '#6f8590', '#b58a1a', '#2a8fb5', '#c4463a', '#5f9a43'];

const personalColors = new Map<string, string>();
/** Remembers each friend's chosen colour so every screen draws their pin the same way. */
export function setPlayerColors(players: PlayerPublic[]) {
  personalColors.clear();
  for (const p of players) if (p.color) personalColors.set(p.id, p.color);
}

export function detectiveColor(order: string[], playerId: string): string {
  const own = personalColors.get(playerId);
  if (own) return own;
  const i = Math.max(0, order.indexOf(playerId));
  return DETECTIVE_COLORS[i % DETECTIVE_COLORS.length];
}

export function playerName(players: PlayerPublic[], id: string): string {
  return players.find((p) => p.id === id)?.name ?? 'Unknown';
}

export function describeEvent(e: GameEvent, players: PlayerPublic[]): string {
  switch (e.type) {
    case 'game_started':
      return 'The chase begins. Mr. X slips into the city.';
    case 'detective_moved':
      return `${playerName(players, e.playerId)} took a ${TICKET_LABEL[e.ticket].toLowerCase()} from ${e.from} to ${e.to}.`;
    case 'mrx_moved':
      return e.revealed
        ? `Mr. X left station ${e.station} by ${e.ticket === 'black' ? 'black ticket' : TICKET_LABEL[e.ticket].toLowerCase()}. His new station stays hidden.`
        : `Mr. X made a hidden move by ${e.ticket === 'black' ? 'black ticket' : TICKET_LABEL[e.ticket].toLowerCase()}.`;
    case 'mrx_double_move':
      return 'Mr. X played a double move.';
    case 'mrx_revealed':
      return `Reveal: Mr. X was at station ${e.station} before this move.`;
    case 'detective_stuck':
      return `${playerName(players, e.playerId)} has no legal move and sits this round out.`;
    case 'turn_skipped':
      return `${playerName(players, e.playerId)}'s turn was skipped${e.byHost ? ' by the host' : ''}.`;
    case 'undo':
      return 'The host undid the last move.';
    case 'paused':
      return 'Game paused.';
    case 'resumed':
      return 'Game resumed.';
    case 'game_over':
      return e.winner === 'mrx' ? `Mr. X escapes. ${e.reason}.` : `The detectives win. ${e.reason}.`;
    case 'tickets_reset':
      return 'The host reset all tickets.';
    case 'timer_grace':
      return playerName(players, e.playerId) + ' ran out of time; ' + e.seconds + ' seconds of grace granted.';
    case 'twist':
      return `Twist! ${TWISTS[e.kind].title}: ${TWISTS[e.kind].text}`;
    case 'sighting':
      return `A witness says Mr. X was seen at station ${e.station}. True, or a trick?`;
    case 'timer_expired':
      return e.action === 'end_turn' ? playerName(players, e.playerId) + ' ran out of time and the turn was ended.' : playerName(players, e.playerId) + ' ran out of time; the game is paused for the host to decide.';
  }
}

export function timeAgo(ts: number): string {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h`;
}

export function publicJoinUrl(serverJoinUrl: string): string {
  try {
    const u = new URL(serverJoinUrl);
    const here = window.location;
    const local = ['localhost', '127.0.0.1', '[::1]'];
    if (!local.includes(here.hostname)) return `${here.origin}${u.pathname}`;
    if (import.meta.env.DEV && here.port) u.port = here.port;
    return u.toString();
  } catch {
    return serverJoinUrl;
  }
}

/** Plain-language help for newcomers. */
export const TICKET_HELP: Record<Ticket, { short: string; long: string }> = {
  taxi: { short: 'Short hops', long: 'Move to a neighbouring station along a yellow line. Taxis reach every station, but only one stop at a time.' },
  bus: { short: 'Medium hops', long: 'Follow a red dashed line to another bus stop. Bus stops have a red dashed ring.' },
  underground: { short: 'Long jumps', long: 'Ride a blue line to another underground station. Only stations with a blue ring have one. These jump the furthest.' },
  black: { short: 'Mr. X only', long: 'Works on any line, including the ferry, and hides which transport Mr. X used.' },
  double: { short: 'Two moves', long: 'Mr. X makes two moves in a row before the detectives respond.' },
};

export const REACTION_STYLE: Record<string, { icon: string; color: string }> = {
  cheer: { icon: 'badge', color: '#ffcc33' },
  gasp: { icon: 'eye', color: '#1be7d6' },
  laugh: { icon: 'mask', color: '#ff9f43' },
  clap: { icon: 'check', color: '#7bd88f' },
  oops: { icon: 'cancel', color: '#ff5547' },
  nice: { icon: 'confirm', color: '#3f8cff' },
  gotcha: { icon: 'magnifier', color: '#d4b36f' },
  taunt: { icon: 'mrx', color: '#b9bdbb' },
};
