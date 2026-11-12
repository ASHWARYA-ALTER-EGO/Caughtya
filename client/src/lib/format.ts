import type { GameEvent, PlayerPublic, Ticket, Transport } from '@sy/shared';
import type { IconName } from '../components/icons';

export const TICKET_LABEL: Record<Ticket, string> = {
  taxi: 'Taxi',
  bus: 'Bus',
  underground: 'Underground',
  black: 'Black ticket',
  double: 'Double move',
};
export const TICKET_ICON: Record<Ticket, IconName> = {
  taxi: 'taxi',
  bus: 'bus',
  underground: 'underground',
  black: 'black',
  double: 'double',
};
export const TRANSPORT_COLOR: Record<Transport, string> = {
  taxi: '#d9a62e',
  bus: '#d65348',
  underground: '#356cc0',
  ferry: '#25a6a6',
};
export const TICKET_COLOR: Record<Ticket, string> = {
  taxi: '#d9a62e',
  bus: '#d65348',
  underground: '#356cc0',
  black: '#1b1b1b',
  double: '#b69a62',
};

/** Distinct, print-like token colours that read against the painted board. */
export const DETECTIVE_COLORS = ['#b8372b', '#2f5f9e', '#2a7f62', '#d08a1f', '#6c3fa0', '#0f8a8a', '#c2476f', '#5c6b73', '#8a6d1f', '#1f6d8a', '#9a3d2f', '#4a7f3a'];

export function detectiveColor(order: string[], playerId: string): string {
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
