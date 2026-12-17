import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';

/** Switches the owner can flip from /admin. Saved next to the other data so they survive a restart. */
export class Flags {
  private file: string;
  private data = { classicMap: false };
  constructor(dir: string) {
    mkdirSync(dir, { recursive: true });
    this.file = join(dir, 'flags.json');
    try {
      if (existsSync(this.file)) {
        const j = JSON.parse(readFileSync(this.file, 'utf8')) as { classicMap?: unknown };
        this.data.classicMap = j.classicMap === true;
      }
    } catch {
      /* start with the defaults */
    }
  }
  get classicMap() {
    return this.data.classicMap;
  }
  set(patch: { classicMap?: unknown }) {
    if (typeof patch.classicMap === 'boolean') this.data.classicMap = patch.classicMap;
    try {
      writeFileSync(this.file + '.tmp', JSON.stringify(this.data));
      renameSync(this.file + '.tmp', this.file);
    } catch {
      /* keep running with the value in memory */
    }
  }
}
