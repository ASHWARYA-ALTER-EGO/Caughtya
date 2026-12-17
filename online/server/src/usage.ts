/**
 * The owner's numbers: how many people are here, how many profiles exist and how many games were played.
 *
 * Only counts are kept, never names, addresses or anything about a person. The totals live in one small file in the
 * data folder so they survive a restart, with a per-day table for the last 90 days.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

interface Day {
  games: number;
  signups: number;
  rooms: number;
  peakOnline: number;
  visitors: number;
}

interface Totals {
  since: number;
  games: number;
  gamesWithHumans: number;
  rooms: number;
  visitors: number;
  peakOnline: number;
  peakAt: number;
  days: Record<string, Day>;
}

const blank = (): Day => ({ games: 0, signups: 0, rooms: 0, peakOnline: 0, visitors: 0 });
const dayKey = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);

export class Usage {
  private t: Totals;
  private file: string;
  private dirty = false;
  private timer: NodeJS.Timeout;

  constructor(dir: string) {
    mkdirSync(dir, { recursive: true });
    this.file = join(dir, 'usage.json');
    this.t = { since: Date.now(), games: 0, gamesWithHumans: 0, rooms: 0, visitors: 0, peakOnline: 0, peakAt: 0, days: {} };
    try {
      if (existsSync(this.file)) this.t = { ...this.t, ...(JSON.parse(readFileSync(this.file, 'utf8')) as Totals) };
    } catch {
      /* a damaged counter file must never stop the game: start counting again */
    }
    this.timer = setInterval(() => this.flush(), 15_000);
    this.timer.unref();
  }

  private today(): Day {
    const k = dayKey();
    const d = (this.t.days[k] ??= blank());
    // Keep about three months.
    const keys = Object.keys(this.t.days).sort();
    while (keys.length > 90) delete this.t.days[keys.shift()!];
    return d;
  }

  visitor() {
    this.t.visitors++;
    this.today().visitors++;
    this.dirty = true;
  }
  online(now: number) {
    const d = this.today();
    if (now > d.peakOnline) d.peakOnline = now;
    if (now > this.t.peakOnline) {
      this.t.peakOnline = now;
      this.t.peakAt = Date.now();
    }
    this.dirty = true;
  }
  room() {
    this.t.rooms++;
    this.today().rooms++;
    this.dirty = true;
  }
  signup() {
    this.today().signups++;
    this.dirty = true;
  }
  game(humans: number) {
    this.t.games++;
    if (humans >= 2) this.t.gamesWithHumans++;
    this.today().games++;
    this.dirty = true;
  }

  snapshot() {
    return { ...this.t, days: { ...this.t.days } };
  }

  flush() {
    if (!this.dirty) return;
    this.dirty = false;
    try {
      const tmp = `${this.file}.tmp`;
      writeFileSync(tmp, JSON.stringify(this.t));
      renameSync(tmp, this.file);
    } catch {
      /* counting is best effort */
    }
  }
  stop() {
    clearInterval(this.timer);
    this.flush();
  }
}
