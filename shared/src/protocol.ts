import type { MapId } from './board';
import type { BotLevel, GameRecord, MoveOption, MrXPrivateState, Phase, PlayerPublic, PublicGameState, Role, Rules, Ticket, TimerRules } from './types';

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
  /** Finished games in this room, oldest first. */
  records: GameRecord[];
  /** Which board this room plays on. Every screen draws the same one. */
  mapId: MapId;
  /** Game night: how many games make a season (0 = single games, no season). */
  seasonGames: number;
  botLevel: BotLevel;
  /** The detectives' squad name, shown on the TV and cheered when they win. */
  squadName: string;
  /** One device only: every turn is played on the TV and the phones rest. */
  oneDevice: boolean;
  /** In one-device mode: the player whose phone is passed round, or null for the TV. */
  mainDevice: string | null;
}

/** What the TV needs to play a turn for someone who is not using a phone right now. */
export interface SeatTurn {
  playerId: string;
  legalMoves: MoveOption[];
  /** Only when that player is Mr. X. The TV keeps it behind a "look away" screen. */
  mrxPrivate?: MrXPrivateState;
  canDoubleMove?: boolean;
}

export type Identity = { kind: 'host' } | { kind: 'player'; playerId: string } | { kind: 'spectator' };

/** What one socket receives. Private parts are present only on the Mr. X socket. */
export interface ClientView {
  room: RoomPublicView;
  you: Identity;
  mrxPrivate?: MrXPrivateState;
  legalMoves?: MoveOption[];
  canDoubleMove?: boolean;
  /** Server clock at send time, so phones can count down without trusting their own clocks. */
  serverTime: number;
  /** The turn this screen plays for someone else: the TV (one-device mode, TV seats) or the shared main phone. */
  seat?: SeatTurn;
}

export type HostAction =
  | { type: 'approve'; playerId: string }
  | { type: 'kick'; playerId: string }
  | { type: 'assignRole'; playerId: string; role: Role | null }
  | { type: 'setOrder'; playerIds: string[] }
  | { type: 'updateRules'; rules: Partial<Rules> }
  | { type: 'updateTimer'; timer: Partial<TimerRules> }
  | { type: 'rename'; name: string }
  | { type: 'setMap'; mapId: MapId }
  | { type: 'setSeason'; games: number }
  | { type: 'setBotLevel'; level: BotLevel }
  | { type: 'nextGame' }
  | { type: 'newSeason' }
  | { type: 'addBot'; role?: Role }
  | { type: 'fillBots' }
  | { type: 'start' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'undo' }
  | { type: 'skipTurn' }
  | { type: 'end'; winner?: 'mrx' | 'detectives' }
  | { type: 'restart' }
  | { type: 'resetTickets' }
  | { type: 'setOneDevice'; on: boolean; device?: string | null }
  | { type: 'addTvPlayer'; name: string; avatar?: string; role?: Role }
  | { type: 'setSquad'; name: string }
  | { type: 'seatMove'; playerId: string; version: number; to: number; ticket: Ticket }
  | { type: 'seatDouble'; playerId: string; version: number }
  | { type: 'seatDecoy'; playerId: string; station: number };

/** Table-talk stickers phones can fire at the TV. Mr. X also has a taunt. */
export const REACTIONS = [
  { id: 'cheer', label: 'Cheer' },
  { id: 'gasp', label: 'Gasp' },
  { id: 'laugh', label: 'Ha ha' },
  { id: 'clap', label: 'Clap' },
  { id: 'oops', label: 'Oops' },
  { id: 'nice', label: 'Nice move' },
  { id: 'gotcha', label: 'Got you' },
] as const;
export type ReactionKind = (typeof REACTIONS)[number]['id'] | 'taunt';
export const TAUNTS = ['Catch me if you can.', 'Too slow, detectives.', 'You are looking in the wrong place.', 'Is that the best you have?', 'Tea time. I will be long gone.', 'Not even close.'];

export interface FxReaction {
  id: string;
  kind: ReactionKind;
  playerId: string;
  name: string;
  avatar: string;
  text?: string;
  at: number;
}

export type TeamMark = 'maybe' | 'out';

/** Private to the detectives: never sent to Mr. X, the TV or spectators. */
export interface TeamMessage {
  id: string;
  playerId: string;
  name: string;
  text: string;
  /** When set, this message also pings a station on every detective's map. */
  ping?: number;
  at: number;
}

export type Ack<T = {}> = (res: ({ ok: true } & T) | { ok: false; error: string }) => void;

export interface ClientToServerEvents {
  'host:create': (p: { roomName?: string; mapId?: MapId; rules?: Partial<Rules>; seasonGames?: number }, ack: Ack<{ code: string; hostToken: string }>) => void;
  'host:auth': (p: { code: string; hostToken: string }, ack: Ack) => void;
  'host:action': (p: HostAction, ack: Ack) => void;
  'player:join': (
    p: { code: string; name: string; avatar?: string; color?: string; requestedRole?: Role; oldToken?: string },
    ack: Ack<{ playerId: string; token: string }>,
  ) => void;
  'player:auth': (p: { code: string; playerId: string; token: string }, ack: Ack) => void;
  'player:move': (p: { version: number; to: number; ticket: Ticket }, ack: Ack) => void;
  'player:double': (p: { version: number }, ack: Ack) => void;
  'player:leave': (ack: Ack) => void;
  'player:react': (p: { kind: ReactionKind }, ack: Ack) => void;
  'team:say': (p: { text: string; ping?: number }, ack: Ack) => void;
  /** The player has finished the role card and starting-station draw. Computer players wait for everyone. */
  'player:ready': (ack: Ack) => void;
  'team:mark': (p: { station: number; mark: TeamMark | null }, ack: Ack) => void;
  /** Mr. X plants his one decoy sighting (decoy rule). */
  'player:decoy': (p: { station: number }, ack: Ack) => void;
  /** A small JPEG selfie as a data URL, or null to remove it. */
  'player:photo': (p: { data: string | null }, ack: Ack) => void;
  /** The shared main phone plays the turn of whoever holds it (one-device mode). */
  'device:act': (p: { type: 'seatMove' | 'seatDouble' | 'seatDecoy'; playerId: string; version?: number; to?: number; ticket?: Ticket; station?: number }, ack: Ack) => void;
  /** A detective names the squad. */
  'player:squad': (p: { name: string }, ack: Ack) => void;
  spectate: (p: { code: string }, ack: Ack) => void;
}

export interface ServerToClientEvents {
  view: (v: ClientView) => void;
  toast: (t: { kind: 'info' | 'error' | 'success'; message: string }) => void;
  kicked: () => void;
  'fx:reaction': (r: FxReaction) => void;
  'team:message': (m: TeamMessage) => void;
  'team:history': (m: TeamMessage[]) => void;
  /** The detectives' shared notepad: station number to mark. */
  'team:marks': (m: Record<string, TeamMark>) => void;
}

export const AVATARS = ['hat', 'magnifier', 'badge', 'pipe', 'umbrella', 'key', 'compass', 'lantern', 'mask', 'cab', 'bus', 'tube', 'fox', 'owl', 'cat', 'violin'] as const;
export type AvatarId = (typeof AVATARS)[number];
