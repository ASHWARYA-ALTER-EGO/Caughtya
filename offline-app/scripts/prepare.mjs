// Builds the game from the main folder and gathers everything the desktop app needs into offline-app/app.
// The server is bundled into ONE file (no node_modules shipped), and the client build is copied beside it.
import { build } from 'esbuild';
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const app = join(here, '..');
const root = join(app, '..');
const out = join(app, 'app');

console.log('Building the game...');
execSync('npm run build', { cwd: root, stdio: 'inherit' });

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

await build({
  entryPoints: [join(root, 'server', 'src', 'index.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  outfile: join(out, 'server.mjs'),
  minify: true,
  sourcemap: false,
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  logLevel: 'info',
});

if (!existsSync(join(root, 'client', 'dist'))) throw new Error('client/dist is missing');
cpSync(join(root, 'client', 'dist'), join(out, 'client'), { recursive: true });
console.log('App files ready in offline-app/app');
