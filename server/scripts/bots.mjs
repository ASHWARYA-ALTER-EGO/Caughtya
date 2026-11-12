// Simulated phones: join a room and auto-play. Usage: node scripts/bots.mjs <ROOMCODE> [count] [url]
import { io } from 'socket.io-client';
const [code, countArg, urlArg] = process.argv.slice(2);
if (!code) { console.error('Usage: node scripts/bots.mjs <ROOMCODE> [count=5] [url=http://localhost:3001]'); process.exit(1); }
const count = Number(countArg ?? 5);
const url = urlArg ?? 'http://localhost:3001';
const names = ['Lestrade', 'Gregson', 'Hopkins', 'Bradstreet', 'Athelney', 'Baynes', 'Moriarty', 'Adler', 'Moran', 'Milverton'];
const call = (s, ev, p) => new Promise((r) => s.emit(ev, p, r));
for (let i = 0; i < count; i++) {
  const s = io(url, { transports: ['websocket'] });
  const name = names[i % names.length] + (i >= names.length ? i : '');
  let me = null; let last = -1;
  s.on('connect', async () => {
    if (me) return;
    const r = await call(s, 'player:join', { code: code.toUpperCase(), name, avatar: ['hat','magnifier','badge','pipe','umbrella','key'][i % 6], requestedRole: i === 0 ? 'mrx' : 'detective' });
    if (!r.ok) { console.error(name, 'join failed:', r.error); return; }
    me = r.playerId; console.log(name, 'joined as', me);
  });
  s.on('view', async (v) => {
    const g = v.room.game; if (!g || g.phase !== 'playing' || g.activePlayerId !== me || g.version === last) return;
    last = g.version;
    await new Promise((r) => setTimeout(r, 900 + Math.random() * 1200));
    const isX = g.mrxPlayerId === me;
    if (isX && v.canDoubleMove && Math.random() < 0.15) { const r = await call(s, 'player:double', { version: g.version }); console.log(name, 'double move', r.ok); return; }
    const opts = v.legalMoves ?? []; if (!opts.length) return;
    const o = opts[Math.floor(Math.random() * opts.length)];
    const t = o.tickets[Math.floor(Math.random() * o.tickets.length)];
    const r = await call(s, 'player:move', { version: g.version, to: o.to, ticket: t });
    console.log(`${name}${isX ? ' (Mr. X)' : ''}: ${t} -> ${o.to}`, r.ok ? '' : r.error);
  });
  s.on('kicked', () => console.log(name, 'kicked'));
}
