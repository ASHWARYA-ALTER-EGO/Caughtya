import { io, type Socket } from 'socket.io-client';
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Ack, ClientToServerEvents, ClientView, FxReaction, HostAction, ReactionKind, ServerToClientEvents, TeamMessage, Ticket } from '@sy/shared';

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
    g.__sySocket = io({ transports: ['websocket', 'polling'], autoConnect: true, reconnection: true, reconnectionDelayMax: 4000 });
  }
  return g.__sySocket;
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
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ ok: false, error: 'No response from the server' }), 8000);
    const cb = (r: AckResult<Record<string, unknown>>) => {
      clearTimeout(timer);
      resolve(r);
    };
    if (payload === undefined) (s as Socket).emit(ev, cb);
    else (s as Socket).emit(ev, payload, cb);
  });
}

export interface Toast {
  id: number;
  kind: 'info' | 'error' | 'success';
  message: string;
}

export interface GameContextValue {
  view: ClientView | null;
  connected: boolean;
  session: Session | null;
  authState: 'idle' | 'authing' | 'ok' | 'failed';
  setSession: (s: Session | null) => void;
  toasts: Toast[];
  toast: (kind: Toast['kind'], message: string) => void;
  hostAction: (a: HostAction) => Promise<AckResult<Record<string, unknown>>>;
  move: (version: number, to: number, ticket: Ticket) => Promise<AckResult<Record<string, unknown>>>;
  doubleMove: (version: number) => Promise<AckResult<Record<string, unknown>>>;
  leave: () => Promise<void>;
  /** Recent table-talk reactions (the TV animates these). */
  fx: FxReaction[];
  /** Detectives' private channel, newest last. */
  team: TeamMessage[];
  react: (kind: ReactionKind) => Promise<AckResult<Record<string, unknown>>>;
  say: (text: string, ping?: number) => Promise<AckResult<Record<string, unknown>>>;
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
  const [session, setSessionState] = useState<Session | null>(() => loadSession());
  const [authState, setAuthState] = useState<GameContextValue['authState']>('idle');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [fx, setFx] = useState<FxReaction[]>([]);
  const [team, setTeam] = useState<TeamMessage[]>([]);
  const sessionRef = useRef(session);
  sessionRef.current = session;

  const toast = (kind: Toast['kind'], message: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, kind, message }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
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
      if (r.ok) setAuthState('ok');
      else {
        setAuthState('failed');
        toast('error', r.error);
      }
      openAuthGate();
    };
    const onConnect = () => {
      resetAuthGate();
      setConnected(true);
      void auth();
    };
    const onDisconnect = () => setConnected(false);
    const onView = (v: ClientView) => setView(v);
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
    s.on('fx:reaction', onFx);
    s.on('team:message', onTeam);
    s.on('team:history', onTeamHistory);
    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);
    s.on('view', onView);
    s.on('toast', onToast);
    s.on('kicked', onKicked);
    if (s.connected) onConnect();
    return () => {
      s.off('fx:reaction', onFx);
      s.off('team:message', onTeam);
      s.off('team:history', onTeamHistory);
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
      session,
      authState,
      setSession,
      toasts,
      toast,
      hostAction: (a) => emitAuthed('host:action', a),
      move: (version, to, ticket) => emitAuthed('player:move', { version, to, ticket }),
      doubleMove: (version) => emitAuthed('player:double', { version }),
      fx,
      team,
      react: (kind) => emitAuthed('player:react', { kind }),
      say: (text, ping) => emitAuthed('team:say', { text, ...(ping !== undefined ? { ping } : {}) }),
      leave: async () => {
        await emitAck('player:leave', undefined);
        setSession(null);
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [view, connected, session, authState, toasts, fx, team],
  );
}
