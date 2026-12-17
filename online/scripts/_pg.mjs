import { existsSync } from 'node:fs';
const puppeteer = (await import('puppeteer-core')).default;
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
const b = await puppeteer.launch({ executablePath: exe, headless: true });
for (const theme of ['brutal','london']) for (const path of ['/host','/quick','/account','/']) {
  const pg = await b.newPage();
  await pg.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await pg.evaluateOnNewDocument((t) => { localStorage.setItem('sy.welcome.v1','1'); localStorage.setItem('sy.notice.v2','1'); localStorage.setItem('sy.theme', t); }, theme);
  await pg.goto('http://127.0.0.1:3225' + path, { waitUntil: 'networkidle2' });
  await new Promise(r => setTimeout(r, 800));
  await pg.screenshot({ path: `x/${theme}${path.replace('/','-') || '-home'}.png` });
  await pg.close();
}
await b.close();
