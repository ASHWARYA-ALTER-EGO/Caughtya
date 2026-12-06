// Browser smoke test: starts a throwaway server, then clicks through create room, join, start, pause and resume.
// Run with:  npm run smoke   (needs a built app: npm run build, and Chrome or Edge installed)
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 3190;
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

  // 1. Home screen and host setup
  await tv.goto(BASE, { waitUntil: 'networkidle2' });
  check('home screen shows the title', (await text(tv)).includes('scotland'));
  check('home screen has a Play button', (await text(tv)).includes('play'));
  await tv.goto(`${BASE}/host`, { waitUntil: 'networkidle2' });
  check('setup offers 45 second turns', await tv.evaluate(() => [...document.querySelectorAll('button')].some((b) => b.textContent.trim().toLowerCase() === '45 sec' && b.getAttribute('aria-checked') === 'true')));

  // 2. Create a room
  check('create room', await click(tv, 'Create room'));
  await tv.waitForFunction(() => location.pathname.startsWith('/tv/'), { timeout: 15000 });
  const code = (await tv.evaluate(() => location.pathname)).split('/').pop();
  check('room code is 4 characters', code.length === 4, code);

  // 3. A phone joins through the three-step form
  const ph = await ctx.newPage();
  await ph.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await ph.goto(`${BASE}/join/${code}`, { waitUntil: 'networkidle2' });
  await ph.type('input[placeholder="Inspector"]', 'Smoke');
  check('join step 1 to 2', await click(ph, 'Next'));
  check('join step 2 to 3', await click(ph, 'Next'));
  await sleep(700); // the steps slide in
  check('join step 3 offers sound and vibration', (await text(ph)).includes('sound'));
  check('join the chase', await click(ph, 'Join the game'));
  await sleep(1200);
  check('host approves the player', await click(tv, 'Approve'));

  // 4. Computers fill the table and the game starts
  await click(tv, 'Hard');
  check('fill the table with computer players', await click(tv, 'Fill the table'));
  await sleep(600);
  check('start the chase', await click(tv, 'Start the game'));
  await tv.waitForFunction(() => document.body.innerText.toLowerCase().includes('round 1 of'), { timeout: 15000 }).catch(() => {});
  check('TV shows the live board', (await text(tv)).includes('round'));

  // 5. Phone shows its role card and then the game
  await sleep(1500);
  const phoneText = await text(ph);
  check('phone shows the chase starting or the role card', phoneText.includes('chase begins') || phoneText.includes('mr. x') || phoneText.includes('detective'));

  // 6. Pause and resume from the host panel
  await tv.evaluate(() => document.querySelector('button[aria-label="Host"]')?.click());
  await sleep(400);
  check('pause', await click(tv, 'Pause'));
  await sleep(1200);
  check('paused message appears', (await text(tv)).includes('game paused'));
  check('resume', await click(tv, 'Resume the game'));
  await sleep(1500);
  check('game is running again', !(await text(tv)).includes('game paused'));

  check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  await browser.close();
} catch (e) {
  console.error('Smoke test crashed:', e);
  failed++;
} finally {
  server.kill();
  rmSync(dataDir, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} check(s) failed` : '\nAll smoke checks passed');
process.exit(failed ? 1 : 0);
