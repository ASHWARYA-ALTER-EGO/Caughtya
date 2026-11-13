# Scotland Yard — TV + phones multiplayer

A complete, server-authoritative, browser-based implementation of the Ravensburger board game *Scotland Yard*.
One laptop hosts the game and shows the board on a television; every player joins from their phone by scanning
a QR code. Mr. X moves in secret, detectives coordinate in the open, and the server enforces every rule.

```
scotland-yard/
├── shared/   board graph (199 stations, 468 links), rules engine, socket protocol  (pure TypeScript, unit-tested)
├── server/   Node + Express + Socket.IO: rooms, roles, private/public views, reconnection, persistence
└── client/   React + Vite + Tailwind + Framer Motion: landing, host/TV screen, lobby, phone dashboard, game over
```

## Play night on your laptop (phones on the same Wi-Fi)

Double-click **start-laptop.bat** (or run `npm start` after `npm run build`). It serves everything on port 3001 and opens
<http://localhost:3001/host>. The TV shows a QR code pointing at your Wi-Fi address (for example `http://192.168.1.45:3001/join/ABCD`);
phones scan it and play. The server picks the real Wi-Fi/Ethernet adapter over VMware, Hyper-V or hotspot adapters; override with
`LAN_IP=192.168.x.y` if needed. Windows Firewall must allow Node.js inbound on the profile your Wi-Fi uses (allow it when Windows asks
the first time). Keep the terminal window open while you play.

## Quick start

Requirements: Node.js 20 or newer.

```bash
npm install
npm run dev
```

- TV / host: open <http://localhost:5173/host> on the laptop, create a room.
- Phones: scan the QR code on the TV (it points at the laptop's LAN address, e.g. `http://192.168.1.45:5173/join/ABCD`),
  or type the four-letter room code on the landing page. The laptop and the phones must be on the same Wi‑Fi.
- Simulated phones for testing: `node server/scripts/bots.mjs ABCD 5` joins five bots that auto-play.

Tests and type checks:

```bash
npm test          # engine unit tests (22) + socket integration tests (2)
npm run typecheck
```

## Production build and deployment

```bash
npm run build     # builds client/dist and bundles server/dist/index.js
npm start         # serves API, websockets and the built client on one port
```

Environment variables (server):

| Variable      | Default                         | Purpose                                                                 |
| ------------- | ------------------------------- | ----------------------------------------------------------------------- |
| `PORT`        | `3001`                          | HTTP + WebSocket port                                                   |
| `PUBLIC_URL`  | `http://<lan-ip>:<PORT>`        | Public origin used in the QR code / join link (set this when hosted online) |
| `CLIENT_DIST` | `../client/dist`                | Where the built client lives                                            |
| `DATA_DIR`    | `./data/rooms` (cwd)            | Room persistence directory (JSON per room, pruned after 24 h idle)      |

Hosting online (so phones on mobile data can join): deploy the whole folder to any Node host (Render, Railway, Fly,
a VPS behind Caddy/nginx with WebSocket passthrough). Run `npm run build` then `npm start` with
`PUBLIC_URL=https://your-domain`. Socket.IO falls back to long-polling if a proxy blocks WebSockets.
Persistence is file-based by design (no database to provision); rooms survive a server restart and players reconnect
with the token stored on their phone. If you want a PostgreSQL/Redis backend, `server/src/rooms.ts` isolates all
persistence in `RoomManager.load/scheduleSave`.

## Game rules implemented (Ravensburger, configurable by the host before starting)

- 1 Mr. X and 1–11 detectives (5 recommended). 24 rounds; Mr. X surfaces on rounds 3, 8, 13, 18, 24.
- Start cards: detectives draw from 13 26 29 34 50 53 91 94 103 112 117 132 138 141 155 174 197 198,
  Mr. X from 35 45 51 71 78 104 106 127 132 146 166 170 172 (never on a detective's start).
- Tickets: detectives 10 taxi / 8 bus / 4 underground. Mr. X 4 / 3 / 3, 2 double moves, and one black ticket per detective (classic rule; a fixed count is a toggle).
- Used detective tickets go to Mr. X. Black tickets ride any link (including the Thames ferry) and hide the mode.
  A double move fills two consecutive log slots; reveals apply to whichever slot is a reveal round.
- A detective may not enter another detective's station; Mr. X may not stop on a detective (toggle).
- Detectives win by landing on Mr. X, or if Mr. X has no legal move. Mr. X wins after the final round, or when every
  detective is out of tickets / boxed in. Detectives with no legal move are skipped automatically.
- Presets: Official (24 rounds), Classic (22 rounds, reveals 3/8/13/18), Quick (12 rounds). Every count is editable.

## Hidden information: how Mr. X stays secret

The server owns the only full state (`EngineState`). Each socket receives a *tailored* view built by
`RoomManager.viewFor`: the public projection (`toPublic`) strips Mr. X's station from every log slot that is not a
reveal round, carries no Mr. X ticket counts, and the events list never includes hidden destinations. The TV/host,
spectators and detectives all get exactly this projection. Only the socket authenticated as the Mr. X player gets
`mrxPrivate` (station, tickets, full route, next reveal) and only the active player gets `legalMoves`.
The complete route is published only when the game ends. The integration test in `server/test/server.test.ts`
asserts that detective and TV payloads never contain the secret station.

Other integrity measures: all moves validated server-side against the station graph and ticket inventory;
per-player reconnection tokens and a host token (random, 192-bit); `version` on every move payload rejects stale or
replayed submissions; per-socket rate limiting; Socket.IO rooms isolate traffic; host actions require the host identity;
undo restores a server-side snapshot and bumps the version so no client can replay against the old board.

## Board data

Station coordinates and the 468 links come from the AlexElvers/scotland-yard-data set (199 stations: taxi, bus,
underground, ferry). It was cross-checked edge-by-edge against an independent transcription (binweg/ScotlandYard):
every bus, underground and ferry link agrees; the four taxi links that differ (32–33, 77–95, 184–196, 187–188)
match the physical board. The board is rendered as SVG from this data, with an illustrated map (`client/public/board-art.webp`)
is the board skin by default (blurred so its decorative numerals do not compete with the real stations; toggle with 🖼 on the TV). Its numbering is **not** used for game logic.

## Architecture notes

- `shared/src/engine` is a pure, immutable state machine: `createGame`, `legalMoves`, `applyMove`, `applyDoubleMove`,
  `skipTurn`, `setPaused`, `endGame`, `toPublic`, `toMrXPrivate`. Every mutation returns a new state and increments
  `version`. 25 fully random games are played to completion in the unit tests.
- `server/src/rooms.ts` holds rooms, players, undo history (60 snapshots) and persistence. `server/src/index.ts`
  wires Socket.IO events (`host:create/auth/action`, `player:join/auth/move/double/leave`, `spectate`) and serves
  the built client in production.
- Client routes: `/` landing · `/host` create room · `/tv/:code` TV + host controls · `/join/:code` phone join ·
  `/play` phone dashboard · `/watch/:code` spectator.
- Sessions are stored in `sessionStorage` (per tab) and `localStorage` (survives closing the browser), so a phone can
  drop off Wi‑Fi, reopen the page and land back in its seat.

## Lobby extras

- **Spin the wheel**: once players are approved, the host spins a roulette on the TV; the slice it lands on becomes Mr. X and everyone else a detective (with sound and a winner card).
- **Join cues**: numbered steps next to the QR code, a chime when a phone joins, pending-approval badges.
- **Rule pointers**: a guide on the TV lobby, in the phone waiting room and in the phone Tickets tab, generated from the active rules.
- **Cues during play**: your-turn vibration and chime, hidden-move thud, reveal fanfare and toast on phones, arrival flash on the TV board, springy token travel.

## Interactive map (host and phones)

- **Illuminated routes**: every link is an SVG path in its transport colour (taxi gold, bus vermilion dashed, underground blue, ferry teal dotted) with a soft layered glow under a crisp stroke. Host toggle: Display section.
- **Available-move highlighting**: on a player's turn the server sends their legal moves; the map rings each destination in the transport colour and illuminates the connecting routes while everything else is subdued. Selecting a destination emphasises that route and opens the confirmation sheet. The TV shows the active detective's options too (public information); Mr. X's are only on his phone.
- **Station explorer** (host, Display section): tap any station to show all of its taxi, bus, underground and ferry links so the table can plan.
- **Hubs**: bus stops, underground stations and bus+underground interchanges (larger, double ring) derived from the verified link data; legend in the map's legend panel.
- **Location pins**: large ivory pins with a charcoal border, the player's colour and number inside, tip anchored on the station; tap a pin for name, role, station and turn status. Detectives can hide the other detective pins on their phone (people icon on the map).
- **Turn timer**: server-authoritative. Host sets per-detective, Mr. X and double-move durations, warning threshold and what happens on expiry (pause for the host, one grace period, or end the detective's turn; Mr. X is never skipped). The clock pauses with the game and is computed from the server's deadline, so every device agrees.

## Night Atlas look and the move flow

- The interface is dark, with a dimmed copy of the supplied board (toggle back to the original in Display) so neon routes read clearly. Routes are layered strokes, not blur filters, so they stay sharp and cheap at every zoom. The ferry is a bright cyan dotted line.
- Zoom is eased: wheel, trackpad, buttons, double-tap and focus all glide; dragging and pinching stay direct. The TV map shows nobody's available moves; only the active player's own phone lights up their options.
- Moving on a phone is three explicit steps: 1 Destination (tap a glowing station or a chip), 2 Ticket (only when more than one ticket works), 3 Confirm (a summary card with from, to, transport and tickets left, then Confirm, Back or Cancel). Nothing is sent until Confirm.

## Host controls

Approve/remove players, assign roles (or draw at random), edit rules, start, pause/resume, undo last move,
skip a disconnected detective, reset tickets, end the game with a chosen winner, play again with the same players.
Sound effects, the illustrated backdrop and full-screen mode are toggles in the TV top bar.

## Newcomer help, table talk and themes

- **Plan ahead** (phone map): tap any station to see every taxi, bus, underground and ferry link out of it, in plain words. Works for every player at any time. Detectives can also ping the station to their team.
- **Easy map** (default): bigger station numbers, labelled map buttons, calmer routes, a YOU label on your pin and a first-time walkthrough. Switch to Detailed, change text size or pick a look from the gear button.
- **Looks**: Night Atlas (dark, neon routes) or Brutalist (paper, thick ink borders, hard shadows, same palette). Saved per device.
- **Reactions**: phones send stickers to the TV with sound. Mr. X also has a taunt.
- **Team channel**: detectives get a private chat and map pings. The server only sends these to detective sockets, never to Mr. X, the TV or spectators.
- **Cut-scenes** on the TV: a cinematic reveal with a close-call line when a detective is near the revealed station, and a finale that replays the last move in slow motion before the recap.

## Sound effects

Taxi, bus, underground and ferry sounds are built in (generated in the browser), so nothing needs downloading. The first tap on each device unlocks audio. Settings has a Sound section with buttons to test each vehicle.

Want recorded sounds instead? Drop taxi, bus, underground and ferry files (mp3, ogg, wav or m4a) into client/public/sfx and they are used automatically.

## Maps

The host picks the map in the lobby (Classic or Illustrated) and every screen follows. The Illustrated map uses the numbers printed on it (1 to 200, no 108) and its own station positions. Its routes match the official connections once five stations are renumbered, so the rules are identical.

## Haptics, intro, saved games, profiles and game night

- **Haptics:** phones vibrate on every tap and for key moments (your turn, reveals, clock warnings, danger, moves sent, win and lose). Android uses vibration patterns. iPhones give a light tap through a hidden switch control. Settings has a Vibration switch with a test button for each pattern.
- **Sounds:** every moment above has a recorded clip in `client/public/sfx`. Replace any file with your own of the same name.
- **Intro:** an animated title screen (tap or Skip), a private "Who is Mr. X?" card on each phone (hold to reveal), and a practice game against the computer at `/learn`, skippable at every step.
- **Saved games:** rooms are saved to disk. After a restart or crash the game comes back paused with the host's Resume button. Phones reconnect when they wake. The landing page offers "Continue where you left off".
- **Profiles:** each phone remembers name, badge, colour and preferred role, so joining is one tap. Your colour is your pin colour everywhere.
- **Game night:** choose a season length on the setup screen. Mr. X rotates, points add up (Mr. X: 1 per four rounds survived plus 3 for escaping; detectives: 2 each for the arrest, 1 more for the one who makes it), and the best player is crowned champion.
- **Detectives:** a shared notepad (Mr. X could be here / ruled out, shown on every detective's map) and a Clues view that rings every station Mr. X could be on.
- **Mr. X:** a Trail panel with danger warnings, who is close, his route and tickets, danger badges on unsafe destinations, and a Double move button with confirmation.

## Checks

- `npm test` runs the rules, computer-player and server tests.
- `npm run smoke` (after `npm run build`) starts a throwaway server and clicks through create room, join, start, pause and resume in a real browser.
