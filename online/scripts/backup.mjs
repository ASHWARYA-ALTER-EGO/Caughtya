// Copies saved rooms to a dated backup folder and keeps the 14 newest.   node scripts/backup.mjs [dataDir] [backupDir]
// Run it daily (cron, Windows Task Scheduler, or a scheduled job on your host).
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const src = resolve(process.argv[2] ?? process.env.DATA_DIR ?? 'server/data/rooms');
const dst = resolve(process.argv[3] ?? 'backups');
if (!existsSync(src)) {
  console.error(`No data folder at ${src}`);
  process.exit(1);
}
mkdirSync(dst, { recursive: true });
const name = new Date().toISOString().replace(/[:.]/g, '-');
cpSync(src, join(dst, name), { recursive: true });
const all = readdirSync(dst).sort();
for (const old of all.slice(0, Math.max(0, all.length - 14))) rmSync(join(dst, old), { recursive: true, force: true });
console.log(`Backed up ${src} to ${join(dst, name)} (${Math.min(all.length, 14)} kept)`);
