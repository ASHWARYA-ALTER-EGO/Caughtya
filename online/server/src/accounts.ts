/**
 * Player accounts: a username, a password and nothing else.
 *
 * No email address is collected, so there is nothing to leak and no mail service in the way. The one way
 * back into a forgotten account is the recovery code shown once at sign-up.
 *
 * What is stored, and how:
 * - The password is never kept. Only a scrypt hash with a per-account salt.
 * - The recovery code is treated exactly like a password: hashed the same way, and only ever compared.
 * - A session token is kept only as a SHA-256 hash, so a stolen copy of the data file does not hand
 *   anybody a live session.
 * Every comparison is timing-safe, and a login attempt for a username that does not exist still does the
 * same scrypt work, so nobody can learn which usernames are taken by timing the answers.
 */
import { createHash, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { ACHIEVEMENTS, UNLOCKS, DEFAULT_LOADOUT, STARTER_UNLOCKS, achievedFrom, cleanLoadout, earnedUnlocks, levelFromXp, type DeedKey, type Deeds, type Loadout } from '@sy/shared';
import { isRude } from './security.js';

const scrypt = promisify(scryptCb) as (p: string | Buffer, s: Buffer, k: number, o: { N: number; r: number; p: number }) => Promise<Buffer>;

// Tuned so one hash takes roughly 100 ms on a small server: slow enough to make guessing expensive,
// fast enough that signing in feels instant.
const SCRYPT = { N: 16384, r: 8, p: 1 };
const KEYLEN = 64;

export const SESSION_DAYS = 400;
const SESSION_MS = SESSION_DAYS * 86_400_000;
const MAX_SESSIONS = 12; // a phone, a laptop, a tablet, and room to spare

export const USERNAME_RE = /^[a-z0-9_]{3,16}$/;
const RESERVED = new Set(['admin', 'administrator', 'mod', 'moderator', 'system', 'server', 'host', 'root', 'support', 'help', 'official', 'staff', 'mrx', 'mr_x', 'caughtya', 'bot', 'null', 'undefined', 'anonymous', 'guest', 'me', 'you']);
/** Passwords so common that allowing them would be the same as allowing no password at all. */
const COMMON = new Set(['password', 'password1', 'password123', '12345678', '123456789', '1234567890', 'qwertyui', 'qwerty123', 'iloveyou', 'letmein1', 'welcome1', 'abc12345', 'football', 'baseball', 'sunshine', 'princess', 'passw0rd', 'trustno1', 'monkey12', 'dragon12', 'caughtya', 'mrxmrxmrx']);
/** No 1, I, 0 or O: this gets read off a screen and typed back in by hand. */
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface Session {
  /** SHA-256 of the token we handed out. The token itself is never stored. */
  hash: string;
  createdAt: number;
  lastSeen: number;
  /** A rough label so the player can tell their devices apart when signing others out. */
  device: string;
}

export interface Account {
  id: string;
  /** Lowercase, the unique key. */
  username: string;
  /** What the player typed, shown as they typed it. */
  display: string;
  pass: string;
  recovery: string;
  createdAt: number;
  lastSeen: number;
  xp: number;
  deeds: Deeds;
  /** Unlocks given by hand (the coffee badge, the early-player badge). Earned ones are worked out. */
  granted: string[];
  loadout: Loadout;
  /** People they have finished a game with, so "different players met" cannot be farmed with one friend. */
  met: string[];
  /** Mutual friends (account ids). Only friends can chat with each other. */
  friends?: string[];
  /** Friend requests waiting for this person to accept. */
  requests?: string[];
  /** Requests this person has sent that are still waiting. */
  sent?: string[];
  /** Achievements already paid out, so each bonus is given once. */
  achieved?: string[];
  /** The last UTC day (YYYY-MM-DD) a game was finished, for the first-game-today bonus. */
  lastPlayDay?: string;
  sessions: Session[];
  /** The owner of the game: every map and every cosmetic is open. Only ever set by the owner code on the server. */
  owner?: boolean;
  /** Set when an account is blocked. Signing in says so and nothing else happens. */
  banned?: { at: number; reason: string };
}

export interface PublicAccount {
  id: string;
  username: string;
  display: string;
  level: number;
  xp: number;
  deeds: Deeds;
  unlocked: string[];
  loadout: Loadout;
  achieved: string[];
  owner?: boolean;
  createdAt: number;
}

export type AuthFail = { ok: false; error: string };
export type AuthOk = { ok: true; account: Account; token: string; recoveryCode?: string };

// ---------------------------------------------------------------- hashing
async function hash(secret: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(secret.normalize('NFKC'), salt, KEYLEN, SCRYPT);
  return `s2$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${key.toString('base64')}`;
}

async function verify(secret: string, stored: string): Promise<boolean> {
  const [tag, N, r, p, salt, key] = stored.split('$');
  if (tag !== 's2') return false;
  try {
    const want = Buffer.from(key, 'base64');
    const got = await scrypt(secret.normalize('NFKC'), Buffer.from(salt, 'base64'), want.length, { N: Number(N), r: Number(r), p: Number(p) });
    return got.length === want.length && timingSafeEqual(got, want);
  } catch {
    return false;
  }
}

/**
 * Burns the same time as a real check when there is no account to check against, so the time an answer
 * takes never reveals whether a username exists.
 */
let decoy: Promise<string> | null = null;
async function burnTime(secret: string): Promise<void> {
  decoy ??= hash(randomBytes(18).toString('base64'));
  await verify(secret, await decoy).catch(() => false);
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const newToken = () => randomBytes(32).toString('base64url');

export function recoveryCode(): string {
  const chars = Array.from({ length: 16 }, () => RECOVERY_ALPHABET[randomInt(RECOVERY_ALPHABET.length)]);
  return `${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}-${chars.slice(12).join('')}`;
}

const normaliseCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

// ---------------------------------------------------------------- rules
export function checkUsername(raw: unknown): { ok: true; username: string; display: string } | AuthFail {
  if (typeof raw !== 'string') return { ok: false, error: 'Pick a username' };
  const display = raw.trim();
  const username = display.toLowerCase();
  if (!USERNAME_RE.test(username)) return { ok: false, error: 'Usernames are 3 to 16 letters, numbers or underscores' };
  if (RESERVED.has(username)) return { ok: false, error: 'That username is reserved' };
  if (isRude(username)) return { ok: false, error: 'Please pick a different username' };
  return { ok: true, username, display };
}

export function checkPassword(raw: unknown, username: string): AuthFail | { ok: true } {
  if (typeof raw !== 'string') return { ok: false, error: 'Pick a password' };
  if (raw.length < 8) return { ok: false, error: 'Passwords need at least 8 characters' };
  if (raw.length > 200) return { ok: false, error: 'That password is too long' };
  const low = raw.toLowerCase();
  if (COMMON.has(low)) return { ok: false, error: 'That password is one of the most guessed ones. Pick another.' };
  if (low === username.toLowerCase()) return { ok: false, error: 'Your password cannot be your username' };
  if (/^(.)\1+$/.test(raw)) return { ok: false, error: 'That password is one repeated character' };
  return { ok: true };
}

// ---------------------------------------------------------------- store
export class Accounts {
  private byId = new Map<string, Account>();
  private byName = new Map<string, Account>();
  /** Session hash to account id, so looking a session up does not walk every account. */
  private sessionIndex = new Map<string, string>();
  private file: string;
  private dirty = false;
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly dir: string) {
    mkdirSync(dir, { recursive: true });
    this.file = join(dir, 'accounts.json');
    this.load();
    this.timer = setInterval(() => this.flush(), 5_000);
    this.timer.unref();
  }

  /** Called after a new profile is created, for the owner's counters. */
  onSignup?: () => void;

  countSeenSince(t: number): number {
    let n = 0;
    for (const a of this.byId.values()) if (a.lastSeen >= t) n++;
    return n;
  }

  get size(): number {
    return this.byId.size;
  }

  private load() {
    if (!existsSync(this.file)) return;
    try {
      const list = JSON.parse(readFileSync(this.file, 'utf8')) as Account[];
      const now = Date.now();
      for (const a of list) {
        if (!a?.id || !a.username) continue;
        a.deeds ??= {};
        a.granted ??= [];
        a.met ??= [];
        a.friends ??= [];
        a.requests ??= [];
        a.sent ??= [];
        a.achieved ??= achievedFrom(a.deeds); // older accounts: what they already earned is not paid out again
        a.xp ??= 0;
        a.loadout = cleanLoadout(a.loadout, this.unlockedOf(a));
        a.sessions = (a.sessions ?? []).filter((s) => s.hash && now - s.lastSeen < SESSION_MS);
        this.byId.set(a.id, a);
        this.byName.set(a.username, a);
        for (const s of a.sessions) this.sessionIndex.set(s.hash, a.id);
      }
    } catch {
      // A damaged file must not take the game down. Keep the bad copy for a look later and start clean.
      try {
        renameSync(this.file, `${this.file}.broken-${Date.now()}`);
      } catch {
        /* nothing else to try */
      }
    }
  }

  /** Written on a timer rather than on every change, so a busy night is not a write storm. */
  private flush() {
    if (!this.dirty) return;
    this.dirty = false;
    const tmp = `${this.file}.tmp`;
    try {
      writeFileSync(tmp, JSON.stringify([...this.byId.values()]), { mode: 0o600 });
      renameSync(tmp, this.file); // rename is atomic: the file is never half-written
    } catch (e) {
      this.dirty = true;
      console.error('accounts: could not save', (e as Error).message);
    }
  }

  save() {
    this.dirty = true;
    this.flush();
  }

  private touch() {
    this.dirty = true;
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.flush();
  }

  // ---------------------------------------------------------------- reading
  private unlockedOf(a: Account): string[] {
    if (a.owner) return UNLOCKS.map((u) => u.id);
    return [...new Set([...earnedUnlocks(a.xp, a.deeds), ...a.granted])];
  }

  public(a: Account): PublicAccount {
    return {
      id: a.id,
      username: a.username,
      display: a.display,
      level: levelFromXp(a.xp),
      xp: a.xp,
      deeds: a.deeds,
      unlocked: this.unlockedOf(a),
      loadout: a.loadout,
      achieved: a.achieved ?? [],
      ...(a.owner ? { owner: true } : {}),
      createdAt: a.createdAt,
    };
  }

  byUsername(username: string): Account | undefined {
    return this.byName.get(username.toLowerCase());
  }

  get(id: string): Account | undefined {
    return this.byId.get(id);
  }

  taken(username: string): boolean {
    return this.byName.has(username.toLowerCase());
  }

  // ---------------------------------------------------------------- sessions
  private issue(a: Account, device: string): string {
    const tok = newToken();
    const now = Date.now();
    a.sessions.push({ hash: sha(tok), createdAt: now, lastSeen: now, device: device.slice(0, 40) });
    // Keep the newest few. An old session being dropped is better than an endless list.
    while (a.sessions.length > MAX_SESSIONS) {
      const gone = a.sessions.shift();
      if (gone) this.sessionIndex.delete(gone.hash);
    }
    this.sessionIndex.set(sha(tok), a.id);
    a.lastSeen = now;
    this.touch();
    return tok;
  }

  /**
   * Looks a session up and keeps it alive. Sessions last 400 days and the clock restarts every time the
   * player opens the game, so somebody who plays now and then is never signed out.
   */
  session(token: unknown): Account | null {
    if (typeof token !== 'string' || token.length < 20 || token.length > 200) return null;
    const h = sha(token);
    const id = this.sessionIndex.get(h);
    if (!id) return null;
    const a = this.byId.get(id);
    const s = a?.sessions.find((x) => x.hash === h);
    if (!a || !s) return null;
    const now = Date.now();
    if (now - s.lastSeen > SESSION_MS) {
      this.signOut(token);
      return null;
    }
    if (a.banned) return null;
    // Only write when it actually moves the clock, so a page full of requests is not a page full of saves.
    if (now - s.lastSeen > 3_600_000) {
      s.lastSeen = now;
      a.lastSeen = now;
      this.touch();
    }
    return a;
  }

  signOut(token: string): void {
    const h = sha(token);
    const id = this.sessionIndex.get(h);
    this.sessionIndex.delete(h);
    const a = id ? this.byId.get(id) : undefined;
    if (a) {
      a.sessions = a.sessions.filter((s) => s.hash !== h);
      this.touch();
    }
  }

  /** Used after a password change: every other device has to sign in again. */
  signOutEverywhere(a: Account, keep?: string): void {
    const keepHash = keep ? sha(keep) : '';
    for (const s of a.sessions) if (s.hash !== keepHash) this.sessionIndex.delete(s.hash);
    a.sessions = a.sessions.filter((s) => s.hash === keepHash);
    this.touch();
  }

  // ---------------------------------------------------------------- creating and signing in
  async signUp(rawName: unknown, password: unknown, device: string): Promise<AuthOk | AuthFail> {
    const name = checkUsername(rawName);
    if (!name.ok) return name;
    const pw = checkPassword(password, name.username);
    if (!pw.ok) return pw;
    if (this.byName.has(name.username)) return { ok: false, error: 'That username is taken' };

    const code = recoveryCode();
    const account: Account = {
      id: randomBytes(9).toString('base64url'),
      username: name.username,
      display: name.display,
      pass: await hash(password as string),
      recovery: await hash(normaliseCode(code)),
      createdAt: Date.now(),
      lastSeen: Date.now(),
      xp: 0,
      deeds: {},
      granted: [],
      loadout: { ...DEFAULT_LOADOUT },
      met: [],
      achieved: [],
      sessions: [],
    };
    // Two sign-ups racing for the same name: the first one to get here wins.
    if (this.byName.has(name.username)) return { ok: false, error: 'That username is taken' };
    this.byId.set(account.id, account);
    this.byName.set(account.username, account);
    const token = this.issue(account, device);
    this.save();
    this.onSignup?.();
    return { ok: true, account, token, recoveryCode: code };
  }

  async signIn(rawName: unknown, password: unknown, device: string): Promise<AuthOk | AuthFail> {
    const username = typeof rawName === 'string' ? rawName.trim().toLowerCase() : '';
    const pass = typeof password === 'string' ? password : '';
    const a = this.byName.get(username);
    if (!a) {
      await burnTime(pass);
      return { ok: false, error: 'Wrong username or password' };
    }
    if (!(await verify(pass, a.pass))) return { ok: false, error: 'Wrong username or password' };
    if (a.banned) return { ok: false, error: `This account is blocked: ${a.banned.reason}` };
    const token = this.issue(a, device);
    this.save();
    return { ok: true, account: a, token };
  }

  /** The recovery code is spent as it is used: a new one is handed out with the new password. */
  async recover(rawName: unknown, code: unknown, newPassword: unknown, device: string): Promise<AuthOk | AuthFail> {
    const username = typeof rawName === 'string' ? rawName.trim().toLowerCase() : '';
    const given = typeof code === 'string' ? normaliseCode(code) : '';
    const a = this.byName.get(username);
    if (!a) {
      await burnTime(given);
      return { ok: false, error: 'Wrong username or recovery code' };
    }
    const pw = checkPassword(newPassword, username);
    if (!pw.ok) return pw;
    if (!(await verify(given, a.recovery))) return { ok: false, error: 'Wrong username or recovery code' };
    if (a.banned) return { ok: false, error: `This account is blocked: ${a.banned.reason}` };
    const fresh = recoveryCode();
    a.pass = await hash(newPassword as string);
    a.recovery = await hash(normaliseCode(fresh));
    this.signOutEverywhere(a);
    const token = this.issue(a, device);
    this.save();
    return { ok: true, account: a, token, recoveryCode: fresh };
  }

  /** Checks a password without changing anything, for the steps that need it confirmed first. */
  async confirmPassword(a: Account, password: unknown): Promise<boolean> {
    return verify(typeof password === 'string' ? password : '', a.pass);
  }

  async changePassword(a: Account, current: unknown, next: unknown, keepToken: string): Promise<AuthFail | { ok: true }> {
    if (!(await verify(typeof current === 'string' ? current : '', a.pass))) return { ok: false, error: 'That is not your current password' };
    const pw = checkPassword(next, a.username);
    if (!pw.ok) return pw;
    a.pass = await hash(next as string);
    this.signOutEverywhere(a, keepToken); // a changed password signs the other devices out
    this.save();
    return { ok: true };
  }

  /** Shown once, then gone: a fresh code replaces the old one. */
  async newRecoveryCode(a: Account, password: unknown): Promise<AuthFail | { ok: true; code: string }> {
    if (!(await verify(typeof password === 'string' ? password : '', a.pass))) return { ok: false, error: 'Wrong password' };
    const code = recoveryCode();
    a.recovery = await hash(normaliseCode(code));
    this.save();
    return { ok: true, code };
  }

  // ---------------------------------------------------------------- progress
  setLoadout(a: Account, want: Partial<Loadout>): Loadout {
    a.loadout = cleanLoadout({ ...a.loadout, ...want }, this.unlockedOf(a)); // changing one thing keeps the rest of the outfit
    this.touch();
    return a.loadout;
  }

  grant(a: Account, unlockId: string): void {
    if (!a.granted.includes(unlockId)) {
      a.granted.push(unlockId);
      this.save();
    }
  }

  /** Called when a game finishes. Returns what changed, so the client can celebrate it. */
  award(a: Account, xp: number, deeds: Deeds, metIds: string[] = [], payBonus = true): { xp: number; level: number; levelUp: boolean; newUnlocks: string[]; newAchievements: string[]; bonusXp: number } {
    const before = { level: levelFromXp(a.xp), unlocked: new Set(this.unlockedOf(a)) };
    a.xp += Math.max(0, Math.min(500, Math.round(xp))); // a single game can never be worth more than 500
    for (const [k, v] of Object.entries(deeds)) {
      const key = k as DeedKey;
      a.deeds[key] = (a.deeds[key] ?? 0) + Math.max(0, Math.min(50, Math.round(v ?? 0)));
    }
    for (const id of metIds) {
      if (id && id !== a.id && !a.met.includes(id)) a.met.push(id);
    }
    if (a.met.length > 500) a.met = a.met.slice(-500);
    a.deeds.friendsPlayed = a.met.length;
    // Achievements pay a one-off bonus the first time their goal is met.
    a.achieved ??= [];
    // A game that ended almost at once pays no bonus, so restarting quickly cannot farm them.
    const newAchievements = payBonus ? ACHIEVEMENTS.filter((x) => (a.deeds[x.deed] ?? 0) >= x.need && !a.achieved!.includes(x.id)) : [];
    let bonusXp = 0;
    for (const x of newAchievements) {
      a.achieved.push(x.id);
      bonusXp += x.xp;
    }
    a.xp += bonusXp;
    a.lastSeen = Date.now();
    const after = this.unlockedOf(a);
    // A locked item they are now wearing nothing of: keep the loadout honest.
    a.loadout = cleanLoadout(a.loadout, after);
    this.save();
    return {
      xp: a.xp,
      level: levelFromXp(a.xp),
      levelUp: levelFromXp(a.xp) > before.level,
      newUnlocks: after.filter((u) => !before.unlocked.has(u)),
      newAchievements: newAchievements.map((x) => x.id),
      bonusXp,
    };
  }

  /** Used by the "clear my data" button: everything about this account goes. */
  // ---------------------------------------------------------------- friends
  areFriends(a: Account | undefined, b: Account | undefined): boolean {
    return !!a && !!b && a.id !== b.id && (a.friends ?? []).includes(b.id) && (b.friends ?? []).includes(a.id);
  }

  friendList(a: Account) {
    const card = (id: string) => {
      const o = this.byId.get(id);
      return o ? { id: o.id, display: o.display, username: o.username, level: this.public(o).level } : null;
    };
    const pick = (ids?: string[]) => (ids ?? []).map(card).filter((x): x is NonNullable<ReturnType<typeof card>> => !!x);
    return { friends: pick(a.friends), requests: pick(a.requests), sent: pick(a.sent) };
  }

  /** Asks someone to be friends. If they had already asked you, you become friends straight away. */
  requestFriend(a: Account, other: Account | undefined): { ok: true; state: 'sent' | 'friends' | 'already' } | AuthFail {
    if (!other || other.banned) return { ok: false, error: 'No player found with that name' };
    if (other.id === a.id) return { ok: false, error: 'That is you' };
    a.friends ??= []; a.requests ??= []; a.sent ??= [];
    other.friends ??= []; other.requests ??= []; other.sent ??= [];
    if (a.friends.includes(other.id)) return { ok: true, state: 'already' };
    if (a.requests.includes(other.id)) return this.acceptFriend(a, other.id);
    if (a.sent.includes(other.id)) return { ok: true, state: 'sent' };
    if (a.sent.length >= 30) return { ok: false, error: 'Too many requests waiting. Let some be answered first.' };
    if (other.requests.length >= 50 || a.friends.length >= 100) return { ok: false, error: 'That list is full' };
    a.sent.push(other.id);
    other.requests.push(a.id);
    this.touch();
    return { ok: true, state: 'sent' };
  }

  acceptFriend(a: Account, id: string): { ok: true; state: 'friends' } | AuthFail {
    const other = this.byId.get(id);
    a.requests ??= []; a.friends ??= []; a.sent ??= [];
    if (!other || !a.requests.includes(id)) return { ok: false, error: 'That request is gone' };
    other.friends ??= []; other.sent ??= []; other.requests ??= [];
    a.requests = a.requests.filter((x) => x !== id);
    other.sent = other.sent.filter((x) => x !== a.id);
    if (!a.friends.includes(id)) a.friends.push(id);
    if (!other.friends.includes(a.id)) other.friends.push(a.id);
    this.touch();
    return { ok: true, state: 'friends' };
  }

  /** Declines a request, cancels one you sent, or removes a friend. */
  dropFriend(a: Account, id: string): void {
    const other = this.byId.get(id);
    a.friends = (a.friends ?? []).filter((f) => f !== id);
    a.requests = (a.requests ?? []).filter((f) => f !== id);
    a.sent = (a.sent ?? []).filter((f) => f !== id);
    if (other) {
      other.friends = (other.friends ?? []).filter((f) => f !== a.id);
      other.requests = (other.requests ?? []).filter((f) => f !== a.id);
      other.sent = (other.sent ?? []).filter((f) => f !== a.id);
    }
    this.touch();
  }

  erase(a: Account): void {
    for (const s of a.sessions) this.sessionIndex.delete(s.hash);
    this.byId.delete(a.id);
    this.byName.delete(a.username);
    this.save();
  }
}

export { STARTER_UNLOCKS };
