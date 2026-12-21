import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import {
  AVATARS,
  PLAYER_COLORS,
  nextMrx,
  chooseDetectiveMove,
  chooseMrXMove,
  toRecord,
  type GameRecord,
  applyDoubleMove,
  applyDecoy,
  applyMove,
  BOARDS,
  MAP_SETUP,
  isMapId,
  startsOn,
  stationOn,
  type MapId,
  canUseDoubleMove,
  createGame,
  defaultRules,
  endGame,
  legalMoves,
  resetTickets,
  setPaused,
  skipTurn,
  toMrXPrivate,
  toPublic,
  validateRules,
  type ClientView,
  type EngineState,
  type HostAction,
  type Identity,
  type KickVote,
  type MoveResult,
  type PlayerPublic,
  type Role,
  type RoomPublicView,
  type BotLevel,
  type Rules,
  type Ticket,
  validateTimer,
  applyTimerExpiry,
  turnDeadline,
} from '@sy/shared';

import { ROOM_CODE_LENGTH } from '@sy/shared';
import { hasContactInfo, isRude } from './security.js';
import type { RoomMirror } from './mirror.js';

export interface Player {
  id: string;
  name: string;
  avatar: string;
  /** A small selfie shown to the others in a private room. Never saved to disk, never used in public rooms. */
  photo?: string;
  role: Role | null;
  approved: boolean;
  token: string;
  /** The signed-in account behind this seat, when there is one. Guests have none. */
  accountId?: string;
  /** A copy of the account's level and outfit, so the lobby draws it without a lookup per frame. */
  look?: { level: number; hat: string; frame: string; trail: string; title: string };
  /** When the token was issued; tokens are replaced after 12 hours. */
  tokenAt?: number;
  /** The previous token stays valid for a few minutes so a second open tab is not logged out. */
  prevToken?: string;
  prevUntil?: number;
  sockets: Set<string>;
  joinedAt: number;
  /** Lobby ready-up: this player is happy with the settings as they stand. Cleared when a setting changes. */
  lobbyReady?: boolean;
  /** Computer player: never connects, the server plays its turns. */
  bot?: boolean;
  color?: string;
}

export interface Room {
  /** Runtime only: when the last person left the room, to close empty rooms quickly. */
  emptySince?: number;
  /** True when the host picked Mr. X by hand (the wheel). Otherwise every game draws Mr. X at random. */
  rolesChosen?: boolean;
  code: string;
  name: string;
  hostToken: string;
  hostSockets: Set<string>;
  spectatorSockets: Set<string>;
  players: Map<string, Player>;
  rules: Rules;
  game: EngineState | null;
  /** Previous engine states for undo (most recent last). */
  history: EngineState[];
  /** Summaries of finished games, oldest first. */
  records: GameRecord[];
  mapId: MapId;
  /** Game night: games in a season (0 = single games). */
  seasonGames: number;
  botLevel: BotLevel;
  /** Online play: the player (not a separate TV) who runs the room. Handed over if they leave. */
  hostPlayerId: string | null;
  /** When the host player last had a connection; used to pass the room on. */
  hostLastSeen: number;
  isPublic: boolean;
  chatEnabled: boolean;
  reports: Array<{ by: string; target: string; reason: string; at: number }>;
  createdAt: number;
  updatedAt: number;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_PLAYERS = 12;
const MAX_HISTORY = 60;
const ROOM_TTL_MS = 6 * 60 * 60 * 1000;
/** An abandoned room (nobody connected) is removed after this long. */
const EMPTY_TTL_MS = 30 * 60 * 1000;
/** The host player is replaced when they have been gone this long. */
const HOST_GONE_MS = 45 * 1000;
const MAX_ROOMS = 2000;
const PUBLIC_MAX = 8;

function token(bytes = 24): string {
  return randomBytes(bytes).toString('base64url');
}

/** Very small profanity check for names (leet-speak and separators removed). */
export function isRudeName(name: string): boolean {
  return isRude(name) || hasContactInfo(name);
}

function sanitizeName(raw: unknown, fallback: string, max = 24): string {
  const s = String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, max);
  return s || fallback;
}

type Serialized = Omit<Room, 'players' | 'hostSockets' | 'spectatorSockets'> & { players: Array<Omit<Player, 'sockets'>> };

export class RoomManager {
  readonly rooms = new Map<string, Room>();
  private readonly dir: string;
  private saveTimers = new Map<string, NodeJS.Timeout>();
  /** Players who finished the opening role card and draw, per game. Not saved: it only matters in the first seconds. */
  private readyPlayers = new Map<string, Set<string>>();
  /**
   * Running vote-kicks: room code, then the player being voted on. Deliberately not saved with the room.
   * A vote is a thing of the moment, and one that outlived a server restart would be a nasty surprise.
   */
  private kickVotes = new Map<string, Map<string, { by: Set<string>; at: number }>>();
  /** Optional second copy of saved rooms (Redis). */
  mirror: RoomMirror | null = null;

  /** Set by the server: whether the classic map may be chosen. */
  classicAllowed: () => boolean = () => false;
  constructor(dataDir: string) {
    this.dir = dataDir;
    mkdirSync(this.dir, { recursive: true });
    this.load();
    setInterval(() => this.sweep(), 10 * 60 * 1000).unref();
  }

  // ---------- persistence ----------
  /** Brings back rooms that exist in the mirror but not on this disk (a new server, or a lost disk). */
  async restoreFromMirror(): Promise<number> {
    if (!this.mirror) return 0;
    let n = 0;
    for (const json of await this.mirror.loadAll()) {
      try {
        const code = (JSON.parse(json) as { code?: string }).code;
        if (!code || this.rooms.has(code) || !/^[A-Z0-9]+$/.test(code)) continue;
        writeFileSync(join(this.dir, `${code}.json`), json);
        n++;
      } catch {
        /* skip a bad entry */
      }
    }
    if (n) this.load();
    return n;
  }

  private load() {
    for (const f of readdirSync(this.dir)) {
      if (!f.endsWith('.json')) continue;
      if (this.rooms.has(f.slice(0, -5))) continue;
      try {
        const s = JSON.parse(readFileSync(join(this.dir, f), 'utf8')) as Serialized;
        if (Date.now() - s.updatedAt > ROOM_TTL_MS) {
          unlinkSync(join(this.dir, f));
          continue;
        }
        // Migrate rules saved by older versions (new fields get their defaults).
        const rules = { ...defaultRules(), ...s.rules, timer: { ...defaultRules().timer, ...(s.rules?.timer ?? {}) }, variety: { ...defaultRules().variety, ...(s.rules?.variety ?? {}) } } as Rules;
        let game = s.game ? ({ ...s.game, rules: { ...rules, ...s.game.rules, timer: { ...rules.timer, ...(s.game.rules?.timer ?? {}) }, variety: { ...rules.variety, ...(s.game.rules?.variety ?? {}) } }, pausedAt: s.game.pausedAt ?? null, graceUsed: s.game.graceUsed ?? false } as EngineState) : null;
        if (game && game.phase === 'playing') {
          game = setPaused(game, true);
          // The time the server was down must not eat the turn clock: count the pause from the last save.
          game.pausedAt = Math.min(game.pausedAt ?? s.updatedAt, s.updatedAt);
        }
        const room: Room = {
          ...s,
          records: s.records ?? [],
          mapId: isMapId(s.mapId) ? s.mapId : 'classic',
          seasonGames: Number.isInteger(s.seasonGames) ? s.seasonGames : 0,
          botLevel: s.botLevel === 'easy' || s.botLevel === 'hard' ? s.botLevel : 'normal',
          hostPlayerId: s.hostPlayerId ?? null,
          hostLastSeen: Date.now(),
          isPublic: s.isPublic === true,
          chatEnabled: s.chatEnabled !== false,
          reports: s.reports ?? [],
          rules,
          game,
          hostSockets: new Set(),
          spectatorSockets: new Set(),
          players: new Map(s.players.map((p) => [p.id, { ...p, sockets: new Set<string>() }])),
        };
        this.rooms.set(room.code, room);
      } catch (e) {
        console.warn('Could not load room file', f, e);
      }
    }
    if (this.rooms.size) console.log(`Restored ${this.rooms.size} room(s) from disk`);
  }

  /** Set by the server: called once when a game finishes, so accounts can be given their experience. */
  onGameFinished?: (room: Room, game: EngineState) => void;

  /** Keep the game history in step with the game: add a record when a game finishes, drop it if that is undone. */
  private syncRecords(room: Room) {
    const g = room.game;
    if (g && g.phase === 'finished' && g.startedAt) {
      const id = String(g.startedAt);
      if (room.records.some((r) => r.id === id)) return;
      const nameOf = (pid: string) => room.players.get(pid)?.name ?? 'Player';
      const finishedAt = g.events.length ? g.events[g.events.length - 1].at : Date.now();
      room.records.push(toRecord(toPublic(g), nameOf, finishedAt, this.boardOf(room)));
      if (room.records.length > 50) room.records.shift();
      // Exactly once per finished game, and never again if the same game is loaded from disk.
      try {
        this.onGameFinished?.(room, g);
      } catch (e) {
        console.warn('could not award experience', (e as Error).message);
      }
    } else if (g && g.startedAt) {
      const id = String(g.startedAt);
      room.records = room.records.filter((r) => r.id !== id);
    }
  }

  private scheduleSave(room: Room) {
    this.syncRecords(room);
    room.updatedAt = Date.now();
    const existing = this.saveTimers.get(room.code);
    if (existing) clearTimeout(existing);
    this.saveTimers.set(
      room.code,
      setTimeout(() => {
        this.saveTimers.delete(room.code);
        this.writeRoom(room);
      }, 250),
    );
  }

  private writeRoom(room: Room) {
    const s: Serialized = {
      code: room.code,
      name: room.name,
      hostToken: room.hostToken,
      rules: room.rules,
      game: room.game,
      history: room.history,
      records: room.records,
      mapId: room.mapId,
      seasonGames: room.seasonGames,
      botLevel: room.botLevel,
      hostPlayerId: room.hostPlayerId,
      hostLastSeen: room.hostLastSeen,
      isPublic: room.isPublic,
      chatEnabled: room.chatEnabled,
      reports: room.reports,
      createdAt: room.createdAt,
      updatedAt: room.updatedAt,
      players: [...room.players.values()].map(({ sockets: _s, photo: _ph, ...p }) => p),
    };
    try {
      const json = JSON.stringify(s);
      writeFileSync(join(this.dir, `${room.code}.json`), json);
      this.mirror?.save(room.code, json);
    } catch (e) {
      console.warn('Could not save room', room.code, e);
    }
  }

  /**
   * Rooms that should be closed now, to keep the server small and cheap:
   *  - nobody connected for 2 minutes in a lobby that never started (15 min after a game, 1 hour in a live game);
   *  - a lobby where nobody else joined within 10 minutes of being made;
   *  - a lobby that has not started after 30 minutes without any activity.
   * The caller tells the people in them, then calls destroy().
   */
  idleRooms(now = Date.now()): Array<{ room: Room; message: string }> {
    const out: Array<{ room: Room; message: string }> = [];
    for (const room of this.rooms.values()) {
      const humans = [...room.players.values()].filter((p) => !p.bot);
      const live = humans.filter((p) => p.sockets.size > 0).length;
      if (live === 0) room.emptySince ??= now;
      else room.emptySince = undefined;
      const started = room.records.length > 0 || !!room.game;
      const running = !!room.game && room.game.phase !== 'finished';
      const grace = running ? 60 * 60_000 : started ? 15 * 60_000 : 2 * 60_000;
      if (live === 0 && room.emptySince && now - room.emptySince > grace) {
        out.push({ room, message: 'The room was closed because nobody was in it.' });
      } else if (!started && live === 1 && humans.length <= 1 && now - room.createdAt > 10 * 60_000) {
        out.push({ room, message: 'The room was closed because nobody joined in time. Start a new one any time.' });
      } else if (!started && now - room.updatedAt > 30 * 60_000) {
        out.push({ room, message: 'The room was closed because the game did not start. Start a new one any time.' });
      }
    }
    return out;
  }

  private sweep() {
    const now = Date.now();
    for (const room of this.rooms.values()) {
      const empty = [...room.players.values()].every((p) => p.sockets.size === 0 || p.bot);
      if (empty && (now - room.updatedAt > EMPTY_TTL_MS || now - room.updatedAt > ROOM_TTL_MS)) this.destroy(room.code);
    }
  }

  destroy(code: string) {
    this.rooms.delete(code);
    this.mirror?.remove(code);
    try {
      unlinkSync(join(this.dir, `${code}.json`));
    } catch {
      /* no file */
    }
  }

  // ---------- room lifecycle ----------
  /** Creates a room with the host's chosen map and rules. Unknown or invalid settings are rejected, never guessed. */
  create(roomName?: string, mapId?: unknown, rulePatch?: unknown, seasonGames?: unknown): { ok: true; room: Room } | { ok: false; error: string } {
    let code = '';
    do {
      code = Array.from({ length: ROOM_CODE_LENGTH }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join('');
    } while (this.rooms.has(code));
    const room: Room = {
      code,
      name: sanitizeName(roomName, 'Caughtya', 40),
      hostToken: token(),
      hostSockets: new Set(),
      spectatorSockets: new Set(),
      players: new Map(),
      rules: defaultRules(),
      game: null,
      history: [],
      records: [],
      mapId: mapId === 'classic' && this.classicAllowed() ? 'classic' : mapId === 'rivercity' ? 'rivercity' : 'illustrated',
      seasonGames: Math.max(0, Math.min(20, Math.round(Number(seasonGames) || 0))),
      botLevel: 'normal',
      hostPlayerId: null,
      hostLastSeen: Date.now(),
      isPublic: false,
      chatEnabled: true,
      reports: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    if (rulePatch && typeof rulePatch === 'object') {
      const allowed = Object.keys(defaultRules()) as Array<keyof Rules>;
      const merged = { ...room.rules } as Rules;
      for (const k of allowed) if (k in (rulePatch as object)) (merged as unknown as Record<string, unknown>)[k] = (rulePatch as Record<string, unknown>)[k];
      const err = validateRules(merged);
      if (err) return { ok: false, error: err };
      room.rules = merged;
    }
    this.rooms.set(code, room);
    this.scheduleSave(room);
    return { ok: true, room };
  }

  /** Online play: make a room and seat its creator as the host player. */
  createOnline(roomName: unknown, name: unknown, avatar: unknown, color: unknown, mapId: unknown, rules: unknown, isPublic = false): { ok: true; room: Room; player: Player } | { ok: false; error: string } {
    if (this.rooms.size >= MAX_ROOMS) return { ok: false, error: 'The service is busy right now. Try again in a few minutes.' };
    const made = this.create(typeof roomName === 'string' ? roomName : undefined, mapId, rules, 0);
    if (!made.ok) return made;
    const j = this.join(made.room, name, avatar, null, color);
    if (!j.ok) {
      this.destroy(made.room.code);
      return j;
    }
    made.room.hostPlayerId = j.player.id;
    made.room.isPublic = isPublic;
    made.room.chatEnabled = true; // public chat is on too: every message goes through the language filter and links and contact details are refused
    this.scheduleSave(made.room);
    return { ok: true, room: made.room, player: j.player };
  }

  /** Rooms strangers can join: public, still in the lobby, with space and somebody actually connected. */
  listPublic(): Array<{ code: string; name: string; players: number; max: number; faces: Array<{ avatar: string; color?: string }>; map: string; age: number }> {
    const out: Array<{ code: string; name: string; players: number; max: number; faces: Array<{ avatar: string; color?: string }>; map: string; age: number }> = [];
    for (const r of this.rooms.values()) {
      if (!r.isPublic || r.game) continue;
      const humans = [...r.players.values()].filter((p) => !p.bot);
      if (humans.length === 0 || humans.length >= PUBLIC_MAX || !humans.some((p) => p.sockets.size > 0)) continue;
      out.push({ code: r.code, name: r.name, players: humans.length, max: PUBLIC_MAX, faces: humans.slice(0, 6).map((p) => ({ avatar: p.avatar, ...(p.color ? { color: p.color } : {}) })), map: String(r.mapId), age: Math.round((Date.now() - r.createdAt) / 60_000) });
    }
    return out.sort((a, b) => b.players - a.players);
  }

  /** The fullest open public room, if any. */
  findQuickRoom(): Room | undefined {
    const first = this.listPublic()[0];
    return first ? this.rooms.get(first.code) : undefined;
  }

  isHostPlayer(room: Room, playerId: string): boolean {
    return room.hostPlayerId === playerId;
  }

  /** Passes the room to the longest-seated connected human when the host player has been gone for a while. Returns true on a change. */
  checkHost(room: Room, now = Date.now()): boolean {
    const host = room.hostPlayerId ? room.players.get(room.hostPlayerId) : undefined;
    if (host && host.sockets.size > 0) {
      room.hostLastSeen = now;
      return false;
    }
    if (host && now - room.hostLastSeen < HOST_GONE_MS) return false;
    const heir = [...room.players.values()].filter((p) => !p.bot && p.sockets.size > 0 && p.id !== host?.id).sort((a, b) => a.joinedAt - b.joinedAt)[0];
    if (!heir) return false;
    room.hostPlayerId = heir.id;
    room.hostLastSeen = now;
    this.scheduleSave(room);
    return true;
  }

  /** A player flags someone for the host. Returns how many different people have reported them. */
  report(room: Room, byId: string, targetId: string, reason: unknown): { ok: true; count: number } | { ok: false; error: string } {
    if (byId === targetId) return { ok: false, error: 'You cannot report yourself' };
    if (!room.players.has(targetId) || !room.players.has(byId)) return { ok: false, error: 'No such player' };
    if (room.reports.some((r) => r.by === byId && r.target === targetId)) return { ok: false, error: 'You already reported this player' };
    room.reports.push({ by: byId, target: targetId, reason: String(reason ?? '').slice(0, 120), at: Date.now() });
    if (room.reports.length > 200) room.reports.shift();
    this.scheduleSave(room);
    return { ok: true, count: new Set(room.reports.filter((r) => r.target === targetId).map((r) => r.by)).size };
  }

  get(code: string): Room | undefined {
    return this.rooms.get(String(code ?? '').toUpperCase().trim());
  }

  /**
   * A public game that one person opened gets computer detectives straight away, so nobody waits in an
   * empty room. Each real player who joins later takes the seat of one of them.
   */
  seedBots(room: Room, count = 3): void {
    if (!room.isPublic || room.game) return;
    for (let i = 0; i < count; i++) if (!this.makeBot(room, 'detective').ok) break;
    this.scheduleSave(room);
  }

  /** Frees one computer seat in a lobby for a person who is joining. Returns true when one went. */
  private yieldBotSeat(room: Room): boolean {
    if (room.game && room.game.phase !== 'finished') return false;
    const bots = [...room.players.values()].filter((p) => p.bot).sort((a, b) => b.joinedAt - a.joinedAt);
    const gone = bots.find((b) => b.role !== 'mrx') ?? bots[0];
    if (!gone) return false;
    room.players.delete(gone.id);
    return true;
  }

  join(room: Room, name: unknown, avatar: unknown, requestedRole: unknown, color?: unknown, oldToken?: unknown): { ok: true; player: Player } | { ok: false; error: string } {
    // In a public lobby a real person always beats a computer detective to the seat.
    if (room.isPublic && !room.game) this.yieldBotSeat(room);
    if (room.players.size >= (room.isPublic ? PUBLIC_MAX : MAX_PLAYERS)) return { ok: false, error: 'This room is full' };
    const cleanName = sanitizeName(name, `Player ${room.players.size + 1}`);
    if (isRudeName(cleanName)) return { ok: false, error: 'Please pick a friendlier name.' };
    const same = [...room.players.values()].find((p) => p.name.toLowerCase() === cleanName.toLowerCase());
    if (same) {
      // The same friend coming back (lost their saved seat, new tab, cleared storage): hand the seat back
      // when nobody is connected on it, or when they still hold its old token.
      if (!same.bot &&(same.sockets.size === 0 || (typeof oldToken === 'string' && oldToken === same.token))) {
        same.prevToken = same.token;
        same.prevUntil = Date.now() + 10 * 60_000;
        same.token = token();
        same.tokenAt = Date.now();
        this.scheduleSave(room);
        return { ok: true, player: same };
      }
      return { ok: false, error: 'Someone is playing as that name right now. Pick another name.' };
    }
    const role: Role | null = requestedRole === 'mrx' || requestedRole === 'detective' ? requestedRole : null;
    const player: Player = {
      id: token(9),
      name: cleanName,
      avatar: [...(AVATARS as readonly string[]), 'secret', 'booth'].includes(String(avatar)) ? String(avatar) : AVATARS[room.players.size % AVATARS.length],
      role: !room.game || room.game.phase === 'finished' ? role : null,
      color: this.pickColor(room, color),
      approved: true,
      token: token(),
      tokenAt: Date.now(),
      sockets: new Set(),
      joinedAt: Date.now(),
    };
    room.players.set(player.id, player);
    this.scheduleSave(room);
    return { ok: true, player };
  }

  /** The board this room plays on. */
  boardOf(room: Room) {
    return BOARDS[room.mapId];
  }

  /** Room rules with the start-station lists written in this map's own station numbers. */
  private rulesFor(room: Room): Rules {
    const own = MAP_SETUP[room.mapId];
    // A map with its own schedule uses it, unless the host has already changed the rounds or reveals.
    const d = defaultRules();
    const untouched = room.rules.rounds === d.rounds && room.rules.revealRounds.join() === d.revealRounds.join();
    return {
      ...room.rules,
      mrxStartStations: startsOn(room.mapId, 'mrx', room.rules.mrxStartStations),
      detectiveStartStations: startsOn(room.mapId, 'detective', room.rules.detectiveStartStations),
      ...(own && untouched ? { revealRounds: [...own.revealRounds] } : {}),
    };
  }

  /** Gives a joiner their preferred swatch, or the first free one if somebody already has it. */
  private pickColor(room: Room, want: unknown): string {
    const taken = new Set([...room.players.values()].map((p) => p.color));
    const palette = PLAYER_COLORS as readonly string[];
    if (typeof want === 'string' && palette.includes(want) && !taken.has(want)) return want;
    return palette.find((c) => !taken.has(c)) ?? palette[room.players.size % palette.length];
  }

  private nextMrx(room: Room): Player | undefined {
    return nextMrx([...room.players.values()], room.records);
  }

  /** Writes everything to disk right now (used when the server is shutting down). */
  flushAll() {
    for (const [code, t] of this.saveTimers) {
      clearTimeout(t);
      this.saveTimers.delete(code);
    }
    for (const room of this.rooms.values()) this.writeRoom(room);
  }

  private makeBot(room: Room, role: Role): MoveResult {
    if (room.players.size >= MAX_PLAYERS) return { ok: false, error: 'This room is full' };
    const taken = new Set([...room.players.values()].map((p) => p.name.toLowerCase()));
    const pool = ['Holmes', 'Watson', 'Lestrade', 'Gregson', 'Hopkins', 'Bradstreet', 'Mycroft', 'Hudson', 'Adler', 'Moriarty', 'Baskerville', 'Gladstone'];
    const name = pool.find((n) => !taken.has(n.toLowerCase())) ?? `Bot ${room.players.size + 1}`;
    const avatars = AVATARS as readonly string[];
    const bot: Player = {
      id: token(9),
      name,
      avatar: avatars[Math.floor(Math.random() * avatars.length)],
      role,
      approved: true,
      token: token(),
      sockets: new Set(),
      joinedAt: Date.now(),
      bot: true,
    };
    room.players.set(bot.id, bot);
    return { ok: true };
  }

  /**
   * Plays one move for a computer player whose turn it is, after a short human-like pause.
   * Called every second by the server. Returns true when the room changed.
   */
  /** A human is ready once their role card and starting-station draw are done. */
  markReady(room: Room, playerId: string) {
    const key = `${room.code}:${room.game?.startedAt ?? 0}`;
    const set = this.readyPlayers.get(key) ?? new Set<string>();
    set.add(playerId);
    this.readyPlayers.set(key, set);
    if (this.readyPlayers.size > 40) this.readyPlayers.delete(this.readyPlayers.keys().next().value as string);
  }

  /** Computer players hold back until every person has seen their role, but never longer than 45 seconds. */
  private humansReady(room: Room, now: number): boolean {
    const g = room.game;
    if (!g || !g.startedAt) return true;
    if (g.round > 1 || g.mrx.log.length > 1 || now - g.startedAt > 45_000) return true;
    const humans = [...room.players.values()].filter((p) => !p.bot && p.approved && (p.id === g.mrxPlayerId || g.detectives[p.id]));
    if (!humans.length) return now - g.startedAt > 7000; // long enough for the TV draw
    const ready = this.readyPlayers.get(`${room.code}:${g.startedAt}`);
    return humans.every((h) => ready?.has(h.id));
  }

  botStep(room: Room, now = Date.now()): boolean {
    const g = room.game;
    if (!g || g.phase !== 'playing' || !g.activePlayerId) return false;
    const pid = g.activePlayerId;
    if (!room.players.get(pid)?.bot) return false;
    if (!this.humansReady(room, now)) return false;
    const delay = 1500 + ((g.version * 2654435761) % 1700);
    if (now - (g.turnStartedAt ?? 0) < delay) return false;

    if (pid === g.mrxPlayerId) {
      const plan = chooseMrXMove(g, this.boardOf(room), Math.random, room.botLevel);
      if (!plan) return this.hostAction(room, { type: 'skipTurn' }).ok;
      if (plan.wantDouble) return this.doubleMove(room, pid, g.version).ok;
      return this.move(room, pid, g.version, plan.move.to, plan.move.ticket).ok;
    }
    const choice = chooseDetectiveMove(g, this.boardOf(room), pid, Math.random, room.botLevel);
    if (!choice) return this.hostAction(room, { type: 'skipTurn' }).ok;
    const res = this.move(room, pid, g.version, choice.to, choice.ticket);
    if (!res.ok) return this.hostAction(room, { type: 'skipTurn' }).ok;
    return true;
  }

  authPlayer(room: Room, playerId: string, tok: string): Player | null {
    const p = room.players.get(String(playerId));
    if (!p) return null;
    const ok = p.token === tok || (!!p.prevToken && p.prevToken === tok && Date.now() < (p.prevUntil ?? 0));
    return ok ? p : null;
  }

  /** Replaces a player's token when it is more than 12 hours old. Returns the new one, or null when nothing changed. */
  rotateToken(p: Player, room: Room, now = Date.now()): string | null {
    if (now - (p.tokenAt ?? p.joinedAt) < 12 * 3600_000) return null;
    p.prevToken = p.token;
    p.prevUntil = now + 10 * 60_000;
    p.token = token();
    p.tokenAt = now;
    this.scheduleSave(room);
    return p.token;
  }

  // ---------- host actions ----------
  /** Host actions that change what people agreed to when they readied up. */
  private static readonly UNREADYING: ReadonlySet<HostAction['type']> = new Set([
    'updateRules', 'updateTimer', 'setMap', 'setSeason', 'setBotLevel', 'setPublic', 'assignRole', 'setOrder',
  ]);

  hostAction(room: Room, action: HostAction): MoveResult {
    const res = this.applyHostAction(room, action);
    if (res.ok) {
      if (RoomManager.UNREADYING.has(action.type)) this.clearLobbyReady(room);
      if (action.type === 'start') {
        this.clearLobbyReady(room);
        this.kickVotes.delete(room.code);
      }
      this.scheduleSave(room);
    }
    return res;
  }

  private pushHistory(room: Room) {
    if (!room.game) return;
    room.history.push(room.game);
    if (room.history.length > MAX_HISTORY) room.history.shift();
  }

  private applyHostAction(room: Room, a: HostAction): MoveResult {
    const inLobby = !room.game || room.game.phase === 'finished';
    switch (a.type) {
      case 'approve': {
        const p = room.players.get(String(a.playerId));
        if (!p) return { ok: false, error: 'No such player' };
        p.approved = true;
        if (p.role === 'mrx') {
          const other = [...room.players.values()].find((o) => o.id !== p.id && o.approved && o.role === 'mrx');
          if (other?.bot) other.role = 'detective';
          else if (other) p.role = 'detective';
        }
        return { ok: true };
      }
      case 'kick': {
        const p = room.players.get(String(a.playerId));
        if (!p) return { ok: false, error: 'No such player' };
        if (room.game && room.game.phase !== 'finished' && (room.game.mrxPlayerId === p.id || room.game.detectives[p.id]))
          return { ok: false, error: 'Players in a running game cannot be removed. End the game first.' };
        room.players.delete(p.id);
        return { ok: true };
      }
      case 'assignRole': {
        if (!inLobby) return { ok: false, error: 'Roles are locked while a game is running' };
        const p = room.players.get(String(a.playerId));
        if (!p) return { ok: false, error: 'No such player' };
        if (a.role !== 'mrx' && a.role !== 'detective' && a.role !== null) return { ok: false, error: 'Bad role' };
        if (a.role === 'mrx') for (const o of room.players.values()) if (o.role === 'mrx') o.role = 'detective';
        room.rolesChosen = true;
        p.role = a.role;
        if (a.role) p.approved = true;
        return { ok: true };
      }
      case 'clearRoles': {
        if (!inLobby) return { ok: false, error: 'Roles are locked while a game is running' };
        for (const o of room.players.values()) o.role = null;
        room.rolesChosen = false;
        return { ok: true };
      }
      case 'setOrder': {
        if (!inLobby) return { ok: false, error: 'Order is locked while a game is running' };
        if (!Array.isArray(a.playerIds)) return { ok: false, error: 'Bad order' };
        const ids = a.playerIds.map(String).filter((id) => room.players.has(id));
        const reordered = new Map<string, Player>();
        for (const id of ids) reordered.set(id, room.players.get(id)!);
        for (const [id, p] of room.players) if (!reordered.has(id)) reordered.set(id, p);
        room.players = reordered;
        return { ok: true };
      }
      case 'updateRules': {
        if (!inLobby) return { ok: false, error: 'Rules are locked while a game is running' };
        if (!a.rules || typeof a.rules !== 'object') return { ok: false, error: 'Bad rules' };
        this.clearFinished(room);
        const allowed = Object.keys(defaultRules()) as Array<keyof Rules>;
        const merged = { ...room.rules } as Rules;
        for (const k of allowed) if (k in a.rules) (merged as unknown as Record<string, unknown>)[k] = (a.rules as Record<string, unknown>)[k];
        const err = validateRules(merged);
        if (err) return { ok: false, error: err };
        room.rules = merged;
        return { ok: true };
      }
      case 'setBotLevel': {
        if (a.level !== 'easy' && a.level !== 'normal' && a.level !== 'hard') return { ok: false, error: 'Unknown difficulty' };
        room.botLevel = a.level;
        return { ok: true };
      }
      case 'setChat':
        room.chatEnabled = !!a.enabled;
        return { ok: true };
      case 'setPublic':
        if (room.game && room.game.phase !== 'finished') return { ok: false, error: 'Change this between games' };
        room.isPublic = !!a.enabled;
        if (room.isPublic) {
          for (const pl of room.players.values()) delete pl.photo;
        }
        return { ok: true };
      case 'setSeason': {
        this.clearFinished(room);
        const n = Math.max(0, Math.min(20, Math.round(Number(a.games) || 0)));
        room.seasonGames = n;
        return { ok: true };
      }
      case 'newSeason': {
        room.records = [];
        this.clearFinished(room);
        return { ok: true };
      }
      case 'nextGame': {
        if (!room.game || room.game.phase !== 'finished') return { ok: false, error: 'Finish the current game first' };
        const next = this.nextMrx(room);
        if (!next) return { ok: false, error: 'Nobody is seated' };
        for (const p of room.players.values()) if (p.approved) p.role = p.id === next.id ? 'mrx' : 'detective';
        room.game = null;
        room.history = [];
        return this.applyHostAction(room, { type: 'start' });
      }
      case 'setMap': {
        if (!inLobby) return { ok: false, error: 'The map can only be changed in the lobby' };
        if (!isMapId(a.mapId)) return { ok: false, error: 'Unknown map' };
        if (a.mapId === 'classic' && !this.classicAllowed()) return { ok: false, error: 'That map is switched off for now' };
        this.clearFinished(room);
        room.mapId = a.mapId;
        return { ok: true };
      }
      case 'addBot': {
        if (!inLobby) return { ok: false, error: 'Computer players can only be added in the lobby' };
        this.clearFinished(room);
        const role: Role = a.role === 'mrx' ? 'mrx' : 'detective';
        if (role === 'mrx' && [...room.players.values()].some((p) => p.role === 'mrx' && p.approved)) return { ok: false, error: 'Mr. X is already assigned' };
        return this.makeBot(room, role);
      }
      case 'fillBots': {
        if (!inLobby) return { ok: false, error: 'Computer players can only be added in the lobby' };
        this.clearFinished(room);
        // People who joined without a role play as detectives.
        for (const p of room.players.values()) if (p.approved && !p.role) p.role = 'detective';
        const have = () => [...room.players.values()].filter((p) => p.approved);
        if (!have().some((p) => p.role === 'mrx')) {
          const r = this.makeBot(room, 'mrx');
          if (!r.ok) return r;
        }
        while (have().filter((p) => p.role === 'detective').length < 3) {
          const r = this.makeBot(room, 'detective');
          if (!r.ok) return r;
        }
        return { ok: true };
      }
      case 'rename':
        room.name = sanitizeName(a.name, room.name, 40);
        return { ok: true };
      case 'updateTimer': {
        if (!a.timer || typeof a.timer !== 'object') return { ok: false, error: 'Bad timer settings' };
        const merged = { ...room.rules.timer, ...a.timer };
        const err = validateTimer(merged);
        if (err) return { ok: false, error: err };
        room.rules = { ...room.rules, timer: merged };
        if (room.game && room.game.phase !== 'finished') {
          const g = structuredClone(room.game);
          g.rules.timer = merged;
          g.version += 1;
          g.graceUsed = false;
          if (g.phase === 'playing') g.turnStartedAt = Date.now();
          room.game = g;
        }
        return { ok: true };
      }
      case 'start': {
        if (room.game && room.game.phase !== 'finished') return { ok: false, error: 'A game is already running' };
        const approved = [...room.players.values()].filter((p) => p.approved);
        // Unless the host spun the wheel, everybody is drawn afresh: Mr. X is random among the people who have been him least.
        if (!room.rolesChosen && approved.length >= 2) {
          for (const p of approved) p.role = null;
          const humans = approved.filter((p) => !p.bot);
          const pool = humans.length ? humans : approved;
          const times = (p: Player) => room.records.filter((r) => r.mrx === p.name).length;
          const least = Math.min(...pool.map(times));
          const fair = pool.filter((p) => times(p) === least);
          fair[Math.floor(Math.random() * fair.length)].role = 'mrx';
        }
        room.rolesChosen = false;
        if (approved.some((p) => p.role === 'mrx')) for (const p of approved) if (!p.role) p.role = 'detective';
        const mrx = approved.find((p) => p.role === 'mrx');
        const detectives = approved.filter((p) => p.role === 'detective');
        if (!mrx) return { ok: false, error: 'Assign a Mr. X first' };
        if (detectives.length < 1) return { ok: false, error: 'Need at least one detective' };
        try {
          room.game = createGame({ rules: this.rulesFor(room), mrxPlayerId: mrx.id, detectiveIds: detectives.map((d) => d.id), board: this.boardOf(room) });
        } catch (e) {
          return { ok: false, error: (e as Error).message };
        }
        room.history = [];
        return { ok: true };
      }
      case 'pause':
        if (!room.game) return { ok: false, error: 'No game' };
        room.game = setPaused(room.game, true);
        return { ok: true };
      case 'resume':
        if (!room.game) return { ok: false, error: 'No game' };
        room.game = setPaused(room.game, false);
        return { ok: true };
      case 'undo': {
        let prev = room.history.pop();
        if (!prev) return { ok: false, error: 'Nothing to undo' };
        // With computer players, "undo" should take back the last human move too, not just a bot's reply.
        while (room.history.length && prev.activePlayerId && room.players.get(prev.activePlayerId)?.bot) prev = room.history.pop()!;
        const now = Date.now();
        const restored = structuredClone(prev);
        restored.version = (room.game?.version ?? prev.version) + 1; // versions only ever increase, so stale clients cannot replay
        // The old turn clock is long gone: start this turn fresh, otherwise the timer would already be expired.
        restored.turnStartedAt = now;
        restored.graceUsed = false;
        restored.pausedAt = restored.phase === 'paused' ? now : null;
        restored.events.push({ type: 'undo', at: now });
        room.game = restored;
        return { ok: true };
      }
      case 'skipTurn': {
        if (!room.game) return { ok: false, error: 'No game' };
        if (room.game.phase === 'playing' && room.game.turn === 'mrx') return this.autoPlayMrX(room) ? { ok: true } : { ok: false, error: 'Mr. X has no legal move' };
        const r = skipTurn(room.game, this.boardOf(room), true);
        if (!r.result.ok) return r.result;
        this.pushHistory(room);
        room.game = r.state;
        return { ok: true };
      }
      case 'end': {
        if (!room.game) return { ok: false, error: 'No game' };
        const winner = a.winner === 'mrx' || a.winner === 'detectives' ? a.winner : 'detectives';
        this.pushHistory(room);
        room.game = endGame(room.game, winner, 'The host ended the game');
        return { ok: true };
      }
      case 'restart':
        room.game = null;
        room.history = [];
        return { ok: true };
      case 'resetTickets':
        if (!room.game) return { ok: false, error: 'No game' };
        this.pushHistory(room);
        room.game = resetTickets(room.game);
        return { ok: true };
      default:
        return { ok: false, error: 'Unknown action' };
    }
  }

  /** Leaving a finished game for the lobby: drop it so its replay and cut-scene never come back. */
  private clearFinished(room: Room) {
    if (room.game?.phase === 'finished') {
      room.game = null;
      room.history = [];
    }
  }

  // ---------- player actions ----------
  move(room: Room, playerId: string, version: unknown, to: unknown, ticket: unknown): MoveResult {
    if (!room.game) return { ok: false, error: 'No game' };
    if (version !== room.game.version) return { ok: false, error: 'The board changed. Check your options and try again.' };
    const t = String(ticket) as Ticket;
    const r = applyMove(room.game, this.boardOf(room), playerId, Number(to), t);
    if (!r.result.ok) return r.result;
    this.pushHistory(room);
    room.game = r.state;
    this.scheduleSave(room);
    return { ok: true };
  }

  /** Decoy rule: once a game Mr. X plants a false sighting for the witnesses to report after his next move. */
  decoy(room: Room, playerId: string, station: unknown): MoveResult {
    if (!room.game) return { ok: false, error: 'No game' };
    const r = applyDecoy(room.game, this.boardOf(room), playerId, Number(station));
    if (!r.result.ok) return r.result;
    this.pushHistory(room);
    room.game = r.state;
    this.scheduleSave(room);
    return { ok: true };
  }

  doubleMove(room: Room, playerId: string, version: unknown): MoveResult {
    if (!room.game) return { ok: false, error: 'No game' };
    if (version !== room.game.version) return { ok: false, error: 'The board changed. Check your options and try again.' };
    const r = applyDoubleMove(room.game, playerId);
    if (!r.result.ok) return r.result;
    this.pushHistory(room);
    room.game = r.state;
    this.scheduleSave(room);
    return { ok: true };
  }

  /** Called every second by the server; applies timer expiry. Returns true when the room changed. */
  tick(room: Room, now = Date.now()): boolean {
    if (!room.game || room.game.phase !== 'playing') return false;
    // Mr. X cannot be skipped, so when his time is up and the host chose "skip", the server makes a safe move for him.
    const g = room.game;
    if (g.turn === 'mrx' && g.activePlayerId && g.rules.timer.onExpire === 'end_turn') {
      const dl = turnDeadline(g);
      if (dl !== null && now >= dl && this.autoPlayMrX(room)) return true;
    }
    const next = applyTimerExpiry(room.game, this.boardOf(room), now);
    if (next === room.game) return false;
    this.pushHistory(room);
    room.game = next;
    this.scheduleSave(room);
    return true;
  }

  /** A move for an idle Mr. X, chosen the way the computer Mr. X would. */
  private autoPlayMrX(room: Room): boolean {
    const g = room.game;
    if (!g || !g.activePlayerId) return false;
    const plan = chooseMrXMove(g, this.boardOf(room));
    if (!plan) return false;
    return this.move(room, g.activePlayerId, g.version, plan.move.to, plan.move.ticket).ok;
  }

  // ---------- views ----------
  publicView(room: Room, joinBase: string): RoomPublicView {
    const players: PlayerPublic[] = [...room.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      ...(p.photo && !room.isPublic ? { photo: p.photo } : {}),
      ...(p.accountId ? { acct: true } : {}),
      role: p.role,
      approved: p.approved,
      connected: p.sockets.size > 0 || !!p.bot,
      ...(p.bot ? { bot: true } : {}),
      ...(p.id === room.hostPlayerId ? { isHostPlayer: true } : {}),
      ...(p.color ? { color: p.color } : {}),
      ...(p.look ? { level: p.look.level, hat: p.look.hat, frame: p.look.frame, trail: p.look.trail, title: p.look.title } : {}),
      ...(p.bot || p.lobbyReady ? { ready: true } : {}),
    }));
    return {
      code: room.code,
      name: room.name,
      phase: room.game ? room.game.phase : 'lobby',
      hostConnected: room.hostPlayerId ? !!room.players.get(room.hostPlayerId)?.sockets.size : room.hostSockets.size > 0,
      hostPlayerId: room.hostPlayerId,
      players,
      rules: room.rules,
      game: room.game ? toPublic(room.game) : null,
      joinUrl: `${joinBase}/join/${room.code}`,
      createdAt: room.createdAt,
      canUndo: room.history.length > 0,
      records: room.records,
      mapId: room.mapId,
      seasonGames: room.seasonGames,
      botLevel: room.botLevel,
      isPublic: room.isPublic,
      chatEnabled: room.chatEnabled,
      kickVotes: this.kickVoteView(room),
    };
  }

  // ---------- ready-up and vote-kick ----------

  /** Everybody in the room who is a real person, seated and let in: who the votes and the ready count are about. */
  private humansIn(room: Room): Player[] {
    return [...room.players.values()].filter((p) => !p.bot && p.approved);
  }

  /** Lobby ready-up. Returns false if this player cannot ready up at all. */
  /** Selfies: private rooms only, a small JPEG, checked byte by byte before anyone else is sent it. */
  setPhoto(room: Room, playerId: string, photo: unknown): { ok: true } | { ok: false; error: string } {
    const p = room.players.get(playerId);
    if (!p || p.bot) return { ok: false, error: 'Join the room first' };
    if (photo === null) {
      delete p.photo;
      return { ok: true };
    }
    if (room.isPublic) return { ok: false, error: 'Photos are only for private rooms' };
    if (typeof photo !== 'string' || photo.length > 26_000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(photo)) return { ok: false, error: 'That photo could not be used' };
    const bytes = Buffer.from(photo.slice('data:image/jpeg;base64,'.length), 'base64');
    if (bytes.length < 200 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff || bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) return { ok: false, error: 'That photo could not be used' };
    p.photo = photo;
    return { ok: true };
  }

  /** Swatches are first come, first served: a taken colour cannot be picked, a free one is yours at once. */
  setColor(room: Room, playerId: string, color: unknown): { ok: true } | { ok: false; error: string } {
    const p = room.players.get(playerId);
    if (!p || p.bot) return { ok: false, error: 'Join the room first' };
    if (room.game && room.game.phase !== 'finished') return { ok: false, error: 'Colours are locked once the game starts' };
    if (typeof color !== 'string' || !(PLAYER_COLORS as readonly string[]).includes(color)) return { ok: false, error: 'Pick one of the colours shown' };
    if ([...room.players.values()].some((o) => o.id !== playerId && o.color === color)) return { ok: false, error: 'Somebody already took that colour' };
    p.color = color;
    this.scheduleSave(room);
    return { ok: true };
  }

  setLobbyReady(room: Room, playerId: string, ready: boolean): MoveResult {
    const p = room.players.get(playerId);
    if (!p) return { ok: false, error: 'No such player' };
    if (!p.approved) return { ok: false, error: 'Wait for the host to let you in' };
    if (room.game && room.game.phase !== 'finished') return { ok: false, error: 'The game has already started' };
    p.lobbyReady = ready;
    this.scheduleSave(room);
    return { ok: true };
  }

  /** True when every seated person has readied up, so the host's Start button can light up. */
  everyoneReady(room: Room): boolean {
    const people = this.humansIn(room);
    return people.length > 0 && people.every((p) => p.lobbyReady);
  }

  /** Clears ready-up for everybody. Called whenever a setting changes: you agreed to the old settings, not these. */
  clearLobbyReady(room: Room) {
    for (const p of room.players.values()) p.lobbyReady = false;
  }

  /** How long a vote stays open before it lapses. */
  static readonly KICK_VOTE_MS = 90_000;

  /** Votes needed: more than half of the other people in the room, and never fewer than two. */
  private votesNeeded(room: Room, target: string): number {
    const others = this.humansIn(room).filter((p) => p.id !== target).length;
    return Math.max(2, Math.floor(others / 2) + 1);
  }

  /** The running votes, as every screen sees them. Lapsed votes are dropped here rather than on a timer. */
  kickVoteView(room: Room): KickVote[] {
    const open = this.kickVotes.get(room.code);
    if (!open?.size) return [];
    const now = Date.now();
    const out: KickVote[] = [];
    for (const [target, v] of [...open]) {
      if (now - v.at > RoomManager.KICK_VOTE_MS || !room.players.has(target)) {
        open.delete(target);
        continue;
      }
      out.push({ target, by: [...v.by], needed: this.votesNeeded(room, target), endsAt: v.at + RoomManager.KICK_VOTE_MS });
    }
    if (!open.size) this.kickVotes.delete(room.code);
    return out;
  }

  /**
   * One player's vote to remove another. Starts the vote if nobody has called one yet. `carried` says the
   * vote has just passed and the player has been removed, so the caller can tell the room.
   */
  voteKick(room: Room, voterId: string, targetId: string): ({ ok: true; carried: boolean; name: string } | { ok: false; error: string }) {
    const voter = room.players.get(voterId);
    const target = room.players.get(targetId);
    if (!voter?.approved) return { ok: false, error: 'Wait for the host to let you in' };
    if (!target) return { ok: false, error: 'No such player' };
    if (target.id === voterId) return { ok: false, error: 'You cannot vote yourself out' };
    if (target.bot) return { ok: false, error: 'Computer players are the host\'s to remove' };
    if (target.id === room.hostPlayerId) return { ok: false, error: 'The host runs the room. Leave and start your own if you would rather.' };
    if (this.humansIn(room).length < 3) return { ok: false, error: 'There are too few of you to vote somebody out' };

    const open = this.kickVotes.get(room.code) ?? new Map<string, { by: Set<string>; at: number }>();
    this.kickVotes.set(room.code, open);
    this.kickVoteView(room); // drop anything that has lapsed before counting
    const vote = open.get(targetId) ?? { by: new Set<string>(), at: Date.now() };
    open.set(targetId, vote);
    if (vote.by.has(voterId)) return { ok: false, error: 'You have already voted' };
    vote.by.add(voterId);

    if (vote.by.size < this.votesNeeded(room, targetId)) return { ok: true, carried: false, name: target.name };
    // Carried. Removing a player mid-game would wreck it, so the vote only ever clears a lobby seat;
    // during a game it stands as a message to the host, who can skip or end.
    if (room.game && room.game.phase !== 'finished' && (room.game.mrxPlayerId === targetId || room.game.detectives[targetId]))
      return { ok: true, carried: false, name: target.name };
    room.players.delete(targetId);
    open.delete(targetId);
    this.scheduleSave(room);
    return { ok: true, carried: true, name: target.name };
  }

  /** The exact payload one socket may see. The secret station is attached only for Mr. X's own sockets. */
  viewFor(room: Room, identity: Identity, joinBase: string): ClientView {
    const view: ClientView = { room: this.publicView(room, joinBase), you: identity, serverTime: Date.now() };
    if (identity.kind === 'player' && room.game) {
      const g = room.game;
      if (identity.playerId === g.mrxPlayerId) {
        view.mrxPrivate = toMrXPrivate(g);
        view.canDoubleMove = canUseDoubleMove(g);
      }
      if (g.phase === 'playing' && g.activePlayerId === identity.playerId) {
        view.legalMoves = legalMoves(g, this.boardOf(room), identity.playerId);
      }
    }
    return view;
  }
}

export function dataDirDefault(): string {
  return join(process.cwd(), 'data', 'rooms');
}

export { existsSync };
