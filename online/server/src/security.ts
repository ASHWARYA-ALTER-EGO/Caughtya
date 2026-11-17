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

/** The address of the person on the other end, honouring the host's proxy header. */
export function clientIp(headers: Record<string, string | string[] | undefined>, fallback: string): string {
  const fwd = String(headers['cf-connecting-ip'] ?? headers['x-forwarded-for'] ?? '').split(',')[0].trim();
  return fwd || fallback || 'unknown';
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
  'frame-src https://challenges.cloudflare.com',
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

// ---------- text moderation ----------
const BLOCKED = ['fuck', 'shit', 'bitch', 'cunt', 'nigg', 'fagg', 'rape', 'nazi', 'hitler', 'whore', 'slut', 'dick', 'cock', 'pussy', 'porn', 'retard', 'kys', 'killyourself'];
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i' };

export function flatten(text: string): string {
  return text
    .toLowerCase()
    .replace(/[01345@$!7]/g, (c) => LEET[c] ?? c)
    .replace(/[^a-z]/g, '');
}
export function isRude(text: string): boolean {
  const f = flatten(text);
  return BLOCKED.some((w) => f.includes(w));
}
/** Chat: stars out whole words that contain a blocked term; spaced-out or symbol tricks reject the message. */
export function cleanChat(raw: string): { ok: true; text: string } | { ok: false } {
  const text = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!text) return { ok: false };
  if (/https?:\/\/|www\./i.test(text)) return { ok: false }; // no links: keeps spam and phishing out
  const words = text.split(' ').map((w) => (isRude(w) ? '*'.repeat(Math.min(w.length, 6)) : w));
  const out = words.join(' ');
  if (isRude(out.replace(/\*+/g, ''))) return { ok: false };
  return { ok: true, text: out };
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
