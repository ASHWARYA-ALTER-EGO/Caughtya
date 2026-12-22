import express from 'express';
import compression from 'compression';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { Server, type Socket } from 'socket.io';
import { isMapId, mapLockReason, REACTIONS, ROOM_CODE_LENGTH, TAUNTS, type ChatMessage, type ClientToServerEvents, type FxReaction, type Identity, type ReactionKind, type ServerToClientEvents, type TeamMark, TeamMessage } from '@sy/shared';
import { Flags } from './flags.js';
import { RoomManager, dataDirDefault, type Room } from './rooms.js';
import { Usage } from './usage.js';
import { timingSafeEqual } from 'node:crypto';
import { Accounts } from './accounts.js';
import { mountAuth } from './auth-routes.js';
import { awardForGame } from './awards.js';
import { CSP, IpLimiter, WindowLimiter, alert, cleanChat, clientIp, hashIp, verifyCaptcha } from './security.js';
import { redisMirror } from './mirror.js';

interface SocketData {
  code?: string;
  ip: string;
  identity?: Identity;
  bucket: { tokens: number; last: number };
}

type IoServer = Server<ClientToServerEvents, ServerToClientEvents, {}, SocketData>;
type IoSocket = Socket<ClientToServerEvents, ServerToClientEvents, {}, SocketData>;

const PORT = Number(process.env.PORT ?? 3001);
/**
 * Our own address on the internet. PUBLIC_URL wins; otherwise Railway, Render and Fly each tell the container
 * the domain they gave it, so a deploy works before anything is configured by hand.
 */
export function publicOrigin(): string | undefined {
  const set = process.env.PUBLIC_URL?.trim();
  if (set) return set.replace(/\/$/, '');
  const domain = (process.env.RAILWAY_PUBLIC_DOMAIN ?? process.env.RENDER_EXTERNAL_HOSTNAME ?? process.env.FLY_APP_NAME_DOMAIN ?? '').trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  return domain ? `https://${domain}` : undefined;
}

/**
 * Which websites may open a game connection. ALLOWED_ORIGIN wins. If it is not set but the host told us our
 * own https address, only that address is allowed: a forgotten variable must never leave the server open to
 * every other site on the internet. Returns null only for local play, where anything goes.
 */
export function allowedOrigins(): string[] | null {
  const listed = process.env.ALLOWED_ORIGIN?.split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean);
  if (listed?.length) return listed;
  const own = publicOrigin();
  if (own?.startsWith('https://')) return [own];
  return null;
}
const CLIENT_DIST = process.env.CLIENT_DIST ?? resolve(process.cwd(), '..', 'client', 'dist');

/** Pick the address phones can actually reach: prefer Wi-Fi/Ethernet adapters, avoid VMware/Hyper-V/WSL/hotspot ones. LAN_IP overrides. */
export function lanAddress(): string | null {
  if (process.env.LAN_IP) return process.env.LAN_IP;
  const candidates: Array<{ address: string; score: number }> = [];
  for (const [name, list] of Object.entries(networkInterfaces())) {
    for (const n of list ?? []) {
      if (n.family !== 'IPv4' || n.internal) continue;
      let score = 0;
      if (/wi-?fi|wlan|wireless/i.test(name)) score += 3;
      if (/^ethernet$|^eth|^end/i.test(name)) score += 2;
      if (/vmware|vmnet|virtual|vbox|hyper-v|wsl|docker|vethernet|tailscale|zerotier|bluetooth/i.test(name)) score -= 5;
      // Windows Mobile Hotspot normally uses 192.168.137.1. When the laptop
      // is also connected to library Wi-Fi, players are on this network, so
      // advertise the hotspot address instead of the library address.
      if (/^192.168.137./.test(n.address)) score += 1;
      // A real Wi-Fi adapter joined to a phone hotspot (iPhone 172.20.10.x, Android 192.168.43.x / 10.x) is where the phones are.
      if (/^wi-?fi/i.test(name) && !/^192.168.137./.test(n.address)) score += 3;
      candidates.push({ address: n.address, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.address ?? null;
}

export function joinBase(): string {
  const own = publicOrigin();
  if (own) return own;
  const lan = lanAddress();
  return `http://${lan ?? 'localhost'}:${PORT}`;
}

export function createApp(dataDir = dataDirDefault()) {
  const app = express();
  app.use(compression()); // smaller downloads for pages, scripts and JSON
  const http = createServer(app);
  const io: IoServer = new Server(http, {
    cors: { origin: allowedOrigins() ?? true },
    // In production, only pages served from our own address may open a game connection.
    allowRequest: (req, cb) => {
      const allowed = allowedOrigins();
      const origin = req.headers.origin?.replace(/\/$/, '');
      cb(null, !allowed || !origin || allowed.includes(origin));
    },
    maxHttpBufferSize: 16 * 1024,
    perMessageDeflate: { threshold: 1024 }, // compress the bigger room updates
    pingInterval: 10_000,
    pingTimeout: 20_000,
  });
  const rooms = new RoomManager(dataDir);
  // Accounts sit beside the rooms on the same disk, in their own file.
  const accounts = new Accounts(join(dataDir, 'accounts'));
  const usage = new Usage(join(dataDir, 'usage'));
  const flags = new Flags(join(dataDir, 'flags'));
  // Old Smoke (the original board) is earned: three real games on an account, or the owner's switch for everyone.
  // The room manager always allows it; who may pick it is decided here, where the account is known.
  rooms.classicAllowed = () => true;
  const canPick = (id: unknown, a: { deeds: Record<string, number | undefined>; achieved?: string[]; owner?: boolean } | null | undefined) =>
    !isMapId(id) || mapLockReason(id, a ? { deeds: a.deeds, achieved: a.achieved, owner: a.owner } : null, flags.classicMap) === null;
  accounts.onSignup = () => usage.signup();
  // SY_LOADTEST=1 lifts the per-address limits so one test machine can pretend to be many players. Ignored in production.
  const L = process.env.SY_LOADTEST === '1' && process.env.NODE_ENV !== 'production' ? 1e6 : 1;
  const apiLimit = new IpLimiter(40 * L, 1 * L); // lookups: 40 at once, then 1 a second
  const eventLimit = new IpLimiter(80 * L, 30 * L); // all socket events from one address
  const joinLimit = new WindowLimiter(40 * L, 10 * 60_000); // join attempts per 10 minutes per address
  const createLimit = new WindowLimiter(8 * L, 3_600_000); // new rooms per hour per address
  const watchLimit = new WindowLimiter(60 * L, 10 * 60_000);
  const photoLimit = new WindowLimiter(6, 60_000); // selfie uploads per player per minute
  const connectionsByIp = new Map<string, number>();
  const MAX_SPECTATORS = 30;
  const stats = { clientErrors: 0, handlerErrors: 0, since: Date.now() };

  app.disable('x-powered-by');
  // Behind a host's HTTPS proxy (Render, Fly, nginx...) the real client address is in X-Forwarded-For.
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy', CSP);
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    if (req.secure || req.headers['x-forwarded-proto'] === 'https') res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    next();
  });
  app.get('/api/info', (_req, res) => {
    // Served at runtime rather than baked into the build, so the host can change the coffee link or the
    // contact address with an environment variable instead of a rebuild.
    res.json({
      joinBase: joinBase(),
      rooms: rooms.rooms.size,
      supportUrl: process.env.SUPPORT_URL ?? '',
      contactEmail: process.env.CONTACT_EMAIL ?? '',
      accountsRequiredForPublic: true,
    });
  });
  mountAuth(app, accounts, apiLimit);

  /**
   * Experience is given out here, once, the moment a game is recognised as finished. Everything counted
   * comes from the finished game on the server, so a player cannot claim a win or a level they did not earn.
   */
  rooms.onGameFinished = (room, game) => {
    usage.game([...room.players.values()].filter((p) => !p.bot).length);
    const earned = awardForGame(room, game, accounts, rooms.boardOf(room));
    for (const e of earned) {
      const seat = room.players.get(e.playerId);
      if (!seat) continue;
      // Keep the look shown in the lobby in step with the new level.
      if (seat.look) seat.look.level = e.level;
      for (const sid of seat.sockets) io.to(sid).emit('account:earned', { xp: e.xp, total: e.total, lines: e.lines, level: e.level, levelUp: e.levelUp, newUnlocks: e.newUnlocks, newAchievements: e.newAchievements });
    }
  };
  app.get('/api/public-rooms', (req, res) => {
    if (!apiLimit.take(clientIp(req.headers, req.ip ?? ''), 2)) return res.status(429).json({ ok: false, error: 'Too many lookups. Slow down.' });
    res.json({ ok: true, rooms: rooms.listPublic().slice(0, 20) });
  });
  app.get('/api/metrics', (req, res) => {
    if (!adminOk(req)) return res.status(404).end();
    const all = [...rooms.rooms.values()];
    res.json({ rooms: all.length, publicRooms: rooms.listPublic().length, playing: all.filter((r) => r.game?.phase === 'playing').length, players: all.reduce((n, r) => n + r.players.size, 0), sockets: io.engine.clientsCount, memoryMb: Math.round(process.memoryUsage().rss / 1048576), uptimeSec: Math.round(process.uptime()), ...stats });
  });
  // The owner's dashboard: counts only, behind ADMIN_TOKEN. Wrong or missing tokens get the same empty 404 as a page that does not exist.
  const adminOk = (req: express.Request) => {
    const t = process.env.ADMIN_TOKEN;
    if (!t || t.length < 12) return false;
    const given = String(req.headers['x-admin-token'] ?? req.headers.authorization?.replace(/^Bearer\s+/i, '') ?? '');
    const a = Buffer.from(given);
    const b = Buffer.from(t);
    return a.length === b.length && timingSafeEqual(a, b);
  };
  const adminLimit = new WindowLimiter(30, 60_000);
  app.get('/api/admin/stats', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!adminLimit.take(clientIp(req.headers, req.ip ?? ''))) return res.status(429).end();
    if (!adminOk(req)) return res.status(404).end();
    const all = [...rooms.rooms.values()];
    const day = Date.now() - 24 * 3600_000;
    const week = Date.now() - 7 * 24 * 3600_000;
    const snap = usage.snapshot();
    res.json({
      now: Date.now(),
      online: { connections: io.engine.clientsCount, inRooms: all.reduce((n, r) => n + [...r.players.values()].filter((p) => !p.bot && p.sockets.size > 0).length, 0), rooms: all.length, playing: all.filter((r) => r.game?.phase === 'playing').length, publicRooms: rooms.listPublic().length },
      profiles: { total: accounts.size, active24h: accounts.countSeenSince(day), active7d: accounts.countSeenSince(week), newToday: snap.days[new Date().toISOString().slice(0, 10)]?.signups ?? 0 },
      games: { total: snap.games, withFriends: snap.gamesWithHumans, today: snap.days[new Date().toISOString().slice(0, 10)]?.games ?? 0 },
      totals: { rooms: snap.rooms, visitors: snap.visitors, peakOnline: snap.peakOnline, peakAt: snap.peakAt, since: snap.since },
      days: snap.days,
      flags: { classicMap: flags.classicMap },
      server: { memoryMb: Math.round(process.memoryUsage().rss / 1048576), uptimeSec: Math.round(process.uptime()) },
    });
  });
  app.post('/api/admin/flags', express.json({ limit: '1kb' }), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!adminLimit.take(clientIp(req.headers, req.ip ?? ''))) return res.status(429).end();
    if (!adminOk(req)) return res.status(404).end();
    flags.set((req.body ?? {}) as { classicMap?: unknown });
    res.json({ ok: true, classicMap: flags.classicMap });
  });
  app.get('/api/config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ classicMap: flags.classicMap });
  });
  app.get('/api/health', (_req, res) => res.json({ ok: true, rooms: rooms.rooms.size, uptime: Math.round(process.uptime()) }));
  // Browser errors reported by the game itself (a small built-in replacement for an error-monitoring service).
  const errorLog = new Map<string, number>();
  app.post('/api/client-error', express.json({ limit: '4kb' }), (req, res) => {
    const ip = String(req.ip ?? 'unknown');
    const now = Date.now();
    const n = (errorLog.get(ip) ?? 0) + 1;
    errorLog.set(ip, n);
    setTimeout(() => errorLog.delete(ip), 60_000).unref();
    stats.clientErrors++;
    if (n <= 5) {
      const b = (req.body ?? {}) as Record<string, unknown>;
      console.error(JSON.stringify({ at: new Date(now).toISOString(), type: 'client-error', message: String(b.message ?? '').slice(0, 300), where: String(b.where ?? '').slice(0, 200), stack: String(b.stack ?? '').slice(0, 800), ua: String(req.headers['user-agent'] ?? '').slice(0, 160) }));
    }
    res.status(204).end();
  });
  app.get('/api/rooms/:code', (req, res) => {
    if (!apiLimit.take(clientIp(req.headers, req.ip ?? ''), 2)) return res.status(429).json({ ok: false, error: 'Too many lookups. Slow down.' });
    if (!new RegExp(`^[A-Za-z0-9]{${ROOM_CODE_LENGTH}}$`).test(req.params.code)) return res.status(404).json({ ok: false, error: 'Room not found' });
    const room = rooms.get(req.params.code);
    if (!room) return res.status(404).json({ ok: false, error: 'Room not found' });
    res.json({ ok: true, name: room.name, phase: room.game?.phase ?? 'lobby', players: room.players.size, mapId: room.mapId });
  });

  if (existsSync(CLIENT_DIST)) {
    // Hashed build files never change, so they cache for good. Everything else (map art, sounds, the page itself)
    // is revalidated every time, so an updated game never shows a stale map or plays an old sound.
    app.use(
      express.static(CLIENT_DIST, {
        index: false,
        setHeaders: (res, file) => {
          res.setHeader('Cache-Control', file.includes(`${sep}assets${sep}`) ? 'public, max-age=31536000, immutable' : /[\\/](sfx|pop)[\\/]|board[^\\/]*\.webp$/.test(file) ? 'public, max-age=3600, stale-while-revalidate=86400' : 'no-cache');
        },
      }),
    );
    // An invite link pasted into WhatsApp, iMessage or Discord shows "Join my game" and the room's name,
    // with its own picture; every other page shows the game's poster.
    const escapeAttr = (t: string) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const fillShareTags = (html: string, path: string) => {
      let title = 'Caughtya: one of you is Mr. X';
      let desc = 'A hidden-movement chase across London for 2 to 12 players, each on their own phone. Free in the browser, no sign-up.';
      let image = '/og.jpg?v=5';
      let alt = 'Caughtya: the London map at night, with Mr. X last seen';
      let own = '/';
      const m = /^\/join\/([A-Za-z0-9]{4,8})\/?$/.exec(path);
      if (m) {
        const room = rooms.get(m[1]);
        title = 'Join my game of Caughtya';
        image = '/og-invite.jpg?v=1';
        alt = 'Join my game: an invitation to a chase across London';
        own = `/join/${m[1].toUpperCase()}`;
        if (room && !room.game) {
          const people = [...room.players.values()].filter((p) => !p.bot).length;
          desc = `${room.name}. ${people === 1 ? 'One player is' : `${people} players are`} waiting. Tap to take a seat, no sign-up needed.`;
        } else desc = 'Tap to take a seat. Everyone plays on their own phone, no sign-up needed.';
      }
      return html
        .replaceAll('__OG_TITLE__', escapeAttr(title))
        .replaceAll('__OG_DESC__', escapeAttr(desc))
        .replaceAll('__OG_IMAGE__', escapeAttr(image))
        .replaceAll('__OG_ALT__', escapeAttr(alt))
        .replaceAll('__OG_PATH__', escapeAttr(own));
    };
    // The page is served with our own address filled into the share-card tags, so a link pasted into WhatsApp shows the game's picture.
    const indexHtml = readFileSync(join(CLIENT_DIST, 'index.html'), 'utf8');
    app.get('*', (req, res) => {
      const own = publicOrigin();
      const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '');
      const proto = String(req.headers['x-forwarded-proto'] ?? req.protocol ?? 'https').split(',')[0];
      const base = own ?? (/^[a-z0-9.-]+(:\d+)?$/i.test(host) && /^https?$/.test(proto) ? `${proto}://${host}` : '');
      res.setHeader('Cache-Control', 'no-cache');
      // The page itself draws the "wrong turn" screen, but the status tells browsers and search engines the address is not real.
      if (!/^\/($|host\/?$|quick\/?$|join(\/|$)|play\/?$|learn\/?$|daily\/?$|friend\/|account\/?$|admin\/?$|about\/?$|crew\/?$|watch\/|privacy\/?$|terms\/?$|safety\/?$|support\/?$|oops\/?$)/.test(req.path)) res.status(404);
      res.type('html').send(fillShareTags(indexHtml, req.path).replaceAll('__BASE__', base));
    });
  } else {
    app.get('/', (_req, res) => res.type('text').send('Caughtya server is running. Start the client (npm run dev -w client) or build it.'));
  }

  // Never show stack traces or internals to the outside, whatever NODE_ENV is.
  app.use((err: { status?: number; statusCode?: number }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const status = err.status ?? err.statusCode ?? 500;
    res.status(status >= 400 && status < 600 ? status : 500).json({ ok: false, error: status === 413 ? 'Too large' : 'Bad request' });
  });

  // ---------- helpers ----------
  const roomChannel = (code: string) => `room:${code}`;

  /** Send each socket in the room its own tailored view. */
  async function broadcast(room: Room) {
    const sockets = await io.in(roomChannel(room.code)).fetchSockets();
    const base = joinBase();
    for (const s of sockets) {
      const identity = s.data.identity;
      if (!identity) continue;
      s.emit('view', rooms.viewFor(room, identity, base));
    }
  }

  function allow(socket: IoSocket): boolean {
    if (!eventLimit.take(socket.data.ip)) return false;
    const b = socket.data.bucket;
    const now = Date.now();
    b.tokens = Math.min(30, b.tokens + ((now - b.last) / 1000) * 15);
    b.last = now;
    if (b.tokens < 1) return false;
    b.tokens -= 1;
    return true;
  }

  function leaveCurrent(socket: IoSocket) {
    const code = socket.data.code;
    if (!code) return;
    const room = rooms.get(code);
    socket.leave(roomChannel(code));
    if (room) {
      room.hostSockets.delete(socket.id);
      room.spectatorSockets.delete(socket.id);
      for (const p of room.players.values()) p.sockets.delete(socket.id);
      void broadcast(room);
    }
    socket.data.code = undefined;
    socket.data.identity = undefined;
  }

  function attach(socket: IoSocket, room: Room, identity: Identity) {
    leaveCurrent(socket);
    socket.data.code = room.code;
    socket.data.identity = identity;
    socket.join(roomChannel(room.code));
    if (identity.kind === 'host') room.hostSockets.add(socket.id);
    else if (identity.kind === 'spectator') room.spectatorSockets.add(socket.id);
    else room.players.get(identity.playerId)?.sockets.add(socket.id);
  }

  const chatLogs = new Map<string, Array<ChatMessage & { aud: string[] }>>();
  const chatWindow = new Map<string, number[]>();
  const sendChat = (room: Room, s: IoSocket) => {
    const pid = (s.data.identity as { kind?: string; playerId?: string } | undefined)?.playerId;
    if (room.chatEnabled && pid) s.emit('chat:history', (chatLogs.get(room.code) ?? []).filter((m) => m.aud.includes(pid)).slice(-40).map(({ aud: _a, ...m }) => m));
  };
  const teamLogs = new Map<string, TeamMessage[]>();
  const teamMarks = new Map<string, Record<string, TeamMark>>();
  const fail = (error: string) => ({ ok: false as const, error });

  // Close rooms nobody is using, so the server (and its disk) does not carry them.
  setInterval(() => {
    for (const { room, message } of rooms.idleRooms()) {
      for (const p of room.players.values()) for (const sid of p.sockets) io.to(sid).emit('room:closed', { message });
      rooms.destroy(room.code);
      chatLogs.delete(room.code);
      chatWindow.delete(room.code);
      teamLogs.delete(room.code);
      teamMarks.delete(room.code);
    }
  }, 30_000).unref();

  // Server-authoritative turn timer: one sweep per second over live rooms.
  setInterval(() => {
    for (const room of rooms.rooms.values()) {
      const changed = rooms.tick(room);
      const handed = rooms.checkHost(room);
      if (rooms.botStep(room) || changed || handed) void broadcast(room);
    }
  }, 1000).unref();

  io.use((socket, next) => {
    const ip = clientIp(socket.handshake.headers, socket.handshake.address);
    socket.data.ip = ip;
    const n = connectionsByIp.get(ip) ?? 0;
    if (n >= 40 * L) return next(new Error('Too many connections from your network'));
    connectionsByIp.set(ip, n + 1);
    socket.on('disconnect', () => {
      const left = (connectionsByIp.get(ip) ?? 1) - 1;
      if (left <= 0) connectionsByIp.delete(ip);
      else connectionsByIp.set(ip, left);
    });
    next();
  });

  io.on('connection', (socket) => {
    usage.visitor();
    usage.online(io.engine.clientsCount);
    socket.data.bucket = { tokens: 30, last: Date.now() };
    const lastFx = new Map<string, number>();
    const teamLog = (code: string) => {
      let l = teamLogs.get(code);
      if (!l) teamLogs.set(code, (l = []));
      return l;
    };
    const sendHistory = (room: Room, s: IoSocket) => {
      const id = s.data.identity;
      if (id?.kind === 'player' && room.game?.detectives[id.playerId]) {
        s.emit('team:history', teamLog(room.code).slice(-40));
        s.emit('team:marks', teamMarks.get(room.code) ?? {});
      }
    };

    /**
     * Public rooms need an account. Guests are welcome in private rooms, but somebody dropped into a game
     * with strangers should have a name that follows them, so a troll cannot come straight back under a
     * new nickname. Returns the account, or the reason to refuse.
     */
    /** Copies the account's level and outfit onto the seat, so every screen draws the same thing. */
    const dressSeat = (room: Room, playerId: string, token: unknown) => {
      const account = accounts.session(token);
      if (!account) return;
      const seat = room.players.get(playerId);
      if (!seat) return;
      seat.accountId = account.id;
      const pub = accounts.public(account);
      seat.look = { level: pub.level, hat: pub.loadout.hat, frame: pub.loadout.frame, trail: pub.loadout.trail, title: pub.loadout.title };
    };

    const guarded =
      <P, R>(handler: (p: P) => R | Promise<R>) =>
      async (p: P, ack?: (r: R | { ok: false; error: string }) => void) => {
        const reply = typeof ack === 'function' ? ack : () => {};
        if (!allow(socket)) return reply(fail('Too many requests. Slow down a little.'));
        try {
          reply(await handler(p ?? ({} as P)));
        } catch (e) {
          console.error('handler error', e);
          stats.handlerErrors++;
          reply(fail('Something went wrong on the server'));
        }
      };

    socket.on(
      'host:create',
      guarded(async (p: { roomName?: string; mapId?: unknown; rules?: unknown; seasonGames?: unknown }) => {
        if (!createLimit.take(socket.data.ip)) return fail('You have made a lot of rooms. Please wait a little before making another.');
        if (!canPick(p?.mapId, null)) return fail('That map is locked. Earn it first');
        const made = rooms.create(p?.roomName, p?.mapId, p?.rules, p?.seasonGames);
        if (!made.ok) return fail(made.error);
        usage.room();
        const room = made.room;
        attach(socket, room, { kind: 'host' });
        await broadcast(room);
        return { ok: true as const, code: room.code, hostToken: room.hostToken };
      }),
    );

    socket.on(
      'online:create',
      guarded(async (p: { roomName?: string; name: string; avatar?: string; color?: string; mapId?: unknown; rules?: unknown; isPublic?: boolean; captcha?: string }) => {
        const ip = socket.data.ip;
        if (!createLimit.take(ip)) return fail('You have made a lot of rooms. Please wait a little before making another.');
        // Guests may open public games too: a player card is offered after a game, never demanded before one.
        const isPublic = p?.isPublic === true;
        if (isPublic && !(await verifyCaptcha(p?.captcha, ip))) return fail('Please complete the check to make a public room.');
        if (!canPick(p?.mapId, accounts.session((p as { accountToken?: string }).accountToken))) return fail('That map is locked. Earn it first, and sign in to the account that did');
        const made = rooms.createOnline(p?.roomName, p?.name, p?.avatar, p?.color, p?.mapId, p?.rules, isPublic);
        if (!made.ok) return fail(made.error);
        usage.room();
        dressSeat(made.room, made.player.id, (p as { accountToken?: string })?.accountToken);
        attach(socket, made.room, { kind: 'player', playerId: made.player.id });
        await broadcast(made.room);
        return { ok: true as const, code: made.room.code, playerId: made.player.id, token: made.player.token };
      }),
    );

    socket.on(
      'quick:play',
      guarded(async (p: { name: string; avatar?: string; color?: string; captcha?: string; accountToken?: string; code?: string }) => {
        const ip = socket.data.ip;
        if (!joinLimit.take(ip)) return fail('Too many tries. Please wait a few minutes.');
        // No player card needed: strangers try the game first and save their progress afterwards.
        // A code means they picked a room from the list rather than taking whatever is fullest.
        const picked = typeof p?.code === 'string' ? rooms.get(p.code) : undefined;
        if (typeof p?.code === 'string' && (!picked || !picked.isPublic || picked.game)) return fail('That game has already started or is gone. Pick another.');
        const open = picked ?? rooms.findQuickRoom();
        if (open) {
          const r = rooms.join(open, p?.name, p?.avatar, null, p?.color);
          if (r.ok) {
            dressSeat(open, r.player.id, p?.accountToken);
            attach(socket, open, { kind: 'player', playerId: r.player.id });
            sendChat(open, socket);
            await broadcast(open);
            return { ok: true as const, code: open.code, playerId: r.player.id, token: r.player.token };
          }
          return fail(r.error);
        }
        // Nobody is waiting: start a public room and wait for others.
        if (!createLimit.take(ip)) return fail('You have made a lot of rooms. Please wait a little before making another.');
        if (!(await verifyCaptcha(p?.captcha, ip))) return fail('Please complete the check first.');
        const made = rooms.createOnline(`${String(p?.name ?? 'Player').slice(0, 20)}'s public game`, p?.name, p?.avatar, p?.color, undefined, undefined, true);
        if (!made.ok) return fail(made.error);
        rooms.seedBots(made.room);
        usage.room();
        dressSeat(made.room, made.player.id, p?.accountToken);
        attach(socket, made.room, { kind: 'player', playerId: made.player.id });
        await broadcast(made.room);
        return { ok: true as const, code: made.room.code, playerId: made.player.id, token: made.player.token };
      }),
    );

    socket.on(
      'chat:send',
      guarded(async (p: { text: string }) => {
        const code = socket.data.code;
        const room = code ? rooms.get(code) : undefined;
        const id = socket.data.identity;
        if (!room || id?.kind !== 'player') return fail('Join the room first');
        if (!room.chatEnabled) return fail('Chat is turned off in this room');
        const player = room.players.get(id.playerId);
        if (!player) return fail('You are not in this room');
        const now = Date.now();
        if (now - (lastFx.get('chat') ?? 0) < 1200) return fail('Slow down a little');
        // Whole-room volume cap: 40 messages a minute, however many people type.
        const win = (chatWindow.get(room.code) ?? []).filter((t) => now - t < 60_000);
        if (win.length >= 40) return fail('The chat is moving too fast. Wait a moment.');
        const clean = cleanChat(String(p?.text ?? ''));
        if (!clean.ok) return fail(clean.reason);
        // Friends only: a message reaches the people in this room who are mutual friends of the sender.
        // Public rooms: everyone in the room hears it, guests included, and the language filter has already run.
        let aud: string[];
        if (room.isPublic) {
          aud = [...room.players.values()].filter((o) => !o.bot).map((o) => o.id);
        } else {
          const me = player.accountId ? accounts.get(player.accountId) : undefined;
          if (!me) return fail('Make a player card and add friends to chat.');
          aud = [player.id, ...[...room.players.values()].filter((o) => o.id !== player.id && o.accountId && accounts.areFriends(me, accounts.get(o.accountId))).map((o) => o.id)];
          if (aud.length < 2) return fail('You can only chat with friends. Add them from the player list first.');
        }
        lastFx.set('chat', now);
        win.push(now);
        chatWindow.set(room.code, win);
        const msg: ChatMessage = { id: `${now}-${Math.random().toString(36).slice(2, 7)}`, playerId: player.id, name: player.name, text: clean.text, at: now };
        const log = chatLogs.get(room.code) ?? [];
        log.push({ ...msg, aud });
        if (log.length > 60) log.shift();
        chatLogs.set(room.code, log);
        for (const other of room.players.values()) if (aud.includes(other.id)) for (const sid of other.sockets) io.to(sid).emit('chat:message', msg);
        return { ok: true as const };
      }),
    );

    socket.on(
      'player:report',
      guarded(async (p: { playerId: string; reason?: string }) => {
        const code = socket.data.code;
        const room = code ? rooms.get(code) : undefined;
        const id = socket.data.identity;
        if (!room || id?.kind !== 'player') return fail('You are not in a room');
        const res = rooms.report(room, id.playerId, String(p?.playerId), p?.reason);
        if (!res.ok) return res;
        const target = room.players.get(String(p.playerId));
        const hostId = room.hostPlayerId;
        const host = hostId ? room.players.get(hostId) : undefined;
        for (const sid of host?.sockets ?? []) io.sockets.sockets.get(sid)?.emit('toast', { kind: 'info', message: `${target?.name ?? 'A player'} was reported (${res.count}). You can remove them from the player list.` });
        return { ok: true as const };
      }),
    );

    socket.on(
      'host:auth',
      guarded(async (p: { code: string; hostToken: string }) => {
        const room = rooms.get(p.code);
        if (!room || room.hostToken !== p.hostToken) return fail('Host session not recognised');
        attach(socket, room, { kind: 'host' });
        await broadcast(room);
        return { ok: true as const };
      }),
    );

    socket.on(
      'host:action',
      guarded(async (action) => {
        const code = socket.data.code;
        const room = code ? rooms.get(code) : undefined;
        const ident = socket.data.identity;
        const isHost = ident?.kind === 'host' || (ident?.kind === 'player' && !!room && rooms.isHostPlayer(room, ident.playerId));
        if (!room || !isHost) return fail('Only the host can do that');
        if (!action || typeof action !== 'object' || typeof (action as { type?: unknown }).type !== 'string') return fail('Bad action');
        const kicked = action.type === 'kick' ? room.players.get(String(action.playerId)) : undefined;
        if (action.type === 'setMap') {
          const acct = ident?.kind === 'player' ? room.players.get(ident.playerId)?.accountId : undefined;
          if (!canPick(action.mapId, acct ? accounts.get(acct) : null)) return fail('That map is locked. Earn it first');
        }
        const res = rooms.hostAction(room, action);
        if (res.ok) {
          if (kicked) {
            for (const sid of kicked.sockets) {
              const s = io.sockets.sockets.get(sid);
              if (s) {
                s.emit('kicked');
                leaveCurrent(s);
              }
            }
          }
          // A new game starts with a clean private channel: no chat from the last one.
          if (action.type === 'start' || action.type === 'restart' || action.type === 'nextGame' || action.type === 'newSeason') {
            teamLogs.delete(room.code);
            teamMarks.delete(room.code);
          }
          await broadcast(room);
        }
        return res;
      }),
    );

    socket.on(
      'player:join',
      guarded(async (p) => {
        if (!joinLimit.take(socket.data.ip)) return fail('Too many tries. Please wait a few minutes.');
        const room = rooms.get(p.code);
        if (!room) return fail('No room with that code');
        // Guests are welcome in every room, public ones included.
        const r = rooms.join(room, p.name, p.avatar, p.requestedRole, p.color, p.oldToken);
        if (!r.ok) return r;
        dressSeat(room, r.player.id, p.accountToken);
        attach(socket, room, { kind: 'player', playerId: r.player.id });
        sendChat(room, socket);
        await broadcast(room);
        return { ok: true as const, playerId: r.player.id, token: r.player.token };
      }),
    );

    socket.on(
      'player:auth',
      guarded(async (p) => {
        const room = rooms.get(p.code);
        if (!room) return fail('That room no longer exists');
        const player = rooms.authPlayer(room, p.playerId, p.token);
        if (!player) return fail('Your seat in this room was not recognised');
        attach(socket, room, { kind: 'player', playerId: player.id });
        sendHistory(room, socket);
        sendChat(room, socket);
        const fresh = rooms.rotateToken(player, room);
        await broadcast(room);
        return { ok: true as const, ...(fresh ? { token: fresh } : {}) };
      }),
    );

    socket.on(
      'player:move',
      guarded(async (p) => {
        const code = socket.data.code;
        const room = code ? rooms.get(code) : undefined;
        const id = socket.data.identity;
        if (!room || id?.kind !== 'player') return fail('You are not seated in a game');
        const res = rooms.move(room, id.playerId, p?.version, p?.to, p?.ticket);
        if (res.ok) await broadcast(room);
        return res;
      }),
    );

    socket.on(
      'player:decoy',
      guarded(async (p: { station: number }) => {
        const code = socket.data.code;
        const room = code ? rooms.get(code) : undefined;
        const id = socket.data.identity;
        if (!room || id?.kind !== 'player') return fail('You are not seated in a game');
        const res = rooms.decoy(room, id.playerId, p?.station);
        if (res.ok) await broadcast(room);
        return res;
      }),
    );

    socket.on(
      'player:double',
      guarded(async (p) => {
        const code = socket.data.code;
        const room = code ? rooms.get(code) : undefined;
        const id = socket.data.identity;
        if (!room || id?.kind !== 'player') return fail('You are not seated in a game');
        const res = rooms.doubleMove(room, id.playerId, p?.version);
        if (res.ok) await broadcast(room);
        return res;
      }),
    );


    socket.on(
      'player:react',
      guarded(async (p: { kind: ReactionKind }) => {
        const code = socket.data.code;
        const room = code ? rooms.get(code) : undefined;
        const id = socket.data.identity;
        if (!room || id?.kind !== 'player') return fail('Join the room first');
        const player = room.players.get(id.playerId);
        if (!player?.approved) return fail('Wait for the host to let you in');
        const kinds = [...REACTIONS.map((r) => r.id), 'taunt'];
        if (!kinds.includes(p?.kind)) return fail('Unknown reaction');
        if (p.kind === 'taunt' && room.game?.mrxPlayerId !== id.playerId) return fail('Only Mr. X can taunt');
        const now = Date.now();
        if (now - (lastFx.get('react') ?? 0) < 900) return fail('Slow down a little');
        lastFx.set('react', now);
        const fx: FxReaction = { id: `${now}-${Math.random().toString(36).slice(2, 7)}`, kind: p.kind, playerId: player.id, name: player.name, avatar: player.avatar, at: now, ...(p.kind === 'taunt' ? { text: TAUNTS[Math.floor(Math.random() * TAUNTS.length)] } : {}) };
        io.to(roomChannel(room.code)).emit('fx:reaction', fx);
        return { ok: true as const };
      }),
    );

    socket.on(
      'team:say',
      guarded(async (p: { text: string; ping?: number }) => {
        const code = socket.data.code;
        const room = code ? rooms.get(code) : undefined;
        const id = socket.data.identity;
        if (!room || id?.kind !== 'player') return fail('Join the room first');
        if (!room.game || !room.game.detectives[id.playerId]) return fail('Only detectives can use the team channel');
        const cleaned = String(p?.text ?? '').trim() ? cleanChat(String(p?.text ?? '').slice(0, 140)) : ({ ok: true, text: '' } as const);
        if (!cleaned.ok) return fail(cleaned.reason);
        const text = cleaned.text;
        const ping = Number.isInteger(p?.ping) && rooms.boardOf(room).has(p.ping!) ? p.ping : undefined;
        if (!text && ping === undefined) return fail('Say something first');
        const now = Date.now();
        if (now - (lastFx.get('team') ?? 0) < 400) return fail('Slow down a little');
        lastFx.set('team', now);
        const player = room.players.get(id.playerId)!;
        const msg: TeamMessage = { id: `${now}-${Math.random().toString(36).slice(2, 7)}`, playerId: player.id, name: player.name, text: text || `Look at station ${ping}`, ...(ping !== undefined ? { ping } : {}), at: now };
        const log = teamLog(room.code);
        log.push(msg);
        if (log.length > 60) log.shift();
        // Only detectives' sockets: the TV and Mr. X must never see this.
        for (const other of room.players.values()) {
          if (!room.game.detectives[other.id]) continue;
          for (const sid of other.sockets) io.to(sid).emit('team:message', msg);
        }
        return { ok: true as const };
      }),
    );

    socket.on(
      'player:ready',
      guarded(async () => {
        const code = socket.data.code;
        const room = code ? rooms.get(code) : undefined;
        const id = socket.data.identity;
        if (!room || id?.kind !== 'player') return fail('Join the room first');
        rooms.markReady(room, id.playerId);
        return { ok: true as const };
      }),
    );

    socket.on(
      'friend:request',
      guarded(async (p: { playerId: string }) => {
        const code = socket.data.code;
        const room = code ? rooms.get(code) : undefined;
        const id = socket.data.identity;
        if (!room || id?.kind !== 'player') return fail('Join the room first');
        if (!photoLimit.take(`${id.playerId}`)) return fail('Slow down a little');
        const mine = room.players.get(id.playerId)?.accountId;
        const theirs = room.players.get(String(p?.playerId ?? ''))?.accountId;
        const a = mine ? accounts.get(mine) : undefined;
        if (!a) return fail('Make a player card first, then you can add friends.');
        if (!theirs) return fail('That player has no player card yet.');
        const r = accounts.requestFriend(a, accounts.get(theirs));
        if (!r.ok) return fail(r.error);
        // Tell the other person straight away, with a button to add back.
        const target = room.players.get(String(p.playerId));
        const meSeat = room.players.get(id.playerId);
        if (target && meSeat && r.state !== 'already') for (const sid of target.sockets) io.to(sid).emit('friend:incoming', { playerId: meSeat.id, name: meSeat.name, state: r.state });
        await broadcast(room);
        return { ok: true as const, state: r.state };
      }),
    );

    socket.on(
      'player:color',
      guarded(async (p: { color: string }) => {
        const code = socket.data.code;
        const room = code ? rooms.get(code) : undefined;
        const id = socket.data.identity;
        if (!room || id?.kind !== 'player') return fail('Join the room first');
        if (!photoLimit.take(`${id.playerId}`)) return fail('Slow down a little');
        const res = rooms.setColor(room, id.playerId, p?.color);
        if (!res.ok) return fail(res.error);
        await broadcast(room);
        return { ok: true as const };
      }),
    );

    socket.on(
      'player:photo',
      guarded(async (p: { photo: string | null }) => {
        const code = socket.data.code;
        const room = code ? rooms.get(code) : undefined;
        const id = socket.data.identity;
        if (!room || id?.kind !== 'player') return fail('Join the room first');
        if (!photoLimit.take(`${id.playerId}`)) return fail('Slow down a little');
        const res = rooms.setPhoto(room, id.playerId, p?.photo ?? null);
        if (!res.ok) return fail(res.error);
        await broadcast(room);
        return { ok: true as const };
      }),
    );

    socket.on(
      'lobby:ready',
      guarded(async (p: { ready: boolean }) => {
        const code = socket.data.code;
        const room = code ? rooms.get(code) : undefined;
        const id = socket.data.identity;
        if (!room || id?.kind !== 'player') return fail('Join the room first');
        const res = rooms.setLobbyReady(room, id.playerId, p?.ready !== false);
        if (!res.ok) return fail(res.error);
        await broadcast(room);
        return { ok: true as const };
      }),
    );

    socket.on(
      'vote:kick',
      guarded(async (p: { playerId: string }) => {
        const code = socket.data.code;
        const room = code ? rooms.get(code) : undefined;
        const id = socket.data.identity;
        if (!room || id?.kind !== 'player') return fail('Join the room first');
        // One vote a few seconds per socket, so nobody can spray votes at every seat at once.
        const now = Date.now();
        if (now - (lastFx.get('vote') ?? 0) < 600) return fail('Slow down a little');
        lastFx.set('vote', now);
        const res = rooms.voteKick(room, id.playerId, String(p?.playerId ?? ''));
        if (!res.ok) return fail(res.error);
        if (res.carried) {
          const gone = [...io.sockets.sockets.values()].filter((s) => s.data.code === room.code && s.data.identity?.kind === 'player' && s.data.identity.playerId === String(p.playerId));
          for (const s of gone) {
            s.emit('kicked');
            s.leave(roomChannel(room.code));
          }
          io.to(roomChannel(room.code)).emit('toast', { kind: 'info', message: `${res.name} was voted out of the room.` });
        }
        await broadcast(room);
        return { ok: true as const };
      }),
    );

    socket.on(
      'team:mark',
      guarded(async (p: { station: number; mark: TeamMark | null }) => {
        const code = socket.data.code;
        const room = code ? rooms.get(code) : undefined;
        const id = socket.data.identity;
        if (!room || id?.kind !== 'player') return fail('Join the room first');
        if (!room.game || !room.game.detectives[id.playerId]) return fail('Only detectives share the notepad');
        if (!Number.isInteger(p?.station) || !rooms.boardOf(room).has(p.station)) return fail('Unknown station');
        const marks = teamMarks.get(room.code) ?? {};
        if (p.mark === 'maybe' || p.mark === 'out') marks[String(p.station)] = p.mark;
        else delete marks[String(p.station)];
        teamMarks.set(room.code, marks);
        // Detectives only: Mr. X and the TV never see the notepad.
        for (const other of room.players.values()) {
          if (!room.game.detectives[other.id]) continue;
          for (const sid of other.sockets) io.to(sid).emit('team:marks', marks);
        }
        return { ok: true as const };
      }),
    );

    socket.on(
      'player:leave',
      guarded(async () => {
        leaveCurrent(socket);
        return { ok: true as const };
      }),
    );

    socket.on(
      'spectate',
      guarded(async (p) => {
        const room = rooms.get(p.code);
        if (!watchLimit.take(socket.data.ip)) return fail('Too many tries. Please wait a few minutes.');
        if (!room) return fail('No room with that code');
        if (room.spectatorSockets.size >= MAX_SPECTATORS) return fail('This room has enough spectators already');
        attach(socket, room, { kind: 'spectator' });
        await broadcast(room);
        return { ok: true as const };
      }),
    );

    socket.on('disconnect', () => leaveCurrent(socket));
  });

  return { app, http, io, rooms, accounts, usage };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isMain || process.env.SY_START === '1') {
  const { http, io, rooms, usage } = createApp(process.env.DATA_DIR ?? dataDirDefault());
  void (async () => {
    if (process.env.REDIS_URL) {
      rooms.mirror = await redisMirror(process.env.REDIS_URL);
      if (rooms.mirror) {
        const n = await rooms.restoreFromMirror();
        console.log(`Redis mirror on${n ? `: restored ${n} room(s)` : ''}`);
      }
    }
  })();
  // Save everything before the process ends, so a restart or Ctrl+C never loses a game.
  const flush = () => {
    try {
      rooms.flushAll();
    } catch (e) {
      console.warn('Could not flush rooms', e);
    }
  };
  let stopping = false;
  const shutdown = (why: string) => {
    if (stopping) return;
    stopping = true;
    console.log(`Shutting down (${why}): saving rooms`);
    io.emit('toast', { kind: 'info', message: 'The game server is restarting. You will be reconnected in a moment and your seat is safe.' });
    flush();
    usage.stop();
    // Give the message and the Redis writes a moment to leave, then stop accepting connections.
    setTimeout(() => http.close(() => process.exit(0)), 1500).unref();
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('uncaughtException', (e) => {
    console.error('uncaughtException', e);
    flush();
    void alert(`Caughtya crashed: ${e.message}`).finally(() => process.exit(1));
  });
  process.on('unhandledRejection', (e) => {
    console.error('unhandledRejection', e);
    void alert(`Unhandled promise rejection: ${String((e as Error)?.message ?? e)}`);
  });
  http.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT} (public address: ${joinBase()}, client ip hash example: ${hashIp('127.0.0.1')})`);
    if (!existsSync(CLIENT_DIST)) console.log('Client build not found: in development run the Vite dev server too (npm run dev).');
  });
}
