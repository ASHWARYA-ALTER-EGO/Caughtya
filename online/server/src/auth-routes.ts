/**
 * The sign-up and sign-in endpoints.
 *
 * These are the only places on the server where a password is ever seen, so the limits here are tighter
 * than anywhere else: a slow drip per address, a lockout per username after repeated wrong guesses, and
 * a small body limit. Nothing here ever logs what was typed.
 */
import type { Express, Request, Response } from 'express';
import express from 'express';
import type { Accounts, Account } from './accounts.js';
import { IpLimiter, WindowLimiter, clientIp } from './security.js';
import { createHash, timingSafeEqual } from 'node:crypto';

/** Counts wrong guesses against one username and locks it for a while. Stops slow guessing from many addresses. */
class Lockout {
  private hits = new Map<string, { n: number; until: number }>();
  constructor(private readonly max = 8, private readonly lockMs = 15 * 60_000) {
    setInterval(() => {
      const now = Date.now();
      for (const [k, v] of this.hits) if (now > v.until && now - v.until > 3_600_000) this.hits.delete(k);
    }, 10 * 60_000).unref();
  }
  locked(key: string): number {
    const v = this.hits.get(key.toLowerCase());
    return v && Date.now() < v.until ? Math.ceil((v.until - Date.now()) / 60_000) : 0;
  }
  fail(key: string) {
    const k = key.toLowerCase();
    const v = this.hits.get(k) ?? { n: 0, until: 0 };
    v.n++;
    if (v.n >= this.max) {
      v.until = Date.now() + this.lockMs;
      v.n = 0;
    }
    this.hits.set(k, v);
  }
  clear(key: string) {
    this.hits.delete(key.toLowerCase());
  }
}

/** A rough label for the device list, from the browser's own description. Never stored raw. */
function deviceLabel(ua: string): string {
  const s = ua ?? '';
  const os = /iPhone|iPad/i.test(s) ? 'iPhone' : /Android/i.test(s) ? 'Android' : /Mac OS X/i.test(s) ? 'Mac' : /Windows/i.test(s) ? 'Windows' : /Linux/i.test(s) ? 'Linux' : 'Device';
  const browser = /EdgA?\//.test(s) ? 'Edge' : /OPR\//.test(s) ? 'Opera' : /Firefox\//.test(s) ? 'Firefox' : /Chrome\//.test(s) ? 'Chrome' : /Safari\//.test(s) ? 'Safari' : 'browser';
  return `${os} · ${browser}`;
}

export function mountAuth(app: Express, accounts: Accounts, apiLimit: IpLimiter): void {
  const body = express.json({ limit: '2kb' });
  // A whole family plays from one address, so this has to leave room for several people signing in at
  // once and the odd typo: 20 tries, then one every 5 seconds. Guessing one account's password is stopped
  // by the per-username lockout below, which no number of addresses gets around.
  const tryLimit = new IpLimiter(20, 0.2);
  const signUpLimit = new WindowLimiter(5, 3_600_000); // new accounts per hour per address
  const lock = new Lockout();
  const ip = (req: Request) => clientIp(req.headers, req.ip ?? '');
  const device = (req: Request) => deviceLabel(String(req.headers['user-agent'] ?? ''));

  /** Finds the account behind the Authorization header, if any. */
  const bearer = (req: Request): { account: Account; token: string } | null => {
    const raw = req.headers.authorization;
    const token = typeof raw === 'string' && raw.startsWith('Bearer ') ? raw.slice(7).trim() : '';
    if (!token) return null;
    const account = accounts.session(token);
    return account ? { account, token } : null;
  };

  const needAuth = (req: Request, res: Response): { account: Account; token: string } | null => {
    const who = bearer(req);
    if (!who) {
      res.status(401).json({ ok: false, error: 'Sign in again' });
      return null;
    }
    return who;
  };

  const me = (a: Account) => ({ ok: true as const, account: accounts.public(a) });

  // ---------------------------------------------------------------- owner access
  // The owner's id and code live only in the server's environment (OWNER_ID, OWNER_PASSCODE), never in the code.
  // A signed-in account that gives them both is marked as the owner and has everything open. Five tries an hour per address.
  const ownerLimit = new WindowLimiter(5, 3_600_000);
  // A hard cap for the whole server too, so spreading guesses over many addresses gets nowhere: 20 an hour in total.
  const ownerGlobal = new WindowLimiter(20, 3_600_000);
  const digest = (s: string) => createHash('sha256').update(s.normalize('NFKC')).digest();
  app.post('/api/owner/claim', body, (req, res) => {
    const who = needAuth(req, res);
    if (!who) return;
    const id = process.env.OWNER_ID;
    const code = process.env.OWNER_PASSCODE;
    if (!id || !code || code.length < 6) return res.status(404).end();
    if (!ownerGlobal.take('all') || !ownerLimit.take(ip(req))) return res.status(429).json({ ok: false, error: 'Too many tries. Wait an hour.' });
    const b = (req.body ?? {}) as Record<string, unknown>;
    const okId = timingSafeEqual(digest(String(b.id ?? '').trim().toLowerCase()), digest(id.trim().toLowerCase()));
    const okCode = timingSafeEqual(digest(String(b.passcode ?? '')), digest(code));
    if (!(okId && okCode)) return res.status(403).json({ ok: false, error: 'That id and passcode do not match' });
    who.account.owner = true;
    accounts.save();
    res.json({ ok: true, account: accounts.public(who.account) });
  });

  // ---------------------------------------------------------------- the telephone box secret
  app.post('/api/secret/booth', body, (req, res) => {
    const who = needAuth(req, res);
    if (!who) return;
    accounts.grant(who.account, 'frame_booth');
    accounts.grant(who.account, 'title_booth');
    res.json({ ok: true, account: accounts.public(who.account) });
  });

  // ---------------------------------------------------------------- friends
  app.get('/api/friends', (req, res) => {
    const who = needAuth(req, res);
    if (!who) return;
    res.json({ ok: true, ...accounts.friendList(who.account) });
  });
  app.post('/api/friends/request', body, (req, res) => {
    const who = needAuth(req, res);
    if (!who) return;
    if (!tryLimit.take(ip(req), 1)) return res.status(429).json({ ok: false, error: 'Slow down a little.' });
    const name = String(((req.body ?? {}) as Record<string, unknown>).username ?? '').trim();
    const r = accounts.requestFriend(who.account, /^[A-Za-z0-9_]{3,16}$/.test(name) ? accounts.byUsername(name) : undefined);
    res.status(r.ok ? 200 : 400).json(r.ok ? { ok: true, state: r.state, ...accounts.friendList(who.account) } : r);
  });
  app.post('/api/friends/accept', body, (req, res) => {
    const who = needAuth(req, res);
    if (!who) return;
    const r = accounts.acceptFriend(who.account, String(((req.body ?? {}) as Record<string, unknown>).id ?? ''));
    res.status(r.ok ? 200 : 400).json(r.ok ? { ok: true, ...accounts.friendList(who.account) } : r);
  });
  app.post('/api/friends/remove', body, (req, res) => {
    const who = needAuth(req, res);
    if (!who) return;
    accounts.dropFriend(who.account, String(((req.body ?? {}) as Record<string, unknown>).id ?? ''));
    res.json({ ok: true, ...accounts.friendList(who.account) });
  });

  // ---------------------------------------------------------------- sign up
  app.post('/api/auth/signup', body, async (req, res) => {
    const addr = ip(req);
    if (!tryLimit.take(addr, 2)) return res.status(429).json({ ok: false, error: 'Too many tries. Wait a minute.' });
    if (!signUpLimit.take(addr)) return res.status(429).json({ ok: false, error: 'That is a lot of new accounts from here. Try again later.' });
    const { username, password } = (req.body ?? {}) as Record<string, unknown>;
    const r = await accounts.signUp(username, password, device(req));
    if (!r.ok) return res.status(400).json(r);
    res.json({ ok: true, token: r.token, recoveryCode: r.recoveryCode, account: accounts.public(r.account) });
  });

  /** Live "that name is taken" as they type. Deliberately gives nothing away beyond availability. */
  app.get('/api/auth/available', (req, res) => {
    if (!apiLimit.take(ip(req), 1)) return res.status(429).json({ ok: false });
    const name = String(req.query.username ?? '');
    if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) return res.json({ ok: true, available: false });
    res.json({ ok: true, available: !accounts.taken(name) });
  });

  // ---------------------------------------------------------------- sign in
  app.post('/api/auth/login', body, async (req, res) => {
    const addr = ip(req);
    if (!tryLimit.take(addr, 1)) return res.status(429).json({ ok: false, error: 'Too many tries. Wait a minute.' });
    const { username, password } = (req.body ?? {}) as Record<string, unknown>;
    const name = typeof username === 'string' ? username.trim() : '';
    const mins = lock.locked(name);
    if (mins) return res.status(429).json({ ok: false, error: `Too many wrong tries. Try again in ${mins} minute${mins === 1 ? '' : 's'}.` });
    const r = await accounts.signIn(name, password, device(req));
    if (!r.ok) {
      lock.fail(name);
      return res.status(401).json(r);
    }
    lock.clear(name);
    res.json({ ok: true, token: r.token, account: accounts.public(r.account) });
  });

  /**
   * The quiet one: the game calls this on every load with the token it kept, and gets the player straight
   * back. Sessions last well over a year and the clock restarts on each visit, so a regular player never
   * has to type a password again.
   */
  app.get('/api/auth/me', (req, res) => {
    const who = bearer(req);
    if (!who) return res.status(401).json({ ok: false, error: 'Not signed in' });
    res.json({ ...me(who.account), devices: who.account.sessions.map((s) => ({ device: s.device, lastSeen: s.lastSeen, current: false })) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const who = bearer(req);
    if (who) accounts.signOut(who.token);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------- recovery
  app.post('/api/auth/recover', body, async (req, res) => {
    const addr = ip(req);
    if (!tryLimit.take(addr, 3)) return res.status(429).json({ ok: false, error: 'Too many tries. Wait a minute.' });
    const { username, code, password } = (req.body ?? {}) as Record<string, unknown>;
    const name = typeof username === 'string' ? username.trim() : '';
    const mins = lock.locked(`recover:${name}`);
    if (mins) return res.status(429).json({ ok: false, error: `Too many wrong tries. Try again in ${mins} minute${mins === 1 ? '' : 's'}.` });
    const r = await accounts.recover(name, code, password, device(req));
    if (!r.ok) {
      lock.fail(`recover:${name}`);
      return res.status(401).json(r);
    }
    res.json({ ok: true, token: r.token, recoveryCode: r.recoveryCode, account: accounts.public(r.account) });
  });

  app.post('/api/auth/password', body, async (req, res) => {
    const who = needAuth(req, res);
    if (!who) return;
    if (!tryLimit.take(ip(req), 2)) return res.status(429).json({ ok: false, error: 'Too many tries. Wait a minute.' });
    const { current, next } = (req.body ?? {}) as Record<string, unknown>;
    const r = await accounts.changePassword(who.account, current, next, who.token);
    if (!r.ok) return res.status(400).json(r);
    res.json({ ok: true, note: 'Your other devices have been signed out.' });
  });

  app.post('/api/auth/new-recovery-code', body, async (req, res) => {
    const who = needAuth(req, res);
    if (!who) return;
    if (!tryLimit.take(ip(req), 2)) return res.status(429).json({ ok: false, error: 'Too many tries. Wait a minute.' });
    const r = await accounts.newRecoveryCode(who.account, (req.body as Record<string, unknown>)?.password);
    if (!r.ok) return res.status(400).json(r);
    res.json({ ok: true, recoveryCode: r.code });
  });

  // ---------------------------------------------------------------- profile
  app.post('/api/auth/loadout', body, (req, res) => {
    const who = needAuth(req, res);
    if (!who) return;
    if (!apiLimit.take(ip(req), 1)) return res.status(429).json({ ok: false, error: 'Slow down.' });
    const want = (req.body ?? {}) as Record<string, unknown>;
    const loadout = accounts.setLoadout(who.account, {
      hat: typeof want.hat === 'string' ? want.hat : undefined,
      frame: typeof want.frame === 'string' ? want.frame : undefined,
      trail: typeof want.trail === 'string' ? want.trail : undefined,
      title: typeof want.title === 'string' ? want.title : undefined,
      card: typeof want.card === 'string' ? want.card : undefined,
    });
    res.json({ ok: true, loadout });
  });

  /** The "clear my data" button on the privacy page. Irreversible, and says so there. */
  app.post('/api/auth/delete', body, async (req, res) => {
    const who = needAuth(req, res);
    if (!who) return;
    if (!tryLimit.take(ip(req), 3)) return res.status(429).json({ ok: false, error: 'Too many tries. Wait a minute.' });
    if (!(await accounts.confirmPassword(who.account, (req.body as Record<string, unknown>)?.password))) return res.status(400).json({ ok: false, error: 'Wrong password' });
    accounts.erase(who.account);
    res.json({ ok: true });
  });
}
