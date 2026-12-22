# Caughtya

The online version of the game: everyone plays on their own phone or laptop, from anywhere. There is no TV and no shared laptop.
The offline TV-and-phones game lives one folder up and is not changed by anything here.

## How it differs from the offline game
| | Offline (`../`) | Online (this folder) |
|---|---|---|
| Host | A laptop on a TV | A normal player, who gets host controls on their own phone |
| Joining | QR code on the TV, host approves | Invite link or 4-letter code, no approval |
| Mr. X | Host assigns | Random unless the host picks someone |
| Big screen | TV shows the board and chase camera | Every player has the full board, round rail, Mr. X ticket log and an optional chase camera ("Follow the action" in More) |
| Hosting | Your laptop on home Wi-Fi | A server on the internet with HTTPS |

## New features

- **Daily case** (`/daily`): one seeded game a day, the same for everyone on a map. *Hunt* has you and two computer
  detectives chase Mr. X (three stars for 8 rounds or fewer). *Escape* makes you Mr. X against three computer
  detectives for 12 rounds; the third star needs the detectives to still suspect 30 or more stations at the end, so it
  rewards fooling them. Only the first finished game of each kind per day scores. Results and the day streak are
  kept on the device (`sy.daily` in local storage); there is no server leaderboard yet, so scores are not
  tamper-proof. The share button copies a short text result.
- **Special game modes** on the Create page: Chaos, Rail trouble (twists only), Cat and mouse (decoy only), Blitz
  (12 rounds, 15 second turns) and Marathon (36 rounds). Each is just a set of normal rules; the open mode explains itself.
- **Friend invite links**: the Friends tab shows your link (`/friend/<username>`). Opening it sends a friend request
  in one tap; if the person is signed out, the request is sent once they sign in.
- A one-time "New" note on the home page. Change `VERSION` in `client/src/components/WhatsNew.tsx` to show a new one.

## How the shared room works
- **Live settings.** The host changes the map, rounds, clock, computer difficulty, privacy and chat in Host controls. Everybody's **Room settings** card updates at the same moment and flashes whichever setting moved.
- **Ready up.** Each player taps **I am ready**. The host's Start button shows the tally and lights up when the room is ready; it is never locked, so one person who has wandered off cannot hold the table hostage. Starting early asks first. Any change to a setting clears everybody's ready, because you agreed to the old settings and not these.
- **Vote out.** With three or more people, anyone can call a vote on somebody who has gone quiet. It carries on more than half of the others, lapses after 90 seconds, and never applies to the host or to a player in a running game. One vote each.
- **Invite link.** `/join/ABC123?room=friday-night` — the room name rides along so the link reads like the game it opens, but only the code is used to find the room. Copy says **Copied**; Invite opens the phone's own share sheet.
- **Game log.** Plain English, one line per thing that happened: down the side of the board on a laptop, behind the Log tab on a phone.
- **The clock bar.** On somebody else's turn, a bar empties as their time runs out and says what happens when it does: skipped, extra time, or the game pauses. Being skipped is never a shock.
- **Rematch.** One tap puts the same people into another game in the same room, with Mr. X passing to whoever has not had a turn at it.
- **What you earned.** When a game ends, a signed-in player sees the experience, any level-up and any new unlocks, worked out by the server.

## Maps
Every map has its own station numbers, start cards and reveal rounds (`shared/src/board/index.ts`, `MAP_SETUP`).

| Map | Notes | Opens by |
|---|---|---|
| Port Marlowe | harbour city split by a river, ferry | open |
| Crown City | illustrated capital | achievement "Hall of fame" (finish 250 games) |
| Vesper Heights | hill town, no ferry, tickets read "cable car" | open |
| Sable Bay | seaside bay, ferry to an island | open |
| Fork Haven | two rivers in a Y, fork island | open |
| Venn Locks | canal city, tickets read "water taxi" | open |
| Vesper After Dark | night art | achievement "Getting the hang of it" |
| Sable Midnight | night art | achievement "On a roll" |
| Fork Haven Noir | night art | achievement "Chief inspector" |
| Venn Locks After Hours | night art | achievement "Master of disguise" |
| Old Smoke | the original board | achievement "Hall of fame" (finish 250 games) |

Locks live in `MAP_UNLOCK` and are checked on the server as well as on the screens. To add a map: put `name.json` (stations, links, `image`) in `shared/src/board`, the art in `client/public/board-name.webp` (plus a `-s.webp` phone copy, see `scripts/make-small-maps.py`), a cover (add the map to `scripts/make-covers.py` and run it; it writes `client/public/pop/cover-name.webp`), then register it in `board/index.ts`. `shared/src/newmaps.test.ts` checks the data and plays computer games on it.

Owner access: set `OWNER_ID` and `OWNER_PASSCODE` on the server; an account that enters them on its Profile page has every map and item open. Never commit them.

## Run it locally
```bash
npm install
npm run build
npm run start        # http://localhost:3001
npm run smoke        # browser test: create room, friend joins by link, start, pause, resume
npm test
```

## Put it online

**Railway** (step by step: `../online-multiplayer/DEPLOY-RAILWAY.md`): deploy the repo, set the service's
**Root Directory** to `online`, generate a domain, attach a volume at `/data`. `railway.json` pins the Docker
build, the `/api/health` check and a single replica.

**Any other Docker host** (Render, Fly.io, a VPS):
1. Push this folder to a Git repo (it has a `Dockerfile` and `render.yaml`).
2. Create a web service from it. HTTPS comes with the host.
3. Set `PUBLIC_URL` to your final address (for example `https://play.yourdomain.com`) and attach a custom domain.
4. Keep a small disk mounted at `/data` so rooms survive restarts (`DATA_DIR=/data`).
5. Set `ALLOWED_ORIGIN` (comma separated) to restrict cross-site connections.

With neither `PUBLIC_URL` nor `ALLOWED_ORIGIN` set, the server uses the domain the host gives the container
(`RAILWAY_PUBLIC_DOMAIN`, `RENDER_EXTERNAL_HOSTNAME`, `FLY_APP_NAME_DOMAIN`) for invite links *and* for the
origin check, so a forgotten variable cannot leave game connections open to other websites.

The server runs as a single instance: rooms live in memory and are saved to disk. Scale up the instance size, not the instance count.

## Settings (environment variables)
| Variable | What it does |
|---|---|
| `PUBLIC_URL` | Your final https address |
| `DATA_DIR` | Where rooms are saved (mount a disk here) |
| `REDIS_URL` | Optional: keeps a second copy of every room in Redis and restores from it on start |
| `ALLOWED_ORIGIN` | Comma-separated origins allowed to open game connections (set this in production) |
| `TURNSTILE_SECRET` | Cloudflare Turnstile secret: turns on the human check for public rooms (client: `VITE_TURNSTILE_SITEKEY`) |
| `ALERT_WEBHOOK_URL` | A Discord or Slack webhook: you get a message when the server crashes |
| `ADMIN_TOKEN` | Lets you read `/api/metrics` (send it as the `x-admin-token` header) |
| `VITE_CONTACT_EMAIL`, `VITE_OPERATOR_NAME`, `VITE_SUPPORT_URL` | Set when building: legal contact, operator name and your Buy Me a Coffee link (`client/src/lib/config.ts`) |

## Security and reliability built in
- Server decides every move; Mr. X's station is only ever sent to Mr. X. Tests try fake moves, wrong tokens, spectator and non-host actions.
- 6-character room codes (about a billion combinations), room lookups limited per address, malformed codes rejected.
- Limits per network address, not just per connection: events, joins, room creation (8 an hour), connections (40) and spectators per room (30).
- Seat tokens are replaced every 12 hours (the old one still works for 10 minutes so a second tab is not logged out).
- Content-Security-Policy, HSTS, no-sniff, frame and referrer headers; WebSocket origin check via `ALLOWED_ORIGIN`.
- Optional Cloudflare Turnstile check for public rooms (fails closed if the checker is unreachable).
- Room chat with word filter (leet-speak and spacing tricks), no links, one message per 1.2 seconds, 40 a minute per room, off by default in public rooms, Hide per player, Report, host Remove.
- Quick play: public rooms of up to 8 people, listed only while waiting in the lobby.
- Rejoin after a dropped connection; timer skips idle players; host handover after 45 seconds; empty rooms deleted after 3 hours.
- Saves on shutdown (SIGTERM) and tells connected players the server is restarting; crash alerts to your webhook; optional Redis copy; `scripts/backup.mjs` for dated backups.
- Legal: welcome notice with age confirmation, privacy (with data table, rights and children), terms, safety page, a "clear my data" button, a thank-you/support page.

## Checks
```bash
npm test                      # unit and security tests
npm run smoke                 # browser test: two players, chat, ready-up, start, pause, CSP
npm run rooms                 # browser test: three players, live settings and a vote to kick
npm run attack                # 29 hostile-client checks (needs BASE= a running server)
SY_LOADTEST=1 PORT=3199 node server/dist/index.js     # then in another window:
node scripts/loadtest.mjs 150 4 30                    # 150 rooms x 4 players
node scripts/backup.mjs                               # copy saved rooms (run daily)
```
Last local result: 150 rooms / 600 players set up in 11 s, no failures, median reply 245 ms, 95th percentile 490 ms, server healthy.
CI (`.github/workflows/online.yml`) runs type checks, tests, build, `npm audit` (high and critical fail) and the smoke test on every push, and pings a Render deploy hook on `main`.

## What is still on you before launch
- **Art.** The name is now Caughtya, which is yours. The board images in `client/public` are still the published game's, and a public site using them invites a takedown. Replace them before you announce.
- **Legal:** fill in `VITE_CONTACT_EMAIL` and `VITE_OPERATOR_NAME`, the governing-law line in Terms, and have a lawyer read the privacy and terms pages. Check the log retention (30 days) matches your host.
- **Services to sign up for:** a host with HTTPS (Render/Fly), Cloudflare in front of it, Turnstile keys, an uptime monitor (UptimeRobot on `/api/health`), a Discord or Slack webhook for alerts, optionally Redis (Upstash, Render Redis).
- **One server only.** Rooms live in one process's memory, saved to disk and optionally copied to Redis. To restart without losing games that is fine; to run several servers at once needs shared room state, which is not built.
- **Not verified here:** the Redis copy against a real Redis, Turnstile with real keys, and real phones on mobile data. Do a playtest with 5 or 6 people before announcing.
- **Penetration test:** the automated security tests are a start, not a replacement for an outside review.
