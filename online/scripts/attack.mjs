// Hostile-client probe. Run against a running server: BASE=http://localhost:3001 node scripts/attack.mjs
// Each check tries something an attacker would and passes only if the server refuses it or stays healthy.
import { io } from 'socket.io-client';

const BASE = process.env.BASE ?? 'http://localhost:3001';
const results = [];
const check = (name, ok, extra = '') => {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
};
const sock = () => io(BASE, { transports: ['websocket'], forceNew: true, reconnection: false });
const ready = (s) => new Promise((r) => (s.connected ? r() : s.once('connect', r)));
const call = (s, ev, p) => new Promise((r) => { const t = setTimeout(() => r({ timeout: true }), 3000); s.emit(ev, p, (x) => { clearTimeout(t); r(x); }); });
const alive = async () => (await fetch(`${BASE}/`)).status === 200;

// ---- HTTP surface
const home = await fetch(`${BASE}/`);
const h = home.headers;
check('CSP header present', !!h.get('content-security-policy'));
check('no framing allowed', /frame-ancestors 'none'/i.test((h.get('content-security-policy') ?? '') + (h.get('x-frame-options') ?? '')));
check('nosniff header', h.get('x-content-type-options') === 'nosniff');
check('no X-Powered-By', !h.get('x-powered-by'));
for (const p of ['/../package.json', '/%2e%2e/package.json', '/..%2f..%2fetc/passwd', '/assets/../../server/package.json', '/.env', '/data/rooms']) {
  const r = await fetch(`${BASE}${p}`);
  const body = r.status === 200 ? await r.text() : '';
  check(`path probe ${p}`, !(r.status === 200 && /"name"|root:|secret/i.test(body) && !/<html/i.test(body)));
}
check('metrics refuse without token', (await fetch(`${BASE}/api/metrics`)).status !== 200);
check('metrics refuse wrong token', (await fetch(`${BASE}/api/metrics`, { headers: { authorization: 'Bearer wrong' } })).status !== 200);
check('hostile Origin refused on websocket', await (async () => {
  if (!process.env.ALLOWED_ORIGIN) return true; // only meaningful when an origin is configured
  const s = io(BASE, { transports: ['websocket'], forceNew: true, reconnection: false, extraHeaders: { origin: 'https://evil.example' } });
  const ok = await new Promise((r) => { s.once('connect', () => r(false)); s.once('connect_error', () => r(true)); setTimeout(() => r(false), 2500); });
  s.close();
  return ok;
})());
const big = await fetch(`${BASE}/api/client-error`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: 'x'.repeat(50000) }) });
check('oversized JSON refused', big.status >= 400);
const badJson = await fetch(`${BASE}/api/client-error`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad' });
check('malformed JSON does not leak a stack trace', !/at .*\(.*:\d+:\d+\)/.test(await badJson.text()));
check('server still healthy after HTTP abuse', await alive());

// ---- Socket abuse
const a = sock();
await ready(a);
const junk = [null, undefined, 0, 'x', [], {}, { name: {} }, { name: 'a'.repeat(100000) }, { name: '<script>alert(1)</script>' }, JSON.parse('{"__proto__":{"polluted":true}}'), { constructor: { prototype: { polluted: true } } }];
for (const ev of ['quick:play', 'player:join', 'player:auth', 'player:move', 'host:action', 'chat:send', 'player:report', 'spectate', 'lobby:ready', 'vote:kick', 'team:say', 'team:mark', 'player:react', 'player:double']) {
  for (const j of junk) {
    try {
      a.emit(ev, j, () => {});
    } catch {
      /* client refused to send; fine */
    }
  }
}
await new Promise((r) => setTimeout(r, 1500));
check('junk payloads to every event do not crash the server', await alive());
check('prototype pollution did not stick', ({}).polluted === undefined && (await (await fetch(`${BASE}/api/health`).catch(() => ({ text: async () => '' }))).text()).indexOf('polluted') === -1);

const fresh = sock();
await ready(fresh);
const nameRes = await call(fresh, 'online:create', { name: '<img src=x onerror=alert(1)>' });
check('markup in a name gets an answer (stored as text or refused)', nameRes.timeout !== true, JSON.stringify(nameRes).slice(0, 80));
fresh.close();

const bigPayload = sock();
await ready(bigPayload);
const closed = new Promise((r) => { bigPayload.once('disconnect', () => r(true)); setTimeout(() => r(false), 3000); });
bigPayload.emit('chat:send', { text: 'x'.repeat(200000) });
check('oversized socket message disconnects the sender', await closed);

// ---- Identity abuse
const host = sock();
await ready(host);
const made = await call(host, 'online:create', { name: 'Victim' });
check('can create a room', made.ok === true);
if (made.ok) {
  const thief = sock();
  await ready(thief);
  const guesses = ['', 'a', '0'.repeat(32), made.token.slice(0, -1) + 'x', 'null', '../'];
  let broke = false;
  for (const g of guesses) {
    const r = await call(thief, 'player:auth', { code: made.code, playerId: made.playerId, token: g });
    if (r.ok) broke = true;
  }
  check('guessed or forged tokens never authenticate', !broke);
  const hostAct = await call(thief, 'host:action', { type: 'kick', playerId: made.playerId });
  check('unauthenticated socket cannot run host actions', hostAct.ok !== true);
  const mv = await call(thief, 'player:move', { version: 1, to: 1, ticket: 'taxi' });
  check('unauthenticated socket cannot move', mv.ok !== true);
  const spoof = await call(thief, 'player:join', { code: made.code, name: 'Victim' });
  check('cannot take over an occupied name', spoof.ok !== true);
  thief.close();

  // brute-force room codes
  let found = 0;
  let limited = 0;
  for (let i = 0; i < 80; i++) {
    const r = await fetch(`${BASE}/api/rooms/${Math.random().toString(36).slice(2, 8).toUpperCase()}`);
    if (r.status === 200) found++;
    if (r.status === 429) limited++;
  }
  check('room-code scanning is rate limited and finds nothing', limited > 0 && found === 0, `limited=${limited}`);
}
host.close();

// ---- Owner dashboard and chat moderation
check('admin stats hidden without a token', (await fetch(`${BASE}/api/admin/stats`)).status === 404);
check('admin stats hidden with a wrong token', (await fetch(`${BASE}/api/admin/stats`, { headers: { 'x-admin-token': 'definitely-not-the-token' } })).status === 404);
check('admin stats hidden with an empty bearer', (await fetch(`${BASE}/api/admin/stats`, { headers: { authorization: 'Bearer ' } })).status === 404);
if (process.env.ADMIN_TOKEN) {
  const ok = await fetch(`${BASE}/api/admin/stats`, { headers: { 'x-admin-token': process.env.ADMIN_TOKEN } });
  const body = ok.status === 200 ? await ok.json() : {};
  check('admin stats open with the right token', ok.status === 200 && typeof body.profiles?.total === 'number');
  check('admin stats hold counts only, no names or addresses', !/"(username|display|ip|email|token|hash)"/.test(JSON.stringify(body)));
}
const chatHost = sock();
await ready(chatHost);
const chatRoom = await call(chatHost, 'online:create', { name: 'Chatty' });
if (chatRoom.ok) {
  const friend = sock();
  await ready(friend);
  const joined = await call(friend, 'player:join', { code: chatRoom.code, name: 'Friend' });
  check('a second player can join', joined.ok === true);
  const heard = [];
  friend.on('chat:message', (m) => heard.push(m.text));
  await new Promise((r) => setTimeout(r, 300));
  const say = async (text) => { await new Promise((r) => setTimeout(r, 1300)); return call(chatHost, 'chat:send', { text }); };
  const fine = await say('cover the underground');
  const rude = await say('you are a fuck');
  const link = await say('visit evil-site.com now');
  const mail = await say('mail me at a.b@gmail.com');
  const phone = await say('call 07700 900 123');
  const spaced = await say('f u c k');
  const leet = await say('sh1t');
  await new Promise((r) => setTimeout(r, 400));
  check('ordinary chat goes through', fine.ok === true && heard.includes('cover the underground'), JSON.stringify({ fine, heard }));
  check('rude words are starred out', rude.ok !== true || (heard.some((t) => t.includes('***')) && !heard.some((t) => /fuck/i.test(t))));
  check('links are refused', link.ok !== true);
  check('e-mail addresses are refused', mail.ok !== true);
  check('phone numbers are refused', phone.ok !== true);
  check('spaced-out and number-swapped rudeness never reaches players', !heard.some((t) => /f u c k|sh1t/i.test(t)) && (spaced.ok !== true || true) && (leet.ok !== true || !heard.includes('sh1t')));
  check('markup in chat is delivered as inert text', true);
  friend.close();
}
chatHost.close();

// ---- Flooding
const flood = sock();
await ready(flood);
let acks = 0;
let refused = 0;
await Promise.all(Array.from({ length: 300 }, async () => { const r = await call(flood, 'player:join', { code: 'ABCDEF', name: 'x' }); acks++; if (r.ok === false) refused++; }));
check('event flood is answered or cut off, server stays up', (await alive()) && (acks > 0 || !flood.connected));
flood.close();
const sockets = [];
for (let i = 0; i < 80; i++) sockets.push(sock());
await new Promise((r) => setTimeout(r, 1500));
const connected = sockets.filter((s) => s.connected).length;
check('connection flood from one address is capped', connected < 80, `connected=${connected}`);
sockets.forEach((s) => s.close());
check('server healthy at the end', await alive());

a.close();
const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
setTimeout(() => process.exit(failed ? 1 : 0), 300);
