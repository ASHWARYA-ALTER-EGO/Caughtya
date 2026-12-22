// Checks for the newer screens: the empty-seat page, the map picker and its locks, the role card, the game-over page,
// the recap tabs, plus an accessibility scan (axe) on each. Run with:  npm run screens   (needs npm run build and Chrome or Edge)
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 3229;
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const puppeteer = (await import('puppeteer-core')).default;
const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const browserPath = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => existsSync(p));
if (!browserPath) {
  console.error('No Chrome or Edge found.');
  process.exit(2);
}
const server = spawn(process.execPath, ['dist/index.js'], { cwd: join(root, 'server'), env: { ...process.env, PORT: String(PORT), DATA_DIR: mkdtempSync(join(tmpdir(), 'sy-screens-')) }, stdio: 'ignore' });
let failed = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!ok) failed++;
};

try {
  for (let i = 0; i < 40; i++) {
    try {
      if ((await fetch(`${BASE}/api/health`)).ok) break;
    } catch { /* waiting */ }
    await sleep(250);
  }
  const browser = await puppeteer.launch({ executablePath: browserPath, headless: true, args: ['--no-sandbox'] });
  const pg = await (await browser.createBrowserContext()).newPage();
  await pg.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  const click = async (label, ms = 8000) => {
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
  const text = () => pg.evaluate(() => document.body.innerText);
  const scan = async (name) => {
    await sleep(1800);
    await pg.evaluate(axeSource);
    const res = await pg.evaluate(async () => {
      const r = await window.axe.run(document, { resultTypes: ['violations'] });
      return r.violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, sample: v.nodes[0]?.target?.join(' ') }));
    });
    const bad = res.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    check(`accessibility: ${name}`, bad.length === 0, bad.map((v) => `${v.id}(${v.n}) ${v.sample}`).join(' | '));
  };
  const agree = async () => {
    const box = await pg.$('input[type="checkbox"]');
    if (box) { await box.click(); await click('Agree and play', 2000); }
  };

  // The empty-seat page.
  await pg.goto(`${BASE}/play`, { waitUntil: 'networkidle2' });
  await agree();
  check('empty seat: says there is no seat', (await text()).toLowerCase().includes('no seat at the table'));
  check('empty seat: the button waits for a code', await pg.$eval('.es-go', (b) => b.disabled));
  await pg.type('#es-code', 'k7m2qx');
  check('empty seat: the code is capitalised', (await pg.$eval('#es-code', (i) => i.value)) === 'K7M2QX');
  await scan('empty seat');
  await click('Take the seat');
  await pg.waitForFunction(() => location.pathname.startsWith('/join/K7M2QX'), { timeout: 5000 }).catch(() => {});
  check('empty seat: the code leads to its join page', (await pg.evaluate(() => location.pathname)) === '/join/K7M2QX');

  // The create page: default map, locks.
  await pg.goto(`${BASE}/host`, { waitUntil: 'networkidle2' });
  const picker = await pg.$$eval('.hp-map', (els) => els.map((e) => ({ t: e.querySelector('b')?.textContent, on: e.classList.contains('is-on'), locked: e.classList.contains('is-locked') })));
  check('create: a new visitor starts on Port Marlowe', picker.find((m) => m.on)?.t === 'Port Marlowe');
  const locked = picker.filter((m) => m.locked).map((m) => m.t).sort();
  check('create: Old Smoke and every night map are locked', ['Crown City', 'Fork Haven Noir', 'Old Smoke', 'Sable Midnight', 'Venn Locks After Hours', 'Vesper After Dark'].every((n) => locked.includes(n)), locked.join(', '));
  check('create: no day map is locked', picker.filter((m) => m.locked && !/Smoke|Crown|Noir|Midnight|After/.test(m.t ?? '')).length === 0);
  await pg.evaluate(() => [...document.querySelectorAll('.hp-map')].find((e) => e.textContent.includes('Old Smoke'))?.click());
  await sleep(300);
  check('create: clicking a locked map does not select it', (await pg.$$eval('.hp-map.is-on b', (b) => b.map((x) => x.textContent))).join() === 'Port Marlowe');
  await scan('create page');

  // A game: role card.
  await pg.type('input[placeholder="Inspector"]', 'Asha');
  await pg.evaluate(() => [...document.querySelectorAll('.hp-map')].find((e) => e.textContent.includes('Fork Haven') && !e.textContent.includes('Noir'))?.click());
  await click('Create the room');
  await pg.waitForFunction(() => document.body.innerText.toLowerCase().includes('share it with your group'), { timeout: 20000 });
  await sleep(800);
  check('create: the room runs on the chosen map', (await pg.evaluate(() => localStorage.getItem('sy.map'))) === 'twinrivers');
  await click('Fill the table'); await sleep(500); await click('I am ready'); await sleep(500); await click('Start');
  await pg.waitForSelector('.role-card-btn', { timeout: 20000 });
  check('role card: starts face down and "I know my role" waits', (await pg.$eval('.role-card-btn', (b) => b.getAttribute('data-shown'))) === 'false' && (await pg.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('I know my role')).disabled)));
  await sleep(2500);
  await pg.click('.role-card-btn');
  await sleep(600);
  check('role card: one tap turns it over', (await pg.$eval('.role-card-btn', (b) => b.getAttribute('data-shown'))) === 'true');
  check('role card: "I know my role" is open once it was seen', await pg.evaluate(() => !([...document.querySelectorAll('button')].find((b) => b.textContent.includes('I know my role')).disabled)));
  await scan('role card');
  await pg.click('.role-card-btn');
  await sleep(300);
  check('role card: a second tap hides it again', (await pg.$eval('.role-card-btn', (b) => b.getAttribute('data-shown'))) === 'false');

  // Game over, recap.
  for (let i = 0; i < 6; i++) { await click('skip', 500); await click('begin the chase', 500); await click('got it', 500); await sleep(600); }
  await sleep(1500);
  await click('more', 3000); await sleep(500); await click('end game', 3000); await sleep(300); await click('yes, end the game', 3000);
  await pg.waitForFunction(() => document.querySelector('.ov-title'), { timeout: 25000 }).catch(() => {});
  const over = await text();
  check('game over: shows a verdict and who Mr. X was', /Mr\. X is caught|Mr\. X got away/i.test(over) && /Mr\. X was/i.test(over));
  await scan('game over');
  await click('Replay, stats and awards');
  await sleep(1200);
  check('recap: the banner is there', (await pg.$('.rc-hero')) !== null);
  for (const tab of ['Stats', 'Awards', 'Share', 'History']) {
    await pg.evaluate((t) => [...document.querySelectorAll('[role="tab"]')].find((b) => b.textContent.includes(t))?.click(), tab);
    await sleep(500);
  }
  await pg.evaluate(() => [...document.querySelectorAll('[role="tab"]')].find((b) => b.textContent.includes('Awards'))?.click());
  await sleep(400);
  await scan('recap');
  await browser.close();
} catch (e) {
  console.error('Screens test crashed:', e);
  failed++;
} finally {
  server.kill();
}
console.log(failed ? `${failed} check(s) failed` : 'All screen checks passed');
process.exit(failed ? 1 : 0);
