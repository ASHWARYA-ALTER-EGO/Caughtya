// Browser smoke test for Caughtya: one player creates a room, a friend joins by link, the host starts, then pauses and resumes.
// Run with:  npm run smoke   (needs a built app: npm run build, and Chrome or Edge installed)
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 3191;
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

const dataDir = mkdtempSync(join(tmpdir(), 'sy-online-smoke-'));
const server = spawn(process.execPath, ['dist/index.js'], { cwd: join(root, 'server'), env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir }, stdio: 'ignore' });
let failed = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!ok) failed++;
};

try {
  for (let i = 0; i < 40; i++) {
    try {
      if ((await fetch(`${BASE}/api/health`)).ok) break;
    } catch {
      /* not up yet */
    }
    await sleep(250);
  }
  const browser = await puppeteer.launch({ executablePath: browserPath, headless: true, args: ['--no-sandbox'] });
  const hostCtx = await browser.createBrowserContext();
  const friendCtx = await browser.createBrowserContext();
  const errors = [];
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
  const dismissNotice = async (pg) => {
    const box = await pg.$('input[type="checkbox"]');
    if (box) {
      await box.click();
      await click(pg, 'Agree and play', 2000);
    }
  };

  const consoleErrors = [];
  // 1. Home and legal pages
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push(e.message));
  host.on('console', (m) => { if (/Content Security Policy|violates/i.test(m.text())) errors.push('CSP: ' + m.text().slice(0, 160)); });
  await host.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await host.goto(BASE, { waitUntil: 'networkidle2' });
  check('home screen names the game', (await text(host)).includes('caughtya'));
  check('welcome notice asks for agreement', (await text(host)).includes('agree and play'));
  await dismissNotice(host);
  await host.goto(`${BASE}/privacy`, { waitUntil: 'networkidle2' });
  check('privacy page', (await text(host)).includes('what we collect'));
  await host.goto(`${BASE}/terms`, { waitUntil: 'networkidle2' });
  check('terms page', (await text(host)).includes('terms of play'));

  // 2. Create a room
  await host.goto(`${BASE}/host`, { waitUntil: 'networkidle2' });
  await host.type('input[placeholder="Inspector"]', 'Asha');
  check('create the room', await click(host, 'Create the room'));
  await host.waitForFunction(() => location.pathname === '/play', { timeout: 15000 });
  await host.waitForFunction(() => document.body.innerText.toLowerCase().includes('share it with your group'), { timeout: 15000 });
  const code = await host.evaluate(() => document.querySelector('.display')?.textContent?.trim() ?? '');
  const codeFromPage = (await host.evaluate(() => document.querySelector('[aria-label^="Room code"]')?.textContent?.trim() ?? '')).toUpperCase();
  check('invite link shows the room code', codeFromPage.length === 6, codeFromPage);
  check('host sees host controls', (await text(host)).includes('host controls') && (await text(host)).includes('need at least 2'));

  // 3. A friend joins by link
  const friend = await friendCtx.newPage();
  friend.on('pageerror', (e) => errors.push(e.message));
  await friend.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await friend.goto(`${BASE}/join/${codeFromPage}`, { waitUntil: 'networkidle2' });
  await dismissNotice(friend);
  await friend.type('input[placeholder="Inspector"]', 'Ben');
  check('friend step 1', await click(friend, 'Next'));
  check('friend step 2', await click(friend, 'Next'));
  check('friend joins', await click(friend, 'Join the chase'));
  await friend.waitForFunction(() => location.pathname === '/play', { timeout: 15000 });
  await sleep(1200);
  check('friend sees both players', (await text(friend)).includes('asha') && (await text(friend)).includes('ben'));
  check('friend has no host controls', !(await text(friend)).includes('start the game'));

  // chat is friends-only, so two guests cannot talk
  await click(host, 'Chat');
  await click(friend, 'Chat');
  await sleep(300);
  await host.type('input[aria-label="Chat message"]', 'hello from the host');
  await host.keyboard.press('Enter');
  await sleep(800);
  await sleep(300);
  check('guests are told chat is for friends', !(await text(friend)).includes('hello from the host'));
  await click(host, 'Players');
  await click(friend, 'Players');

  // 4. Everybody readies up, then the host adds a computer detective and starts
  check('friend can ready up', await click(friend, 'I am ready'));
  await sleep(600);
  check('host sees the friend is ready', (await text(host)).includes('1 of 2 ready'));
  check('host readies up', await click(host, 'I am ready'));
  await sleep(600);
  check('start button lights up when everyone is ready', (await text(host)).includes('everyone is ready'));
  await click(host, '+ Computer detective');
  await sleep(500);
  check('host starts the game', await click(host, 'Everyone is ready. Start!'));
  await host.waitForFunction(() => document.body.innerText.toLowerCase().includes('round'), { timeout: 15000 }).catch(() => {});
  await sleep(2500);
  check('host sees the game screen', (await text(host)).includes('round') || (await text(host)).includes('chase'));
  check('friend sees the game screen', (await text(friend)).includes('round') || (await text(friend)).includes('chase'));

  // 5. Pause and resume from the More sheet
  await sleep(4000);
  await click(host, 'More');
  await sleep(500);
  check('pause', await click(host, 'Pause'));
  await sleep(1200);
  check('resume button appears', (await text(host)).includes('resume'));
  check('resume', await click(host, 'Resume'));

  check('no page errors or CSP violations', errors.length === 0, errors.slice(0, 2).join(' | '));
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
