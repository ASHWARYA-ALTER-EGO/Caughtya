import express from 'express';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { existsSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { Server, type Socket } from 'socket.io';
import { REACTIONS, TAUNTS, type ClientToServerEvents, type FxReaction, type Identity, type ReactionKind, type ServerToClientEvents, type TeamMark, TeamMessage } from '@sy/shared';
import { RoomManager, dataDirDefault, type Room } from './rooms.js';

interface SocketData {
  code?: string;
  identity?: Identity;
  bucket: { tokens: number; last: number };
}

type IoServer = Server<ClientToServerEvents, ServerToClientEvents, {}, SocketData>;
type IoSocket = Socket<ClientToServerEvents, ServerToClientEvents, {}, SocketData>;

const PORT = Number(process.env.PORT ?? 3001);
const PUBLIC_URL = process.env.PUBLIC_URL?.replace(/\/$/, '');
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
  if (PUBLIC_URL) return PUBLIC_URL;
  const lan = lanAddress();
  return `http://${lan ?? 'localhost'}:${PORT}`;
}

export function createApp(dataDir = dataDirDefault()) {
  const app = express();
  const http = createServer(app);
  const io: IoServer = new Server(http, {
    cors: { origin: true },
    maxHttpBufferSize: 24 * 1024, // room for one small selfie badge
    pingInterval: 10_000,
    pingTimeout: 20_000,
  });
  const rooms = new RoomManager(dataDir);

  app.disable('x-powered-by');
  app.get('/api/info', (_req, res) => {
    const all = Object.entries(networkInterfaces()).flatMap(([name, list]) => (list ?? []).filter((n) => n.family === 'IPv4' && !n.internal).map((n) => ({ name, address: n.address })));
    res.json({ joinBase: joinBase(), rooms: rooms.rooms.size, interfaces: all });
  });
  app.get('/api/rooms/:code', (req, res) => {
    const room = rooms.get(req.params.code);
    if (!room) return res.status(404).json({ ok: false, error: 'Room not found' });
    res.json({ ok: true, name: room.name, phase: room.game?.phase ?? 'lobby', players: room.players.size, mapId: room.mapId });
  });

  // Selfie badges: served by address so the room view stays small.
  app.get('/api/photo/:code/:id', (req, res) => {
    const room = rooms.get(req.params.code);
    const photo = room ? rooms.photoOf(room, req.params.id) : null;
    if (!photo) return res.status(404).end();
    res.setHeader('Content-Type', photo.type);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(photo.bytes);
  });

  if (existsSync(CLIENT_DIST)) {
    // Hashed build files never change, so they cache for good. Everything else (map art, sounds, the page itself)
    // is revalidated every time, so an updated game never shows a stale map or plays an old sound.
    app.use(
      express.static(CLIENT_DIST, {
        index: false,
        setHeaders: (res, file) => {
          res.setHeader('Cache-Control', file.includes(`${sep}assets${sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache');
        },
      }),
    );
    app.get('*', (_req, res) => res.sendFile(join(CLIENT_DIST, 'index.html')));
  } else {
    app.get('/', (_req, res) => res.type('text').send('Scotland Yard server is running. Start the client (npm run dev -w client) or build it.'));
  }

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

  const teamLogs = new Map<string, TeamMessage[]>();
  const teamMarks = new Map<string, Record<string, TeamMark>>();
  const fail = (error: string) => ({ ok: false as const, error });

  // Server-authoritative turn timer: one sweep per second over live rooms.
  setInterval(() => {
    for (const room of rooms.rooms.values()) {
      const changed = rooms.tick(room);
      if (rooms.botStep(room) || changed) void broadcast(room);
    }
  }, 1000).unref();

  io.on('connection', (socket) => {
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

    const guarded =
      <P, R>(handler: (p: P) => R | Promise<R>) =>
      async (p: P, ack?: (r: R | { ok: false; error: string }) => void) => {
        const reply = typeof ack === 'function' ? ack : () => {};
        if (!allow(socket)) return reply(fail('Too many requests. Slow down a little.'));
        try {
          reply(await handler(p ?? ({} as P)));
        } catch (e) {
          console.error('handler error', e);
          reply(fail('Something went wrong on the server'));
        }
      };

    socket.on(
      'host:create',
      guarded(async (p: { roomName?: string; mapId?: unknown; rules?: unknown; seasonGames?: unknown }) => {
        const made = rooms.create(p?.roomName, p?.mapId, p?.rules, p?.seasonGames);
        if (!made.ok) return fail(made.error);
        const room = made.room;
        attach(socket, room, { kind: 'host' });
        await broadcast(room);
        return { ok: true as const, code: room.code, hostToken: room.hostToken };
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
        if (!room || socket.data.identity?.kind !== 'host') return fail('Only the host can do that');
        if (!action || typeof action !== 'object' || typeof (action as { type?: unknown }).type !== 'string') return fail('Bad action');
        const kicked = action.type === 'kick' ? room.players.get(String(action.playerId)) : undefined;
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
        const room = rooms.get(p.code);
        if (!room) return fail('No room with that code');
        const r = rooms.join(room, p.name, p.avatar, p.requestedRole, p.color, p.oldToken);
        if (!r.ok) return r;
        attach(socket, room, { kind: 'player', playerId: r.player.id });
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
        await broadcast(room);
        return { ok: true as const };
      }),
    );

    socket.on(
      'player:move',
      guarded(async (p) => {
        const code = socket.data.code;
        const room = code ? rooms.get(code) : undefined;
        const id = socket.data.identity;
        if (!room || id?.kind !== 'player') return fail('You are not seated in a game');
        if (rooms.seatControlled(room, id.playerId)) return fail('This game is played on the TV right now');
        const res = rooms.move(room, id.playerId, p?.version, p?.to, p?.ticket);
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
        if (rooms.seatControlled(room, id.playerId)) return fail('This game is played on the TV right now');
        const res = rooms.doubleMove(room, id.playerId, p?.version);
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
        if (rooms.seatControlled(room, id.playerId)) return fail('This game is played on the TV right now');
        const res = rooms.decoy(room, id.playerId, p?.station);
        if (res.ok) await broadcast(room);
        return res;
      }),
    );

    socket.on(
      'device:act',
      guarded(async (p: { type: 'seatMove' | 'seatDouble' | 'seatDecoy'; playerId: string }) => {
        const code = socket.data.code;
        const room = code ? rooms.get(code) : undefined;
        const id = socket.data.identity;
        if (!room || id?.kind !== 'player') return fail('Join the room first');
        const res = rooms.deviceAction(room, id.playerId, p);
        if (res.ok) await broadcast(room);
        return res;
      }),
    );

    socket.on(
      'player:photo',
      guarded(async (p: { data: string | null }) => {
        const code = socket.data.code;
        const room = code ? rooms.get(code) : undefined;
        const id = socket.data.identity;
        if (!room || id?.kind !== 'player') return fail('Join the room first');
        const res = rooms.setPhoto(room, id.playerId, p?.data ?? null);
        if (res.ok) await broadcast(room);
        return res;
      }),
    );

    socket.on(
      'player:squad',
      guarded(async (p: { name: string }) => {
        const code = socket.data.code;
        const room = code ? rooms.get(code) : undefined;
        const id = socket.data.identity;
        if (!room || id?.kind !== 'player') return fail('Join the room first');
        const res = rooms.setSquad(room, id.playerId, p?.name);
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
        const text = String(p?.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 140);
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
        if (!room) return fail('No room with that code');
        attach(socket, room, { kind: 'spectator' });
        await broadcast(room);
        return { ok: true as const };
      }),
    );

    socket.on('disconnect', () => leaveCurrent(socket));
  });

  return { app, http, io, rooms };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isMain || process.env.SY_START === '1') {
  const { http, rooms } = createApp(process.env.DATA_DIR ?? dataDirDefault());
  // Save everything before the process ends, so a restart or Ctrl+C never loses a game.
  const flush = () => {
    try {
      rooms.flushAll();
    } catch (e) {
      console.warn('Could not flush rooms', e);
    }
  };
  process.on('SIGINT', () => (flush(), process.exit(0)));
  process.on('SIGTERM', () => (flush(), process.exit(0)));
  process.on('exit', flush);
  http.listen(PORT, '0.0.0.0', () => {
    console.log(`Scotland Yard server listening on http://localhost:${PORT}`);
    console.log(`Phones on this network can reach it at ${joinBase()}`);
    if (!existsSync(CLIENT_DIST)) console.log('Client build not found: in development run the Vite dev server too (npm run dev).');
  });
}
