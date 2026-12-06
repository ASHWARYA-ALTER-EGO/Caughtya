// Renames the game everywhere it appears: node scripts/rename.mjs "New Name"
// Rewrites the name in the game, the desktop app, the launchers and the docs. Run it once, then `npm run build`.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const next = process.argv.slice(2).join(' ').trim();
if (!next) {
  console.error('Usage: node scripts/rename.mjs "New Name"');
  process.exit(1);
}
const prev = (readFileSync(join(root, 'client/src/lib/brand.ts'), 'utf8').match(/GAME_NAME = '([^']+)'/) ?? [])[1];
if (!prev) {
  console.error('Could not find the current name in client/src/lib/brand.ts');
  process.exit(1);
}
const files = [
  'client/src/lib/brand.ts',
  'client/index.html',
  'client/src/lib/shareCard.ts',
  'client/src/lib/about.ts',
  'client/src/pages/About.tsx',
  'client/src/components/RoleReveal.tsx',
  'client/src/components/ui.tsx',
  'server/src/index.ts',
  'server/src/rooms.ts',
  'offline-app/main.cjs',
  'offline-app/package.json',
  'offline-app/README.md',
  'offline-app/LICENSE.txt',
  'start.bat',
  'start-laptop.bat',
  'README.md',
  'package.json',
];
const forms = [
  [prev, next],
  [prev.toUpperCase(), next.toUpperCase()],
];
let changed = 0;
for (const f of files) {
  const p = join(root, f);
  if (!existsSync(p)) continue;
  let s = readFileSync(p, 'utf8');
  const before = s;
  for (const [a, b] of forms) s = s.split(a).join(b);
  if (s !== before) {
    writeFileSync(p, s);
    changed++;
    console.log('updated', f);
  }
}
console.log(`\nRenamed "${prev}" to "${next}" in ${changed} files. Now run: npm run build`);
console.log('Still by hand: the app icon, the logo images in client/public/pop, and the Windows installer name if you want a different file name.');
