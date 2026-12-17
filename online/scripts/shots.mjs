// Screenshots of a live game at laptop and phone size, for looking at layout and motion.
// Run with:  node scripts/shots.mjs <outputFolder>   (needs a built app and Chrome or Edge)
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] ?? join(root, 'shots');
mkdirSync(out, { recursive: true });
const PORT = 3220;
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const puppeteer = (await import('puppeteer-core')).default;
const browserPath = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => existsSync(p));
const dataDir = mkdtempSync(join(tmpdir(), 'sy-shots-'));
const server = spawn(process.execPath, ['dist/index.js'], { cwd: join(root, 'server'), env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir }, stdio: 'ignore' });

try {
  for (let i = 0; i < 40; i++) {
    try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch { /* waiting */ }
    await sleep(250);
  }
  const browser = await puppeteer.launch({ executablePath: browserPath, headless: true, args: ['--no-sandbox'] });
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
  const dismiss = async (pg) => {
    const box = await pg.$('input[type="checkbox"]');
    if (box) { await box.click(); await click(pg, 'Agree and play', 2000); }
  };
  const ctx = await browser.createBrowserContext();
  const pg = await ctx.newPage();
  if (process.env.THEME) await pg.evaluateOnNewDocument((t) => localStorage.setItem('sy.theme', t), process.env.THEME);
  const size = process.argv[3] === 'phone' ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1440, height: 900 };
  await pg.setViewport(size);
  await pg.goto(BASE, { waitUntil: 'networkidle2' });
  await dismiss(pg);
  await pg.screenshot({ path: join(out, '1-home.png') });
  await pg.goto(`${BASE}/join/ABC234`, { waitUntil: 'networkidle2' });
  await sleep(500);
  await pg.screenshot({ path: join(out, '1b-join.png') });
  await pg.goto(`${BASE}/host`, { waitUntil: 'networkidle2' });
  await sleep(500);
  await pg.screenshot({ path: join(out, '1c-host.png') });
  await pg.type('input[placeholder="Inspector"]', 'Asha');
  await click(pg, 'Create the room');
  await pg.waitForFunction(() => document.body.innerText.toLowerCase().includes('share it with your group'), { timeout: 15000 });
  await sleep(1200);
  await pg.screenshot({ path: join(out, '2-lobby.png') });
  await pg.screenshot({ path: join(out, '2b-lobby-full.png'), fullPage: true });
  await click(pg, 'Fill the table');
  await sleep(500);
  await click(pg, 'I am ready');
  await sleep(500);
  await click(pg, 'Start');
  await sleep(1500);
  await pg.screenshot({ path: join(out, '3-starting.png') });
  await sleep(4500);
  await pg.screenshot({ path: join(out, '4-role.png') });
  // Hold the role card to turn it over, and look at it face up.
  const card = await pg.$('button[aria-label^="Press and hold"]');
  if (card) {
    const b = await card.boundingBox();
    await pg.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await pg.mouse.down();
    await sleep(900);
    await pg.screenshot({ path: join(out, '4b-role-held.png') });
    await pg.mouse.up();
    await click(pg, 'i know my role', 800);
    await sleep(1700);
    await pg.screenshot({ path: join(out, '4c-draw-spinning.png') });
    await sleep(2200);
    await pg.screenshot({ path: join(out, '4d-draw-locking.png') });
  }
  // Click through the role card and the starting draw.
  for (let i = 0; i < 6; i++) {
    await click(pg, 'skip', 600);
    await click(pg, 'continue', 600);
    await click(pg, 'got it', 600);
    await click(pg, 'begin the chase', 600);
    await click(pg, 'start', 600);
    await sleep(900);
  }
  await sleep(2500);
  await pg.screenshot({ path: join(out, '5-game.png') });
  await sleep(9000);
  await pg.screenshot({ path: join(out, '6-game-later.png') });
  console.log('metrics', JSON.stringify(await pg.evaluate(() => ({ iw: innerWidth, ih: innerHeight, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, sy: scrollY }))));
  // End the game from the host controls and look at the closing cinematic and what follows it.
  await click(pg, 'more', 1500);
  await sleep(700);
  await click(pg, 'end game', 1500);
  await sleep(300);
  await click(pg, 'yes, end the game', 1500);
  await sleep(2500);
  await pg.screenshot({ path: join(out, '7-finale.png') });
  await sleep(9000);
  await pg.screenshot({ path: join(out, '8-after.png') });
  await browser.close();
  console.log('saved to', out);
} finally {
  server.kill();
}
