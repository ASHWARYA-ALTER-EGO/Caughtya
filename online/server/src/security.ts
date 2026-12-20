import { createHash } from 'node:crypto';

/** Per-address limits: the same person opening many connections must not get many allowances. */
export class IpLimiter {
  private buckets = new Map<string, { tokens: number; last: number }>();
  constructor(private readonly burst: number, private readonly perSecond: number) {
    setInterval(() => this.sweep(), 60_000).unref();
  }
  take(key: string, cost = 1, now = Date.now()): boolean {
    const b = this.buckets.get(key) ?? { tokens: this.burst, last: now };
    b.tokens = Math.min(this.burst, b.tokens + ((now - b.last) / 1000) * this.perSecond);
    b.last = now;
    this.buckets.set(key, b);
    if (b.tokens < cost) return false;
    b.tokens -= cost;
    return true;
  }
  private sweep(now = Date.now()) {
    for (const [k, b] of this.buckets) if (now - b.last > 10 * 60_000) this.buckets.delete(k);
  }
}

/** Counts events in a sliding window (for example: 8 room creations per hour per address). */
export class WindowLimiter {
  private hits = new Map<string, number[]>();
  constructor(private readonly max: number, private readonly windowMs: number) {
    setInterval(() => this.sweep(), 5 * 60_000).unref();
  }
  take(key: string, now = Date.now()): boolean {
    const list = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (list.length >= this.max) {
      this.hits.set(key, list);
      return false;
    }
    list.push(now);
    this.hits.set(key, list);
    return true;
  }
  private sweep(now = Date.now()) {
    for (const [k, l] of this.hits) if (!l.some((t) => now - t < this.windowMs)) this.hits.delete(k);
  }
}

const Kept = (x: string) => x.length > 0;

/** The address of the person on the other end, honouring the host's proxy header. */
export function clientIp(headers: Record<string, string | string[] | undefined>, fallback: string): string {
  // Anyone can send these headers themselves, so only believe the entry our own proxy added:
  // the LAST address in X-Forwarded-For. Cloudflare's header is trusted only when TRUST_CLOUDFLARE=1.
  const cf = process.env.TRUST_CLOUDFLARE === '1' ? String(headers['cf-connecting-ip'] ?? '').trim() : '';
  if (cf) return cf;
  const parts = String(headers['x-forwarded-for'] ?? '').split(',').map((x) => x.trim()).filter(Kept);
  return parts[parts.length - 1] || fallback || 'unknown';
}

/** Verifies a Cloudflare Turnstile token. With no TURNSTILE_SECRET set, the check is skipped (local play). */
export async function verifyCaptcha(token: unknown, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET;
  if (!secret) return true;
  if (typeof token !== 'string' || token.length < 10 || token.length > 4096) return false;
  try {
    const body = new URLSearchParams({ secret, response: token, remoteip: ip });
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body, signal: AbortSignal.timeout(5000) });
    const j = (await r.json()) as { success?: boolean };
    return j.success === true;
  } catch {
    return false; // fail closed: an unreachable verifier is not a pass
  }
}

/** Content-Security-Policy for the game page. Scripts only from this site (and the CAPTCHA widget). */
export const CSP = [
  "default-src 'self'",
  "script-src 'self' https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "connect-src 'self' ws: wss: https://challenges.cloudflare.com",
  'frame-src https://challenges.cloudflare.com https://www.youtube-nocookie.com https://www.youtube.com',
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

// ---------- text moderation ----------
// Words that are blocked wherever they appear inside a word once disguises are undone (they have no innocent look-alikes).
const SEVERE = [
  'fuck', 'shit', 'bitch', 'cunt', 'nigg', 'fagg', 'whore', 'slut', 'pussy', 'porn', 'retard', 'twat', 'bastard', 'asshole', 'arsehole', 'dickhead',
  'bollock', 'prick', 'jizz', 'cumshot', 'blowjob', 'handjob', 'rapist', 'nazi', 'hitler', 'kike', 'chink', 'tranny', 'killyourself', 'suicide',
  'molest', 'paedo', 'incest', 'gangbang', 'dildo', 'cocksuck', 'motherfuck',
  'chutiya', 'madarchod', 'behenchod', 'bhosd', 'gandu', 'harami', 'mierda', 'pendejo', 'scheisse',
];
// Short words that only count as whole words, so "class", "cockpit" and "Dickens" stay fine.
const WHOLE = ['kys', 'wank', 'pedo', 'ass', 'dick', 'cock', 'cum', 'tit', 'tits', 'rape', 'raped', 'fag', 'dyke', 'piss', 'sex', 'sexy', 'nude', 'nudes', 'boob', 'boobs', 'horny', 'anus', 'penis', 'vagina', 'stfu', 'spic', 'gook', 'paki', 'coon', 'nonce', 'anal', 'lund', 'randi', 'puta', 'merde'];
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i', '|': 'i', '+': 't' };
// Cyrillic and Greek letters that look like Latin ones.
const HOMOGLYPH: Record<string, string> = { 'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'у': 'y', 'х': 'x', 'і': 'i', 'ѕ': 's', 'ј': 'j', 'ο': 'o', 'α': 'a', 'ν': 'v', 'ρ': 'p', 'ι': 'i', 'κ': 'k', 'τ': 't', 'υ': 'u' };

/** Undoes the usual disguises: accents, look-alike letters, zero-width characters and number-for-letter swaps. */
function normalise(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ​-‏⁠﻿­]/g, '')
    .toLowerCase()
    .replace(/[Ͱ-ϿЀ-ӿ]/g, (c) => HOMOGLYPH[c] ?? c)
    .replace(/[013457@$!|+]/g, (c) => LEET[c] ?? c);
}
const squash = (t: string) => t.replace(/(.)\1{2,}/g, '$1$1'); // fuuuuck -> fuuck
const dedupe = (t: string) => t.replace(/(.)\1+/g, '$1'); // fuuck -> fuck

/** The same text with only letters, in the forms a word list should be checked against. */
export function flatten(text: string): string {
  return normalise(text).replace(/[^a-z]/g, '');
}
function hasSevere(text: string): boolean {
  const n = flatten(text);
  return [n, dedupe(n)].some((f) => SEVERE.some((w) => f.includes(w)));
}
function wholeWordHit(text: string): boolean {
  const words = squash(normalise(text)).split(/[^a-z]+/).filter(Boolean);
  return words.some((w) => WHOLE.includes(w) || WHOLE.includes(dedupe(w)));
}
/** "f u c k", "f.u.c.k", "f-u-c-k": runs of single letters are joined and looked at again. */
function spacedHit(text: string): boolean {
  const runs = normalise(text).match(/(?:\b[a-z][^a-z0-9]{1,2}){3,}[a-z]\b/g) ?? [];
  return runs.some((r) => {
    const joined = r.replace(/[^a-z]/g, '');
    return hasSevere(joined) || WHOLE.includes(joined);
  });
}
export function isRude(text: string): boolean {
  return hasSevere(text) || wholeWordHit(text) || spacedHit(text);
}
/** Anything that gives away who someone is or leads off the site: links, e-mail, phone numbers, handles, invite codes. */
export function hasContactInfo(text: string): boolean {
  const t = text.normalize('NFKC');
  if (/https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|gg|ly|me|co|app|xyz|link|ru|tk|ml|cc|to)\b/i.test(t)) return true;
  if (/[a-z0-9._%+-]+\s*(@|\(at\)|\[at\])\s*[a-z0-9.-]+/i.test(t)) return true;
  if (/discord(app)?\.gg|t\.me\/|wa\.me\/|snap(chat)?\s*[:=]|insta(gram)?\s*[:=]/i.test(t)) return true;
  if (/(\d[\s().-]*){8,}/.test(t)) return true;
  return false;
}
/**
 * Chat: rude words are starred out, and a message with contact details, links or heavy abuse is refused outright.
 * Long runs of the same character are trimmed so one person cannot flood the screen.
 */
export function cleanChat(raw: string): { ok: true; text: string } | { ok: false; reason: string } {
  let text = raw.replace(/[\u0000-\u001f\u007f​-‏‪-‮⁠﻿]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!text) return { ok: false, reason: 'Say something first' };
  if (hasContactInfo(text)) return { ok: false, reason: 'Links, e-mail addresses and phone numbers are not allowed in chat' };
  text = text.replace(/(.)\1{4,}/g, '$1$1$1');
  if (spacedHit(text)) return { ok: false, reason: 'Please keep it friendly' };
  let hits = 0;
  const out = text.split(' ').map((w) => {
    if (isRude(w)) {
      hits++;
      return '*'.repeat(Math.max(3, Math.min(w.length, 6)));
    }
    return w;
  });
  if (hits > 2) return { ok: false, reason: 'Please keep it friendly' };
  // A rude word split over two words ("fu ck") survives the word-by-word pass: check the whole line squashed together.
  const rest = out.filter((w) => !/^\*+$/.test(w));
  if (rest.length > 1 && hasSevere(rest.join(''))) return { ok: false, reason: 'Please keep it friendly' };
  return { ok: true, text: out.join(' ') };
}

export function hashIp(ip: string): string {
  return createHash('sha256').update(ip).digest('hex').slice(0, 10);
}

// ---------- alerts ----------
let lastAlert = 0;
/** Posts a message to ALERT_WEBHOOK_URL (works with Discord and Slack incoming webhooks). At most one per 5 minutes. */
export async function alert(text: string): Promise<void> {
  const url = process.env.ALERT_WEBHOOK_URL;
  console.error(`ALERT: ${text}`);
  if (!url || Date.now() - lastAlert < 5 * 60_000) return;
  lastAlert = Date.now();
  try {
    await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, content: text }), signal: AbortSignal.timeout(5000) });
  } catch {
    /* alerting must never take the game down */
  }
}
