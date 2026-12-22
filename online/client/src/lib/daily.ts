/** The daily case: one seeded game per day for everyone, two ways to play it. Results live on this device. */
export type DailyMode = 'hunt' | 'escape';
export interface DailyResult {
  stars: number;
  /** Hunt: the round you caught him (or 0). Escape: rounds you lasted. */
  rounds: number;
  won: boolean;
  /** Escape only: how many stations the detectives still suspected at the end. */
  suspects?: number;
}
type Store = Record<string, Partial<Record<DailyMode, DailyResult>>>;

const KEY = 'sy.daily';
const DAY_MS = 86_400_000;
const EPOCH = Date.UTC(2026, 0, 1);

/** Day 1 is 1 January 2026, counted in UTC so every player sees the same case. */
export const dayNumber = (now = Date.now()): number => Math.floor((now - EPOCH) / DAY_MS) + 1;

/** A small seeded random: the same day and map always deal the same starts and bot choices. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedFor(day: number, mode: DailyMode, mapId: string): number {
  let h = day * 2654435761 + (mode === 'hunt' ? 17 : 91);
  for (const c of mapId) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

function read(): Store {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' ? (v as Store) : {};
  } catch {
    return {};
  }
}

export const resultFor = (day: number, mode: DailyMode): DailyResult | undefined => read()[String(day)]?.[mode];

/** Only the first finished game of the day counts; later ones are practice. */
export function saveResult(day: number, mode: DailyMode, r: DailyResult): boolean {
  const s = read();
  const d = (s[String(day)] ??= {});
  if (d[mode]) return false;
  d[mode] = r;
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage blocked */
  }
  return true;
}

/** Days in a row with at least one finished case, counting back from today (or yesterday if today is open). */
export function streak(today = dayNumber()): number {
  const s = read();
  let d = s[String(today)] ? today : today - 1;
  let n = 0;
  while (s[String(d)]) {
    n++;
    d--;
  }
  return n;
}

export const totalStars = (): number => Object.values(read()).reduce((n, d) => n + (d.hunt?.stars ?? 0) + (d.escape?.stars ?? 0), 0);

export function huntStars(round: number, won: boolean): number {
  return !won ? 0 : round <= 8 ? 3 : round <= 12 ? 2 : 1;
}
export function escapeStars(survived: boolean, suspects: number): number {
  return !survived ? 0 : suspects >= 30 ? 3 : 2;
}

export const starText = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);

export function shareText(day: number, mode: DailyMode, r: DailyResult): string {
  const what = mode === 'hunt' ? (r.won ? `caught him on round ${r.rounds}` : 'he got away') : r.won ? `escaped with ${r.suspects ?? 0} suspects left` : `caught on round ${r.rounds}`;
  return `Caughtya Daily #${day} · ${mode === 'hunt' ? 'Hunt' : 'Escape'} ${starText(r.stars)} · ${what}\n${window.location.origin}/daily`;
}
