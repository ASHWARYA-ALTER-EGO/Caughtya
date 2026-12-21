import { haptic } from './lib/haptics';
import { io, type Socket } from 'socket.io-client';
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { activeMap } from '@sy/shared';
import { fun } from './lib/fun';
import type { Ack, ChatMessage, ClientToServerEvents, ClientView, FxReaction, HostAction, ReactionKind, ServerToClientEvents, TeamMark, TeamMessage, Ticket } from '@sy/shared';
import { setPlayerColors } from './lib/format';

export type SySocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export type Session =
  | { kind: 'host'; code: string; hostToken: string }
  | { kind: 'player'; code: string; playerId: string; token: string; name: string }
  | { kind: 'spectator'; code: string };

const KEY = 'sy.session.v1';

export function loadSession(): Session | null {
  try {
    // sessionStorage first so a TV tab and a phone tab in one browser keep separate seats; localStorage survives a closed tab.
    const raw = sessionStorage.getItem(KEY) ?? localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}
export function saveSession(s: Session | null) {
  try {
    if (s) {
      sessionStorage.setItem(KEY, JSON.stringify(s));
      localStorage.setItem(KEY, JSON.stringify(s));
    } else {
      sessionStorage.removeItem(KEY);
      localStorage.removeItem(KEY);
    }
  } catch {
    /* storage unavailable */
  }
}

// Kept on globalThis so Vite HMR module re-evaluation does not open a second, unauthenticated connection.
const g = globalThis as unknown as { __sySocket?: SySocket };

/** Resolves once the current connection has been authenticated (or when there is nothing to authenticate). */
let authReady: Promise<void> = Promise.resolve();
let resolveAuth: () => void = () => {};
function resetAuthGate() {
  authReady = new Promise<void>((r) => (resolveAuth = r));
}
function openAuthGate() {
  resolveAuth();
}
export function whenAuthed(timeoutMs = 6000): Promise<void> {
  return Promise.race([authReady, new Promise<void>((r) => setTimeout(r, timeoutMs))]);
}
export function getSocket(): SySocket {
  if (!g.__sySocket) {
    // Start with HTTP polling for reliable iOS Safari connections, then upgrade when possible.
    g.__sySocket = io({ transports: ['polling', 'websocket'], upgrade: true, autoConnect: true, reconnection: true, reconnectionDelayMax: 4000 });
  }
  return g.__sySocket;
}

let pending = 0;
function setBusy(delta: number) {
  pending = Math.max(0, pending + delta);
  window.dispatchEvent(new CustomEvent('sy:busy', { detail: pending }));
}

type AckResult<T> = Parameters<Ack<T>>[0];
/** Like emitAck, but waits for (re)authentication first so a tap right after a reconnect is not rejected. */
export async function emitAuthed<K extends keyof ClientToServerEvents>(
  ev: K,
  payload: Parameters<ClientToServerEvents[K]>[0] extends Ack ? undefined : Parameters<ClientToServerEvents[K]>[0],
): Promise<AckResult<Record<string, unknown>>> {
  await whenAuthed();
  return emitAck(ev, payload);
}

export function emitAck<K extends keyof ClientToServerEvents>(
  ev: K,
  payload: Parameters<ClientToServerEvents[K]>[0] extends Ack ? undefined : Parameters<ClientToServerEvents[K]>[0],
): Promise<AckResult<Record<string, unknown>>> {
  const s = getSocket();
  const quiet = ev === 'chat:send' || ev === 'player:react' || ev === 'team:say';
  if (!quiet) setBusy(1);
  return new Promise((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let connectTimer: ReturnType<typeof setTimeout> | undefined;
    const finish = (result: AckResult<Record<string, unknown>>) => {
      if (settled) return;
      settled = true;
      if (!quiet) setBusy(-1);
      if (timer) clearTimeout(timer);
      if (connectTimer) clearTimeout(connectTimer);
      s.off('connect', send);
      resolve(result);
    };
    const cb = (r: AckResult<Record<string, unknown>>) => {
      finish(r);
    };
    const send = () => {
      if (settled) return;
      // Start the response timeout only after Safari has completed its socket
      // handshake. Socket.IO otherwise buffers this emit while the timeout is
      // already running, which makes a slow mobile reconnect look like a join
      // failure.
      timer = setTimeout(() => finish({ ok: false, error: 'No response from the server' }), 8000);
      if (payload === undefined) (s as Socket).emit(ev, cb);
      else (s as Socket).emit(ev, payload, cb);
    };
    if (s.connected) send();
    else {
      s.once('connect', send);
      s.connect();
      connectTimer = setTimeout(() => finish({ ok: false, error: 'Unable to connect to the server' }), 14000);
    }
  });
}

export interface Toast {
  id: number;
  kind: 'info' | 'error' | 'success';
  message: string;
  /** A button on the toast, such as "Add back". */
  action?: { label: string; run: () => void };
}

export interface GameContextValue {
  view: ClientView | null;
  connected: boolean;
  /** True once the connection has been missing long enough to tell the player. */
  offline: boolean;
  session: Session | null;
  authState: 'idle' | 'authing' | 'ok' | 'failed';
  setSession: (s: Session | null) => void;
  toasts: Toast[];
  toast: (kind: Toast['kind'], message: string, action?: Toast['action']) => void;
  hostAction: (a: HostAction) => Promise<AckResult<Record<string, unknown>>>;
  move: (version: number, to: number, ticket: Ticket) => Promise<AckResult<Record<string, unknown>>>;
  doubleMove: (version: number) => Promise<AckResult<Record<string, unknown>>>;
  leave: () => Promise<void>;
  /** Recent table-talk reactions (the TV animates these). */
  fx: FxReaction[];
  /** Detectives' private channel, newest last. */
  team: TeamMessage[];
  /** Everybody chat for the room, newest last. */
  chat: ChatMessage[];
  sendChat: (text: string) => Promise<AckResult<Record<string, unknown>>>;
  react: (kind: ReactionKind) => Promise<AckResult<Record<string, unknown>>>;
  say: (text: string, ping?: number) => Promise<AckResult<Record<string, unknown>>>;
  /** The detectives' shared notepad: station number to mark. */
  /** Tell the server the opening role card and draw are done. */
  ready: () => Promise<AckResult<Record<string, unknown>>>;
  marks: Record<string, TeamMark>;
  mark: (station: number, mark: TeamMark | null) => Promise<AckResult<Record<string, unknown>>>;
}

export const GameContext = createContext<GameContextValue | null>(null);

export function useGame(): GameContextValue {
  const v = useContext(GameContext);
  if (!v) throw new Error('GameContext missing');
  return v;
}

/** Owns the socket, the stored session, re-authentication on (re)connect, the latest view and toasts. */
export function useGameProvider(): GameContextValue {
  const [view, setView] = useState<ClientView | null>(null);
  const [connected, setConnected] = useState(false);
  // "offline" only turns on after a real drop that lasts, or a first connection that is slow.
  // Every page load starts disconnected for a moment; that is not worth a red banner.
  const [offline, setOffline] = useState(false);
  const offlineTimer = useRef<number | undefined>(undefined);
  const [session, setSessionState] = useState<Session | null>(() => loadSession());
  const [authState, setAuthState] = useState<GameContextValue['authState']>('idle');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [fx, setFx] = useState<FxReaction[]>([]);
  const [team, setTeam] = useState<TeamMessage[]>([]);
  const [marks, setMarks] = useState<Record<string, TeamMark>>({});
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const sessionRef = useRef(session);
  sessionRef.current = session;

  const toast = (kind: Toast['kind'], message: string, action?: Toast['action']) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, kind, message, action }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), action ? 9000 : 3500);
  };

  const setSession = (s: Session | null) => {
    saveSession(s);
    setSessionState(s);
    if (!s) {
      setView(null);
      setAuthState('idle');
    }
  };

  useEffect(() => {
    const s = getSocket();
    const auth = async () => {
      const ses = sessionRef.current;
      if (!ses) return openAuthGate();
      setAuthState('authing');
      let r: AckResult<Record<string, unknown>>;
      if (ses.kind === 'host') r = await emitAck('host:auth', { code: ses.code, hostToken: ses.hostToken });
      else if (ses.kind === 'player') r = await emitAck('player:auth', { code: ses.code, playerId: ses.playerId, token: ses.token });
      else r = await emitAck('spectate', { code: ses.code });
      if (r.ok) {
        setAuthState('ok');
        // The server swaps old seat tokens for new ones now and then: keep the fresh one.
        if (ses.kind === 'player' && typeof r.token === 'string') {
          const next = { ...ses, token: r.token };
          saveSession(next);
          setSessionState(next);
        }
      }
      else {
        setAuthState('failed');
        // A saved seat in a room that has since closed is not news: forget it quietly instead of
        // flashing an old error on whatever page the player opened.
        if (/no longer exists|not recognised|No room with that code/i.test(r.error)) setSession(null);
        else toast('error', r.error);
      }
      openAuthGate();
    };
    const onConnect = () => {
      window.clearTimeout(offlineTimer.current);
      setOffline(false);
      resetAuthGate();
      setConnected(true);
      void auth();
    };
    const onDisconnect = () => {
      setConnected(false);
      window.clearTimeout(offlineTimer.current);
      offlineTimer.current = window.setTimeout(() => setOffline(true), 2500);
    };
    if (!s.connected) offlineTimer.current = window.setTimeout(() => setOffline(!s.connected), 6000);
    let lastCode = '';
    let lastStart: number | null | undefined;
    const onView = (v: ClientView) => {
      // A different room means a different game: never carry chat or reactions across.
      if (v.room.mapId !== activeMap && !/^\/(host|join)/.test(window.location.pathname)) {
        // This screen was drawn with the other board. Remember the room's map and reload once (the seat is kept).
        try {
          const tried = sessionStorage.getItem('sy.mapReload');
          if (tried !== v.room.mapId) {
            sessionStorage.setItem('sy.mapReload', v.room.mapId);
            localStorage.setItem('sy.map', v.room.mapId);
            window.location.reload();
            return;
          }
        } catch {
          /* storage blocked: carry on with the board we have */
        }
      } else {
        try {
          sessionStorage.removeItem('sy.mapReload');
        } catch {
          /* ignore */
        }
      }
      const started = v.room.game?.startedAt ?? null;
      if (v.room.code !== lastCode || (lastStart !== undefined && started !== lastStart)) {
        const newRoom = lastCode !== '' && v.room.code !== lastCode;
        lastCode = v.room.code;
        if (newRoom) setChat([]);
        setTeam([]);
        setFx([]);
        setMarks({});
      }
      lastStart = started;
      setPlayerColors(v.room.players);
      setView(v);
    };
    const onToast = (t: { kind: Toast['kind']; message: string }) => toast(t.kind, t.message);
    const onKicked = () => {
      toast('error', 'The host removed you from the room');
      setSession(null);
    };
    const onFx = (r: FxReaction) => {
      setFx((l) => [...l.slice(-9), r]);
      setTimeout(() => setFx((l) => l.filter((x) => x.id !== r.id)), 7000);
    };
    const onTeam = (m: TeamMessage) => setTeam((l) => (l.some((x) => x.id === m.id) ? l : [...l.slice(-59), m]));
    const onTeamHistory = (m: TeamMessage[]) => setTeam(m);
    const onMarks = (m: Record<string, TeamMark>) => setMarks(m);
    const onChat = (m: ChatMessage) => setChat((l) => (l.some((x) => x.id === m.id) ? l : [...l.slice(-79), m]));
    const onChatHistory = (m: ChatMessage[]) => setChat(m);
    const onFriend = (m: { playerId: string; name: string; state: string }) => {
      haptic('message');
      if (m.state === 'friends') {
        toast('success', `You and ${m.name} are now friends. You can chat.`);
        return;
      }
      toast('info', `${m.name} added you as a friend`, {
        label: 'Add back',
        run: () => void emitAuthed('friend:request', { playerId: m.playerId }).then((r) => toast(r.ok ? 'success' : 'error', r.ok ? `You and ${m.name} are now friends.` : (r as { error: string }).error)),
      });
    };
    const onClosed = (m: { message: string }) => {
      toast('info', m.message);
      setSession(null);
    };
    s.on('room:closed', onClosed);
    s.on('friend:incoming', onFriend);
    s.on('chat:message', onChat);
    s.on('chat:history', onChatHistory);
    s.on('team:marks', onMarks);
    s.on('fx:reaction', onFx);
    s.on('team:message', onTeam);
    s.on('team:history', onTeamHistory);
    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);
    s.on('view', onView);
    s.on('toast', onToast);
    s.on('kicked', onKicked);
    const wake = () => {
      if (!document.hidden && !s.connected) s.connect();
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    window.addEventListener('focus', wake);
    if (s.connected) onConnect();
    return () => {
      s.off('room:closed', onClosed);
      s.off('friend:incoming', onFriend);
      s.off('chat:message', onChat);
      s.off('chat:history', onChatHistory);
      s.off('team:marks', onMarks);
      s.off('fx:reaction', onFx);
      s.off('team:message', onTeam);
      s.off('team:history', onTeamHistory);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
      window.removeEventListener('focus', wake);
      s.off('connect', onConnect);
      s.off('disconnect', onDisconnect);
      s.off('view', onView);
      s.off('toast', onToast);
      s.off('kicked', onKicked);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return useMemo<GameContextValue>(
    () => ({
      view,
      connected,
      offline,
      session,
      authState,
      setSession,
      toasts,
      toast,
      hostAction: async (a) => {
        const r = await emitAuthed('host:action', a);
        // One typewriter strike when a lobby setting changes, so a change is heard as well as seen.
        if (r.ok && ['setMap', 'updateRules', 'updateTimer', 'setSeason', 'setBotLevel', 'setPublic'].includes(a.type)) fun.blip();
        return r;
      },
      move: (version, to, ticket) => emitAuthed('player:move', { version, to, ticket }),
      doubleMove: (version) => emitAuthed('player:double', { version }),
      fx,
      team,
      chat,
      sendChat: (text) => emitAuthed('chat:send', { text }),
      react: (kind) => emitAuthed('player:react', { kind }),
      say: (text, ping) => emitAuthed('team:say', { text, ...(ping !== undefined ? { ping } : {}) }),
      ready: () => emitAuthed('player:ready', undefined),
      marks,
      mark: (station, mark) => emitAuthed('team:mark', { station, mark }),
      leave: async () => {
        await emitAck('player:leave', undefined);
        setSession(null);
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [view, connected, offline, session, authState, toasts, fx, team, marks, chat],
  );
}
