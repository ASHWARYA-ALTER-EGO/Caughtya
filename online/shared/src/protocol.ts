import type { MapId } from './board';
import type { BotLevel, GameRecord, MoveOption, MrXPrivateState, Phase, PlayerPublic, PublicGameState, Role, Rules, Ticket, TimerRules } from './types';

/** Room codes are this long. Six characters from a 32-letter alphabet is about a billion combinations. */
export const ROOM_CODE_LENGTH = 6;

export interface ChatMessage {
  id: string;
  playerId: string;
  name: string;
  text: string;
  at: number;
}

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
  /** The player who currently controls the room (online play: the host is also a player). */
  hostPlayerId: string | null;
  /** Listed in Quick play so strangers can join. */
  isPublic: boolean;
  /** Everybody-chat for this room. Off by default in public rooms. */
  chatEnabled: boolean;
  /** Vote-kicks under way, so every screen can show the same tally. Empty almost all of the time. */
  kickVotes: KickVote[];
}

/** A running vote to remove somebody who has gone quiet. */
export interface KickVote {
  /** The player the room is voting on. */
  target: string;
  /** Who has voted so far. */
  by: string[];
  /** Votes needed to carry it: more than half of the other people in the room. */
  needed: number;
  /** When the vote lapses if it has not carried by then. */
  endsAt: number;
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
}

export type HostAction =
  | { type: 'approve'; playerId: string }
  | { type: 'kick'; playerId: string }
  | { type: 'assignRole'; playerId: string; role: Role | null }
  | { type: 'clearRoles' }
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
  | { type: 'setChat'; enabled: boolean }
  | { type: 'setPublic'; enabled: boolean };

/** Table-talk stickers phones can fire at the TV. Mr. X also has a taunt. */
export const REACTIONS = [
  { id: 'cheer', label: 'Cheers', emoji: '\u{1F942}' },
  { id: 'gasp', label: 'Eek', emoji: '\u{1FAE3}' },
  { id: 'laugh', label: 'Ha ha', emoji: '\u{1F92D}' },
  { id: 'clap', label: 'Respect', emoji: '\u{1FAE1}' },
  { id: 'oops', label: 'Too slow', emoji: '\u{1F40C}' },
  { id: 'nice', label: 'Well played', emoji: '\u{1F3A9}' },
  { id: 'gotcha', label: 'Spotted you', emoji: '\u{1F9D0}' },
  { id: 'tea', label: 'Tea time', emoji: '\u{1FAD6}' },
  { id: 'fire', label: 'On fire', emoji: '\u{1F525}' },
  { id: 'fog', label: 'Lost in fog', emoji: '\u{1F32B}\uFE0F' },
  { id: 'brolly', label: 'Brolly up', emoji: '\u2602\uFE0F' },
  { id: 'crown', label: 'Long live', emoji: '\u{1FAC5}' },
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
  /** Online play: create a room and sit down in it as its host. */
  'online:create': (p: { roomName?: string; name: string; avatar?: string; color?: string; mapId?: MapId; rules?: Partial<Rules>; isPublic?: boolean; captcha?: string; accountToken?: string }, ack: Ack<{ code: string; playerId: string; token: string }>) => void;
  /** Join an open public room, or start one if none is waiting. */
  'quick:play': (p: { name: string; avatar?: string; color?: string; captcha?: string; accountToken?: string; code?: string }, ack: Ack<{ code: string; playerId: string; token: string }>) => void;
  'chat:send': (p: { text: string }, ack: Ack) => void;
  /** Flag a player for the host to review. */
  'player:report': (p: { playerId: string; reason?: string }, ack: Ack) => void;
  'host:auth': (p: { code: string; hostToken: string }, ack: Ack) => void;
  'host:action': (p: HostAction, ack: Ack) => void;
  'player:join': (
    p: { code: string; name: string; avatar?: string; color?: string; requestedRole?: Role; oldToken?: string; accountToken?: string },
    ack: Ack<{ playerId: string; token: string }>,
  ) => void;
  'player:auth': (p: { code: string; playerId: string; token: string }, ack: Ack<{ token?: string }>) => void;
  'player:move': (p: { version: number; to: number; ticket: Ticket }, ack: Ack) => void;
  'player:double': (p: { version: number }, ack: Ack) => void;
  'player:decoy': (p: { station: number }, ack: Ack) => void;
  'player:leave': (ack: Ack) => void;
  'player:react': (p: { kind: ReactionKind }, ack: Ack) => void;
  'team:say': (p: { text: string; ping?: number }, ack: Ack) => void;
  /** The player has finished the role card and starting-station draw. Computer players wait for everyone. */
  'player:ready': (ack: Ack) => void;
  /** Lobby ready-up: tell the room you are happy with the settings as they stand. */
  'lobby:ready': (p: { ready: boolean }, ack: Ack) => void;
  /** A small selfie for private rooms only. null removes it. */
  'friend:request': (p: { playerId: string }, ack: Ack<{ state?: string }>) => void;
  'player:color': (p: { color: string }, ack: Ack) => void;
  'player:photo': (p: { photo: string | null }, ack: Ack) => void;
  /** Start or back a vote to remove a player who has gone quiet. One vote each.*/
  'vote:kick': (p: { playerId: string }, ack: Ack) => void;
  'team:mark': (p: { station: number; mark: TeamMark | null }, ack: Ack) => void;
  spectate: (p: { code: string }, ack: Ack) => void;
}

export interface ServerToClientEvents {
  /** Sent to a signed-in player when a game they were in finishes, so the result screen can celebrate it. */
  'account:earned': (p: { xp: number; total: number; lines: Array<{ label: string; xp: number }>; level: number; levelUp: boolean; newUnlocks: string[]; newAchievements: string[] }) => void;
  view: (v: ClientView) => void;
  toast: (t: { kind: 'info' | 'error' | 'success'; message: string }) => void;
  kicked: () => void;
  'fx:reaction': (r: FxReaction) => void;
  'room:closed': (m: { message: string }) => void;
  'friend:incoming': (m: { playerId: string; name: string; state: string }) => void;
  'chat:message': (m: ChatMessage) => void;
  'chat:history': (m: ChatMessage[]) => void;
  'team:message': (m: TeamMessage) => void;
  'team:history': (m: TeamMessage[]) => void;
  /** The detectives' shared notepad: station number to mark. */
  'team:marks': (m: Record<string, TeamMark>) => void;
}

export const AVATARS = ['hat', 'magnifier', 'badge', 'pipe', 'umbrella', 'key', 'compass', 'lantern', 'mask', 'cab', 'bus', 'tube', 'fox', 'owl', 'cat', 'violin'] as const;
/** The badge only people who found the hidden easter egg can wear. */
export const SECRET_AVATAR = 'secret';
export type AvatarId = (typeof AVATARS)[number];
