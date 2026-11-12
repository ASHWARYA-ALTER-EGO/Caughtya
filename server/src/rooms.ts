import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import {
  AVATARS,
  toRecord,
  type GameRecord,
  applyDoubleMove,
  applyMove,
  board,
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
  type MoveResult,
  type PlayerPublic,
  type Role,
  type RoomPublicView,
  type Rules,
  type Ticket,
  validateTimer,
  applyTimerExpiry,
} from '@sy/shared';

export interface Player {
  id: string;
  name: string;
  avatar: string;
  role: Role | null;
  approved: boolean;
  token: string;
  sockets: Set<string>;
  joinedAt: number;
}

export interface Room {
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
  createdAt: number;
  updatedAt: number;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_PLAYERS = 12;
const MAX_HISTORY = 60;
const ROOM_TTL_MS = 24 * 60 * 60 * 1000;

function token(bytes = 24): string {
  return randomBytes(bytes).toString('base64url');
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

  constructor(dataDir: string) {
    this.dir = dataDir;
    mkdirSync(this.dir, { recursive: true });
    this.load();
    setInterval(() => this.sweep(), 10 * 60 * 1000).unref();
  }

  // ---------- persistence ----------
  private load() {
    for (const f of readdirSync(this.dir)) {
      if (!f.endsWith('.json')) continue;
      try {
        const s = JSON.parse(readFileSync(join(this.dir, f), 'utf8')) as Serialized;
        if (Date.now() - s.updatedAt > ROOM_TTL_MS) {
          unlinkSync(join(this.dir, f));
          continue;
        }
        // Migrate rules saved by older versions (new fields get their defaults).
        const rules = { ...defaultRules(), ...s.rules, timer: { ...defaultRules().timer, ...(s.rules?.timer ?? {}) } } as Rules;
        const game = s.game ? ({ ...s.game, rules: { ...rules, ...s.game.rules, timer: { ...rules.timer, ...(s.game.rules?.timer ?? {}) } }, pausedAt: s.game.pausedAt ?? null, graceUsed: s.game.graceUsed ?? false } as EngineState) : null;
        const room: Room = {
          ...s,
          records: s.records ?? [],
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

  /** Keep the game history in step with the game: add a record when a game finishes, drop it if that is undone. */
  private syncRecords(room: Room) {
    const g = room.game;
    if (g && g.phase === 'finished' && g.startedAt) {
      const id = String(g.startedAt);
      if (room.records.some((r) => r.id === id)) return;
      const nameOf = (pid: string) => room.players.get(pid)?.name ?? 'Player';
      const finishedAt = g.events.length ? g.events[g.events.length - 1].at : Date.now();
      room.records.push(toRecord(toPublic(g), nameOf, finishedAt));
      if (room.records.length > 50) room.records.shift();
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
        const s: Serialized = {
          code: room.code,
          name: room.name,
          hostToken: room.hostToken,
          rules: room.rules,
          game: room.game,
          history: room.history,
          records: room.records,
          createdAt: room.createdAt,
          updatedAt: room.updatedAt,
          players: [...room.players.values()].map(({ sockets: _s, ...p }) => p),
        };
        try {
          writeFileSync(join(this.dir, `${room.code}.json`), JSON.stringify(s));
        } catch (e) {
          console.warn('Could not save room', room.code, e);
        }
      }, 250),
    );
  }

  private sweep() {
    const now = Date.now();
    for (const room of this.rooms.values()) {
      const idle = now - room.updatedAt > ROOM_TTL_MS;
      const empty = room.hostSockets.size === 0 && [...room.players.values()].every((p) => p.sockets.size === 0);
      if (idle && empty) this.destroy(room.code);
    }
  }

  destroy(code: string) {
    this.rooms.delete(code);
    try {
      unlinkSync(join(this.dir, `${code}.json`));
    } catch {
      /* no file */
    }
  }

  // ---------- room lifecycle ----------
  create(roomName?: string): Room {
    let code = '';
    do {
      code = Array.from({ length: 4 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join('');
    } while (this.rooms.has(code));
    const room: Room = {
      code,
      name: sanitizeName(roomName, 'Scotland Yard', 40),
      hostToken: token(),
      hostSockets: new Set(),
      spectatorSockets: new Set(),
      players: new Map(),
      rules: defaultRules(),
      game: null,
      history: [],
      records: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    this.rooms.set(code, room);
    this.scheduleSave(room);
    return room;
  }

  get(code: string): Room | undefined {
    return this.rooms.get(String(code ?? '').toUpperCase().trim());
  }

  join(room: Room, name: unknown, avatar: unknown, requestedRole: unknown): { ok: true; player: Player } | { ok: false; error: string } {
    if (room.players.size >= MAX_PLAYERS) return { ok: false, error: 'This room is full' };
    const cleanName = sanitizeName(name, `Player ${room.players.size + 1}`);
    if ([...room.players.values()].some((p) => p.name.toLowerCase() === cleanName.toLowerCase()))
      return { ok: false, error: 'That name is already taken in this room' };
    const role: Role | null = requestedRole === 'mrx' || requestedRole === 'detective' ? requestedRole : null;
    const player: Player = {
      id: token(9),
      name: cleanName,
      avatar: (AVATARS as readonly string[]).includes(String(avatar)) ? String(avatar) : AVATARS[room.players.size % AVATARS.length],
      role: room.game ? null : role,
      approved: false,
      token: token(),
      sockets: new Set(),
      joinedAt: Date.now(),
    };
    room.players.set(player.id, player);
    this.scheduleSave(room);
    return { ok: true, player };
  }

  authPlayer(room: Room, playerId: string, tok: string): Player | null {
    const p = room.players.get(String(playerId));
    if (!p || p.token !== tok) return null;
    return p;
  }

  // ---------- host actions ----------
  hostAction(room: Room, action: HostAction): MoveResult {
    const res = this.applyHostAction(room, action);
    if (res.ok) this.scheduleSave(room);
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
        p.role = a.role;
        if (a.role) p.approved = true;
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
        const allowed = Object.keys(defaultRules()) as Array<keyof Rules>;
        const merged = { ...room.rules } as Rules;
        for (const k of allowed) if (k in a.rules) (merged as unknown as Record<string, unknown>)[k] = (a.rules as Record<string, unknown>)[k];
        const err = validateRules(merged);
        if (err) return { ok: false, error: err };
        room.rules = merged;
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
        const mrx = approved.find((p) => p.role === 'mrx');
        const detectives = approved.filter((p) => p.role === 'detective');
        if (!mrx) return { ok: false, error: 'Assign a Mr. X first' };
        if (detectives.length < 1) return { ok: false, error: 'Need at least one detective' };
        try {
          room.game = createGame({ rules: room.rules, mrxPlayerId: mrx.id, detectiveIds: detectives.map((d) => d.id), board });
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
        const prev = room.history.pop();
        if (!prev) return { ok: false, error: 'Nothing to undo' };
        const restored = structuredClone(prev);
        restored.version = (room.game?.version ?? prev.version) + 1; // versions only ever increase, so stale clients cannot replay
        restored.events.push({ type: 'undo', at: Date.now() });
        room.game = restored;
        return { ok: true };
      }
      case 'skipTurn': {
        if (!room.game) return { ok: false, error: 'No game' };
        const r = skipTurn(room.game, board, true);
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

  // ---------- player actions ----------
  move(room: Room, playerId: string, version: unknown, to: unknown, ticket: unknown): MoveResult {
    if (!room.game) return { ok: false, error: 'No game' };
    if (version !== room.game.version) return { ok: false, error: 'The board changed. Check your options and try again.' };
    const t = String(ticket) as Ticket;
    const r = applyMove(room.game, board, playerId, Number(to), t);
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
    const next = applyTimerExpiry(room.game, board, now);
    if (next === room.game) return false;
    this.pushHistory(room);
    room.game = next;
    this.scheduleSave(room);
    return true;
  }

  // ---------- views ----------
  publicView(room: Room, joinBase: string): RoomPublicView {
    const players: PlayerPublic[] = [...room.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      role: p.role,
      approved: p.approved,
      connected: p.sockets.size > 0,
    }));
    return {
      code: room.code,
      name: room.name,
      phase: room.game ? room.game.phase : 'lobby',
      hostConnected: room.hostSockets.size > 0,
      players,
      rules: room.rules,
      game: room.game ? toPublic(room.game) : null,
      joinUrl: `${joinBase}/join/${room.code}`,
      createdAt: room.createdAt,
      canUndo: room.history.length > 0,
      records: room.records,
    };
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
        view.legalMoves = legalMoves(g, board, identity.playerId);
      }
    }
    return view;
  }
}

export function dataDirDefault(): string {
  return join(process.cwd(), 'data', 'rooms');
}

export { existsSync };
