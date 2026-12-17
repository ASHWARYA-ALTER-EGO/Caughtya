// Browser test for the lobby that three people share: the live settings board, ready-up clearing when
// the host changes something, and a vote to remove a player who has gone quiet.
// Run with:  npm run rooms   (needs a built app: npm run build, and Chrome or Edge installed)
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 3217;
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const puppeteer = (await import('puppeteer-core')).default;
const browserPath = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => existsSync(p));

const dataDir = mkdtempSync(join(tmpdir(), 'sy-room-'));
const server = spawn(process.execPath, ['dist/index.js'], { cwd: join(root, 'server'), env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir }, stdio: 'ignore' });
let failed = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!ok) failed++;
};

try {
  for (let i = 0; i < 40; i++) {
    try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch { /* waiting */ }
    await sleep(250);
  }
  const browser = await puppeteer.launch({ executablePath: browserPath, headless: true, args: ['--no-sandbox'] });
  const errors = [];
  const text = (pg) => pg.evaluate(() => document.body.innerText.toLowerCase());
  const click = async (pg, label, ms = 8000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const ok = await pg.evaluate((l) => {
        const el = [...document.querySelectorAll('button, a')].find((b) => b.textContent.toLowerCase().includes(l.toLowerCase()) && !b.disabled);
        if (el) { el.click(); return true; }
        return false;
      }, label);
      if (ok) return true;
      await sleep(200);
    }
    return false;
  };
  const clickAria = async (pg, prefix) => pg.evaluate((p) => {
    const el = document.querySelector(`button[aria-label^="${p}"]`);
    if (el) { el.click(); return true; }
    return false;
  }, prefix);
  const dismiss = async (pg) => {
    const box = await pg.$('input[type="checkbox"]');
    if (box) { await box.click(); await click(pg, 'Agree and play', 2000); }
  };
  const open = async (name) => {
    const ctx = await browser.createBrowserContext();
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
    await pg.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    return pg;
  };

  // Host makes a private room.
  const a = await open('host');
  await a.goto(BASE, { waitUntil: 'networkidle2' });
  await dismiss(a);
  await a.goto(`${BASE}/host`, { waitUntil: 'networkidle2' });
  await a.type('input[placeholder="Inspector"]', 'Asha');
  await click(a, 'Create the room');
  await a.waitForFunction(() => document.body.innerText.toLowerCase().includes('invite friends'), { timeout: 15000 });
  const code = (await text(a)).match(/\/join\/([a-z0-9]{6})/i)?.[1]?.toUpperCase() ?? '';
  check('room made', code.length === 6, code);
  check('the invite link carries the room name', (await text(a)).includes('?room='), (await text(a)).match(/join\/\S+/)?.[0] ?? '');

  // The settings board is visible to the host from the start.
  check('settings board shows the map and rounds', (await text(a)).includes('room settings') && (await text(a)).includes('rounds'));

  // Two friends join.
  const joiners = [];
  for (const name of ['Ben', 'Cara']) {
    const pg = await open(name);
    await pg.goto(`${BASE}/join/${code}`, { waitUntil: 'networkidle2' });
    await dismiss(pg);
    await pg.type('input[placeholder="Inspector"]', name);
    await click(pg, 'Next');
    await click(pg, 'Next');
    await click(pg, 'Join the chase');
    await pg.waitForFunction(() => location.pathname === '/play', { timeout: 15000 });
    joiners.push(pg);
  }
  await sleep(1200);
  check('everybody is in the room', (await text(a)).includes('ben') && (await text(a)).includes('cara'));

  // The host changes a setting: the others should see it, and ready-up should clear.
  await click(joiners[0], 'I am ready');
  await sleep(600);
  check('a ready shows on the host screen', (await text(a)).includes('1 of 3 ready'));
  await click(a, 'Settings');
  await sleep(300);
  await click(a, 'Illustrated');
  await click(a, 'Players');
  await sleep(900);
  check('the map change reaches the other players', (await text(joiners[0])).includes('illustrated'));
  check('changing a setting clears everybody\u2019s ready', (await text(a)).includes('0 of 3 ready'));

  // Ben starts a vote against Cara. The host backs it, which should carry it.
  check('a vote can be started', await clickAria(joiners[0], 'Start a vote to remove Cara'));
  await sleep(900);
  check('the vote is shown to the whole room', (await text(a)).includes('vote under way') && (await text(a)).includes('remove cara'));
  check('the tally is shown', /1 of 2/.test(await text(a)));
  check('the person being voted on is told', (await text(joiners[1])).includes('voting on whether to remove you'));
  check('nobody can back their own vote twice', !(await text(joiners[0])).includes('yes, remove cara'));

  check('the host backs the vote', await click(a, 'Yes, remove Cara'));
  await sleep(1200);
  // The toast that says "Cara was voted out" mentions her too, so look at the seat list itself.
  const seats = await a.evaluate(() => document.querySelector('ul[aria-label="Players in this room"]')?.innerText.toLowerCase() ?? 'MISSING');
  check('the vote carried and the seat is gone', !seats.includes('cara') && seats.includes('asha'), seats.replace(/\n/g, ' / '));
  check('the vote card is cleared', !(await text(a)).includes('vote under way'));

  check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 300));
  await browser.close();
} finally {
  server.kill();
}
console.log(failed ? `\n${failed} check(s) failed` : '\nAll room checks passed');
process.exit(failed ? 1 : 0);
