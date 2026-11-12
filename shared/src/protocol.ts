import type { MoveOption, MrXPrivateState, Phase, PlayerPublic, PublicGameState, Role, Rules, Ticket, TimerRules } from './types';

export interface RoomPublicView {
  code: string;
  name: string;
  phase: Phase;
  hostConnected: boolean;
  players: PlayerPublic[];
  rules: Rules;
  game: PublicGameState | null;
  joinUrl: string;
  createdAt: number;
  canUndo: boolean;
}

export type Identity = { kind: 'host' } | { kind: 'player'; playerId: string } | { kind: 'spectator' };

/** What one socket receives. Private parts are present only on the Mr. X socket. */
export interface ClientView {
  room: RoomPublicView;
  you: Identity;
  mrxPrivate?: MrXPrivateState;
  legalMoves?: MoveOption[];
  canDoubleMove?: boolean;
  /** Legal moves of the active DETECTIVE (public information: their station and tickets are public). Never set on Mr. X's turn. */
  activeDetectiveMoves?: MoveOption[];
  /** Server clock at send time, so phones can count down without trusting their own clocks. */
  serverTime: number;
}

export type HostAction =
  | { type: 'approve'; playerId: string }
  | { type: 'kick'; playerId: string }
  | { type: 'assignRole'; playerId: string; role: Role | null }
  | { type: 'setOrder'; playerIds: string[] }
  | { type: 'updateRules'; rules: Partial<Rules> }
  | { type: 'updateTimer'; timer: Partial<TimerRules> }
  | { type: 'rename'; name: string }
  | { type: 'start' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'undo' }
  | { type: 'skipTurn' }
  | { type: 'end'; winner?: 'mrx' | 'detectives' }
  | { type: 'restart' }
  | { type: 'resetTickets' };

export type Ack<T = {}> = (res: ({ ok: true } & T) | { ok: false; error: string }) => void;

export interface ClientToServerEvents {
  'host:create': (p: { roomName?: string }, ack: Ack<{ code: string; hostToken: string }>) => void;
  'host:auth': (p: { code: string; hostToken: string }, ack: Ack) => void;
  'host:action': (p: HostAction, ack: Ack) => void;
  'player:join': (
    p: { code: string; name: string; avatar?: string; requestedRole?: Role },
    ack: Ack<{ playerId: string; token: string }>,
  ) => void;
  'player:auth': (p: { code: string; playerId: string; token: string }, ack: Ack) => void;
  'player:move': (p: { version: number; to: number; ticket: Ticket }, ack: Ack) => void;
  'player:double': (p: { version: number }, ack: Ack) => void;
  'player:leave': (ack: Ack) => void;
  spectate: (p: { code: string }, ack: Ack) => void;
}

export interface ServerToClientEvents {
  view: (v: ClientView) => void;
  toast: (t: { kind: 'info' | 'error' | 'success'; message: string }) => void;
  kicked: () => void;
}

export const AVATARS = ['hat', 'magnifier', 'badge', 'pipe', 'umbrella', 'key', 'compass', 'lantern', 'mask', 'cab', 'bus', 'tube', 'fox', 'owl', 'cat', 'violin'] as const;
export type AvatarId = (typeof AVATARS)[number];
