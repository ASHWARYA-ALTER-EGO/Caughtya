/** Transport modes that exist on the board as links. */
export type Transport = 'taxi' | 'bus' | 'underground' | 'ferry';
/** Tickets a player can hold. "black" rides any link (incl. ferry) and hides the mode; "double" grants two moves. */
export type Ticket = 'taxi' | 'bus' | 'underground' | 'black' | 'double';
export type Role = 'mrx' | 'detective';
export type Turn = 'mrx' | 'detectives';
export type Phase = 'lobby' | 'playing' | 'paused' | 'finished';
export type Winner = 'mrx' | 'detectives';

export interface BoardStation {
  id: number;
  /** Pixel position on the board image (width x height below). */
  x: number;
  y: number;
  /** Normalised 0-1 position on the image. */
  nx: number;
  ny: number;
  types: Transport[];
  /** True when the marker sits on a painted disc of the supplied board image. */
  snapped?: boolean;
}
export interface BoardLink {
  a: number;
  b: number;
  transport: Transport;
}
export interface BoardData {
  name: string;
  source?: string;
  width: number;
  height: number;
  image?: string;
  /** Dimmed version of the artwork for the dark theme. */
  nightImage?: string;
  /** The artwork is a night scene with its own lights; the client adds the glow treatment. */
  night?: boolean;
  /** What a ticket is called on this map, where it differs (a cable car instead of the underground). */
  labels?: Partial<Record<string, string>>;
  /** The artwork already shows the routes, station discs and numbers, so the game only draws highlights and pins on top. */
  printed?: boolean;
  stations: BoardStation[];
  links: BoardLink[];
}

export interface TicketSet {
  taxi: number;
  bus: number;
  underground: number;
  black: number;
  double: number;
}

export interface Rules {
  /** Total Mr. X travel-log slots (official: 24). */
  rounds: number;
  /** Slots on which Mr. X must reveal (official: 3, 8, 13, 18, 24). */
  revealRounds: number[];
  detectiveTickets: TicketSet;
  mrxTickets: TicketSet;
  /** Classic rule: Mr. X gets one black ticket per detective (overrides mrxTickets.black). */
  blackTicketsPerDetective: boolean;
  /** Detective tickets are handed to Mr. X after use (official rule). */
  detectiveTicketsToMrX: boolean;
  /** Detective ticket counts are visible on the TV / to other players. */
  showDetectiveTickets: boolean;
  /** Mr. X may not stop at a station a detective occupies (official rule). */
  mrxCannotEnterDetectiveStation: boolean;
  /** Mr. X's used ticket type is public (official: yes; black hides the mode). */
  showMrXTicketType: boolean;
  mrxStartStations: number[];
  detectiveStartStations: number[];
  /** Server-authoritative turn timer. */
  timer: TimerRules;
  /** Optional twists that make each game play differently. */
  variety: VarietyRules;
}

/** The "Game variety" switches the host can turn on before a game. */
export interface VarietyRules {
  /** Now and then a round brings a surprise (tube strike, rush hour, fog...). */
  twists: boolean;
  /** Mr. X may plant one false sighting per game; real witnesses also report sightings now and then. */
  decoy: boolean;
  /** A smaller part of the map, so the chase stays close and short. */
  junior: boolean;
}

export type TwistKind = 'tube_strike' | 'rush_hour' | 'taxi_rank' | 'fog' | 'spotlight';
export const TWISTS: Record<TwistKind, { title: string; text: string; icon: string }> = {
  tube_strike: { title: 'Tube strike', text: 'No underground for anyone this round.', icon: 'underground' },
  rush_hour: { title: 'Rush hour', text: 'Every bus ride costs two bus tickets this round.', icon: 'bus' },
  taxi_rank: { title: 'Free taxis', text: 'Detectives ride taxis for free this round.', icon: 'taxi' },
  fog: { title: 'Fog', text: 'Mr. X hides in the fog: no sighting and no ticket shown this round.', icon: 'eye' },
  spotlight: { title: 'Spotlight', text: 'Mr. X is caught in a spotlight: everyone sees where he leaves from.', icon: 'eye' },
};

/** How hard the computer players try. */
export type BotLevel = 'easy' | 'normal' | 'hard';
export const BOT_LEVELS: Array<{ id: BotLevel; label: string; hint: string }> = [
  { id: 'easy', label: 'Easy', hint: 'Makes mistakes. Good for learning.' },
  { id: 'normal', label: 'Normal', hint: 'A fair opponent.' },
  { id: 'hard', label: 'Hard', hint: 'Plays to win, tightly and cleverly.' },
];

export type TimerExpiry = 'end_turn' | 'grace' | 'pause';
export interface TimerRules {
  enabled: boolean;
  detectiveSeconds: number;
  mrxSeconds: number;
  doubleMoveSeconds: number;
  warningSeconds: number;
  onExpire: TimerExpiry;
  graceSeconds: number;
}

/** Summary of one finished game, kept by the server so a room has a history and a scoreboard. */
export interface GameRecord {
  id: string;
  finishedAt: number;
  winner: Winner;
  reason: string;
  rounds: number;
  durationMs: number;
  mrx: string;
  detectives: string[];
  catcher: string | null;
  headline: string;
  /** Mr. X's destination in each round. */
  route: number[];
  /** Season points earned in this game, by player name. */
  points: Record<string, number>;
}

/** Swatches a player can pick as their own colour. */
export const PLAYER_COLORS = ['#e53935', '#fb8c00', '#fdd835', '#7cb342', '#2e9d4f', '#00acc1', '#1e88e5', '#283593', '#8e24aa', '#ec407a', '#6d4c41', '#37474f'];

export interface MrXLogEntry {
  round: number;
  ticket: Ticket; // never "double"; the double ticket is logged as a separate event
  /** Destination station. Private; public only after game over. */
  station?: number;
  /** Station Mr. X left on this move. Public on reveal rounds (the official reveal shows where he was). */
  from?: number;
  revealed: boolean;
  /** Fog twist: the ticket was hidden from the table. */
  fog?: boolean;
}

export interface PlayerPublic {
  id: string;
  name: string;
  role: Role | null;
  avatar: string;
  /** True when this player has a player card, so they can be added as a friend. */
  acct?: boolean;
  /** A small selfie, present only in private rooms. */
  photo?: string;
  approved: boolean;
  connected: boolean;
  isHostPlayer?: boolean;
  /** A computer player controlled by the server. */
  bot?: boolean;
  /** The player's own colour (a swatch from PLAYER_COLORS). */
  color?: string;
  /** Set when this seat belongs to a signed-in account: their level and what they are wearing. */
  level?: number;
  hat?: string;
  frame?: string;
  trail?: string;
  title?: string;
  /** Lobby ready-up: this player has said they are happy with the settings. Bots are always ready. */
  ready?: boolean;
}

export interface DetectivePublic {
  playerId: string;
  station: number;
  tickets: TicketSet | null; // null when hidden by rules
  stuck: boolean;
}

export type GameEvent =
  | { type: 'game_started'; at: number }
  | { type: 'detective_moved'; at: number; round: number; playerId: string; from: number; to: number; ticket: Ticket }
  | { type: 'mrx_moved'; at: number; round: number; ticket: Ticket; revealed: boolean; station?: number }
  | { type: 'mrx_double_move'; at: number; round: number }
  | { type: 'mrx_revealed'; at: number; round: number; station: number }
  | { type: 'detective_stuck'; at: number; round: number; playerId: string }
  | { type: 'turn_skipped'; at: number; round: number; playerId: string; byHost: boolean }
  | { type: 'undo'; at: number }
  | { type: 'paused'; at: number }
  | { type: 'resumed'; at: number }
  | { type: 'game_over'; at: number; winner: Winner; reason: string }
  | { type: 'tickets_reset'; at: number }
  | { type: 'timer_grace'; at: number; round: number; playerId: string; seconds: number }
  | { type: 'timer_expired'; at: number; round: number; playerId: string; action: TimerExpiry }
  | { type: 'twist'; at: number; round: number; kind: TwistKind }
  | { type: 'sighting'; at: number; round: number; station: number };

/** Public, broadcast-safe state. Never contains Mr. X's hidden station. */
export interface PublicGameState {
  version: number;
  phase: Phase;
  round: number;
  /** Whose turn: Mr. X or the detectives. */
  turn: Turn;
  /** Player whose action is awaited (detective id or Mr. X player id). */
  activePlayerId: string | null;
  mrxPlayerId: string;
  detectiveOrder: string[];
  movedThisRound: string[];
  detectives: Record<string, DetectivePublic>;
  /** Mr. X public info: ticket counts (official rules: visible), travel log with hidden stations. */
  mrx: {
    tickets: TicketSet | null; // hidden from everyone but Mr. X
    log: MrXLogEntry[]; // station only where revealed (whole route after game over)
    lastRevealed: { round: number; station: number } | null;
    doubleMoveInProgress: boolean;
    finalStation: number | null; // set only after game over
    /** A witness report for this round. It may be true, or Mr. X's decoy: nobody can tell until the end. */
    sighting: { round: number; station: number } | null;
    /** After game over only: Mr. X's decoy, if he planted one. */
    decoyUsed: { round: number; station: number } | null;
  };
  /** The twist in force this round, if any. */
  twist: { round: number; kind: TwistKind } | null;
  /** Junior mode: the stations in play (everything else is off limits). */
  zone: number[] | null;
  revealRounds: number[];
  rounds: number;
  winner: Winner | null;
  winReason: string | null;
  events: GameEvent[];
  startedAt: number | null;
  turnStartedAt: number | null;
  /** Absolute server-time deadline of the current turn, or null when the timer is off / game paused. */
  turnDeadline: number | null;
  pausedAt: number | null;
}

/** Private state only Mr. X's own device receives. */
export interface MrXPrivateState {
  station: number;
  tickets: TicketSet;
  doubleMoveInProgress: boolean;
  log: Array<Required<MrXLogEntry>>;
  nextReveal: number | null;
  /** The decoy rule is on and Mr. X has not used it yet. */
  decoyAvailable: boolean;
  /** The decoy he planted, if any. */
  decoy: { round: number; station: number } | null;
}

export interface MoveOption {
  to: number;
  transport: Transport;
  /** Tickets that could pay for this link given the player's inventory. */
  tickets: Ticket[];
  /** How many tickets the ride costs (rush hour: 2 for a bus, free taxis: 0). Defaults to 1. */
  cost?: number;
}

export type MoveResult = { ok: true } | { ok: false; error: string };
