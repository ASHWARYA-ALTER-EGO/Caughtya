// Takes screenshots of the main screens for design review: node scripts/shots.mjs <outdir>
// Needs a built app and Chrome or Edge.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 3191;
const OUT = process.argv[2] ?? '.';
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let puppeteer;
try {
  puppeteer = (await import('puppeteer-core')).default;
} catch {
  console.error('puppeteer-core is not installed. Run: npm install');
  process.exit(2);
}
const browserPath = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((p) => existsSync(p));
if (!browserPath) {
  console.error('No Chrome or Edge found for the smoke test.');
  process.exit(2);
}

const dataDir = mkdtempSync(join(tmpdir(), 'sy-smoke-'));
const server = spawn(process.execPath, ['dist/index.js'], { cwd: join(root, 'server'), env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir }, stdio: 'ignore' });
let failed = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!ok) failed++;
};

try {
  for (let i = 0; i < 40; i++) {
    try {
      if ((await fetch(`${BASE}/api/info`)).ok) break;
    } catch {
      /* not up yet */
    }
    await sleep(250);
  }
  const browser = await puppeteer.launch({ executablePath: browserPath, headless: true, args: ['--no-sandbox'] });
  const ctx = await browser.createBrowserContext();
  const tv = await ctx.newPage();
  const errors = [];
  tv.on('pageerror', (e) => errors.push(e.message));
  await tv.setViewport({ width: 1440, height: 900 });
  await tv.evaluateOnNewDocument(() => localStorage.setItem('sy.cine', '0'));
  const text = (pg) => pg.evaluate(() => document.body.innerText.toLowerCase());
  const click = async (pg, label, ms = 8000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const ok = await pg.evaluate((l) => {
        const el = [...document.querySelectorAll('button, a')].find((b) => b.textContent.toLowerCase().includes(l.toLowerCase()) && !b.disabled);
        if (el) {
          el.click();
          return true;
        }
        return false;
      }, label);
      if (ok) return true;
      await sleep(200);
    }
    return false;
  };


  await tv.goto(`${BASE}/`, { waitUntil: 'networkidle2' });
  await sleep(500);
  await tv.screenshot({ path: join(OUT, 'landing.png') });
  await tv.goto(`${BASE}/menu`, { waitUntil: 'networkidle2' });
  await sleep(400);
  await click(tv, 'Join a game');
  await sleep(300);
  await tv.screenshot({ path: join(OUT, 'menu.png') });
  await tv.goto(`${BASE}/host`, { waitUntil: 'networkidle2' });
  await sleep(600);
  await tv.screenshot({ path: join(OUT, 'host.png') });
  await tv.screenshot({ path: join(OUT, 'host-full.png'), fullPage: true });
  await click(tv, 'More rules');
  await sleep(300);
  await tv.screenshot({ path: join(OUT, 'host-more.png'), fullPage: true });
  await click(tv, 'Create room');
  await tv.waitForFunction(() => location.pathname.startsWith('/tv/'), { timeout: 15000 });
  const code = (await tv.evaluate(() => location.pathname)).split('/').pop();
  await sleep(1200);
  await tv.screenshot({ path: join(OUT, 'lobby.png') });
  const ph = await ctx.newPage();
  await ph.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await ph.goto(`${BASE}/join/${code}`, { waitUntil: 'networkidle2' });
  await ph.screenshot({ path: join(OUT, 'join-1.png') });
  await ph.type('input[placeholder="Inspector"]', 'Shots');
  await click(ph, 'Next');
  await sleep(300);
  await ph.screenshot({ path: join(OUT, 'join-2.png') });
  await click(ph, 'Next');
  await click(ph, 'Join the game');
  await sleep(1200);
  await click(tv, 'Approve');
  await click(tv, 'Easy');
  await click(tv, 'Fill the table');
  await tv.bringToFront();
  await sleep(1800);
  await tv.screenshot({ path: join(OUT, 'lobby-full.png') });
  await click(tv, 'Start the game');
  await sleep(5000);
  await click(tv, 'Begin the chase');
  for (let i = 1; i <= 3; i++) {
    await sleep(i === 1 ? 9000 : 12000);
    await tv.screenshot({ path: join(OUT, `tv-${i}.png`) });
    await ph.screenshot({ path: join(OUT, `phone-${i}.png`) });
  }
  await tv.setViewport({ width: 1920, height: 1080 });
  await sleep(800);
  await tv.screenshot({ path: join(OUT, 'tv-1080.png') });
  await browser.close();
} catch (e) {
  console.error('Shots crashed:', e);
} finally {
  server.kill();
  rmSync(dataDir, { recursive: true, force: true });
}
process.exit(0);
