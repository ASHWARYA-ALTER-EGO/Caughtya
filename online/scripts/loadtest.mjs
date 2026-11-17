// Load test: many rooms at once, each with several players, played by computer opponents.
//   node scripts/loadtest.mjs [rooms=100] [playersPerRoom=4] [seconds=45] [url=http://127.0.0.1:3199]
// Start the server first with:  SY_LOADTEST=1 PORT=3199 node server/dist/index.js   (limits are lifted only in this mode)
import { io } from 'socket.io-client';

const rooms = Number(process.argv[2] ?? 100);
const per = Number(process.argv[3] ?? 4);
const seconds = Number(process.argv[4] ?? 45);
const url = process.argv[5] ?? 'http://127.0.0.1:3199';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ack = (s, ev, p) => new Promise((res) => { const t = setTimeout(() => res({ ok: false, error: 'timeout' }), 8000); s.emit(ev, p, (r) => { clearTimeout(t); res(r); }); });

const lat = [];
let views = 0, failures = 0, started = 0;
const sockets = [];

async function oneRoom(i) {
  try {
    const host = io(url, { transports: ['websocket'], forceNew: true });
    sockets.push(host);
    host.on('view', () => views++);
    const t0 = Date.now();
    const made = await ack(host, 'online:create', { name: `Host${i}`, roomName: `load ${i}` });
    lat.push(Date.now() - t0);
    if (!made.ok) throw new Error(made.error);
    for (let k = 1; k < per; k++) {
      const s = io(url, { transports: ['websocket'], forceNew: true });
      sockets.push(s);
      s.on('view', () => views++);
      const t1 = Date.now();
      const j = await ack(s, 'player:join', { code: made.code, name: `P${i}-${k}` });
      lat.push(Date.now() - t1);
      if (!j.ok) throw new Error(j.error);
    }
    await ack(host, 'host:action', { type: 'fillBots' });
    const st = await ack(host, 'host:action', { type: 'start' });
    if (!st.ok) throw new Error(st.error);
    started++;
  } catch (e) {
    failures++;
    if (failures <= 3) console.log('room failed:', e.message);
  }
}

const t0 = Date.now();
const batch = 20;
for (let i = 0; i < rooms; i += batch) await Promise.all(Array.from({ length: Math.min(batch, rooms - i) }, (_, k) => oneRoom(i + k)));
console.log(`set up ${started}/${rooms} rooms (${rooms * per} players) in ${((Date.now() - t0) / 1000).toFixed(1)}s, ${failures} failures`);
await sleep(seconds * 1000);
lat.sort((a, b) => a - b);
const p = (q) => lat[Math.min(lat.length - 1, Math.floor(lat.length * q))] ?? 0;
console.log(`ack latency ms: p50 ${p(0.5)}  p95 ${p(0.95)}  max ${lat.at(-1)}`);
console.log(`views delivered: ${views} (${Math.round(views / seconds)} per second while games ran)`);
let health = {};
try { health = await (await fetch(`${url}/api/health`)).json(); } catch { /* ignore */ }
console.log('server health after the run:', JSON.stringify(health));
for (const s of sockets) s.close();
setTimeout(() => process.exit(failures > rooms * 0.02 ? 1 : 0), 300);
