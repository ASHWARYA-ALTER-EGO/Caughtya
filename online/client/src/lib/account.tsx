/**
 * The signed-in player.
 *
 * The session token is kept in this device's own storage and sent with every account request. Sessions last
 * well over a year and their clock restarts on each visit, so somebody who plays now and then is never
 * signed out and never has to type a password twice on the same device.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DeedKey, Loadout } from '@sy/shared';

export interface PublicAccount {
  id: string;
  username: string;
  display: string;
  level: number;
  xp: number;
  deeds: Partial<Record<DeedKey, number>>;
  achieved?: string[];
  unlocked: string[];
  loadout: Loadout;
  createdAt: number;
}

const TOKEN_KEY = 'sy.account.token.v1';
/** A copy of the last profile, so the page can show who you are before the server answers. */
const CACHE_KEY = 'sy.account.cache.v1';

function readToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? '';
  } catch {
    return '';
  }
}
function writeToken(t: string | null) {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* private browsing: they stay signed in for this tab only */
  }
}
function readCache(): PublicAccount | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as PublicAccount) : null;
  } catch {
    return null;
  }
}
function writeCache(a: PublicAccount | null) {
  try {
    if (a) localStorage.setItem(CACHE_KEY, JSON.stringify(a));
    else localStorage.removeItem(CACHE_KEY);
  } catch {
    /* ignore */
  }
}

export type Answer<T = unknown> = ({ ok: true } & T) | { ok: false; error: string };

export async function call<T>(path: string, body?: unknown, token?: string): Promise<Answer<T>> {
  try {
    const r = await fetch(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    if (!r.ok || j.ok === false) return { ok: false, error: String(j.error ?? "That didn't go through. Check your connection and try again.") };
    return j as Answer<T>;
  } catch {
    return { ok: false, error: 'No connection. Check your internet and try again.' };
  }
}

interface AccountValue {
  account: PublicAccount | null;
  /** True until the first check against the server is done, so pages do not flash "signed out". */
  loading: boolean;
  signedIn: boolean;
  signUp: (username: string, password: string) => Promise<Answer<{ recoveryCode: string }>>;
  signIn: (username: string, password: string) => Promise<Answer>;
  recover: (username: string, code: string, password: string) => Promise<Answer<{ recoveryCode: string }>>;
  signOut: () => Promise<void>;
  changePassword: (current: string, next: string) => Promise<Answer>;
  newRecoveryCode: (password: string) => Promise<Answer<{ recoveryCode: string }>>;
  setLoadout: (want: Partial<Loadout>) => Promise<Answer>;
  deleteAccount: (password: string) => Promise<Answer>;
  /** Pulls the profile again, for instance after a game has added experience. */
  refresh: () => Promise<void>;
  /** The token, for the parts of the game that talk over the socket. */
  token: string;
}

const Ctx = createContext<AccountValue | null>(null);

export function useAccount(): AccountValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAccount outside AccountProvider');
  return v;
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState(readToken);
  const [account, setAccount] = useState<PublicAccount | null>(readCache);
  const [loading, setLoading] = useState(true);
  const live = useRef(true);
  useEffect(() => () => void (live.current = false), []);

  const adopt = useCallback((t: string, a: PublicAccount) => {
    writeToken(t);
    writeCache(a);
    setToken(t);
    setAccount(a);
  }, []);

  const forget = useCallback(() => {
    writeToken(null);
    writeCache(null);
    setToken('');
    setAccount(null);
  }, []);

  const refresh = useCallback(async () => {
    const t = readToken();
    if (!t) {
      setAccount(null);
      setLoading(false);
      return;
    }
    const r = await call<{ account: PublicAccount }>('/api/auth/me', undefined, t);
    if (!live.current) return;
    if (r.ok) {
      writeCache(r.account);
      setAccount(r.account);
    } else if (r.error === 'Not signed in') {
      // Only a server that actually knows this token is dead clears it. A network blip must never
      // sign somebody out.
      forget();
    }
    setLoading(false);
  }, [forget]);

  useEffect(() => {
    void refresh();
    // Coming back to the tab after a long time: make sure the level and unlocks on screen are current.
    const onShow = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [refresh]);

  const value = useMemo<AccountValue>(
    () => ({
      account,
      loading,
      signedIn: !!account,
      token,
      refresh,
      async signUp(username, password) {
        const r = await call<{ token: string; account: PublicAccount; recoveryCode: string }>('/api/auth/signup', { username, password });
        if (!r.ok) return r;
        adopt(r.token, r.account);
        return { ok: true, recoveryCode: r.recoveryCode };
      },
      async signIn(username, password) {
        const r = await call<{ token: string; account: PublicAccount }>('/api/auth/login', { username, password });
        if (!r.ok) return r;
        adopt(r.token, r.account);
        return { ok: true };
      },
      async recover(username, code, password) {
        const r = await call<{ token: string; account: PublicAccount; recoveryCode: string }>('/api/auth/recover', { username, code, password });
        if (!r.ok) return r;
        adopt(r.token, r.account);
        return { ok: true, recoveryCode: r.recoveryCode };
      },
      async signOut() {
        const t = readToken();
        forget();
        if (t) await call('/api/auth/logout', {}, t);
      },
      async changePassword(current, next) {
        return call('/api/auth/password', { current, next }, readToken());
      },
      async newRecoveryCode(password) {
        return call<{ recoveryCode: string }>('/api/auth/new-recovery-code', { password }, readToken());
      },
      async setLoadout(want) {
        const r = await call<{ loadout: Loadout }>('/api/auth/loadout', want, readToken());
        if (r.ok && account) {
          const next = { ...account, loadout: r.loadout };
          writeCache(next);
          setAccount(next);
        }
        return r;
      },
      async deleteAccount(password) {
        const r = await call('/api/auth/delete', { password }, readToken());
        if (r.ok) forget();
        return r;
      },
    }),
    [account, loading, token, adopt, forget, refresh],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Checks a username while it is being typed, without a request on every keystroke. */
export function useNameFree(username: string): 'idle' | 'checking' | 'free' | 'taken' {
  const [state, setState] = useState<'idle' | 'checking' | 'free' | 'taken'>('idle');
  useEffect(() => {
    if (!/^[A-Za-z0-9_]{3,16}$/.test(username)) {
      setState('idle');
      return;
    }
    setState('checking');
    let gone = false;
    const t = setTimeout(async () => {
      const r = await call<{ available: boolean }>(`/api/auth/available?username=${encodeURIComponent(username)}`);
      if (!gone) setState(r.ok && r.available ? 'free' : 'taken');
    }, 400);
    return () => {
      gone = true;
      clearTimeout(t);
    };
  }, [username]);
  return state;
}
