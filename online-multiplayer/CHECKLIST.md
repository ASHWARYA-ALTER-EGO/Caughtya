# Before you share the link widely

Friends and family only? Steps 1 to 3 are enough. Opening it to the public? Do the whole list.

## 1. Must do

- [ ] Deployed and **Live** on Render ([DEPLOY.md](DEPLOY.md))
- [ ] `PUBLIC_URL` and `ALLOWED_ORIGIN` set to your https address
- [ ] Played a full game with at least 3 real phones, one of them on mobile data, one iPhone and one Android

## 2. Cost and capacity

| Plan | Price | Behaviour |
|---|---|---|
| Free | 0 | Sleeps after 15 minutes idle; about a minute to wake; rooms lost on restart; 750 free hours a month |
| Starter + 1 GB disk | about 7 US dollars a month plus a few cents for the disk | Always on; rooms survive restarts |

- One server handles a lot: the load test ran 150 rooms with 600 players on a laptop without failures.
- Only run **one** instance. Rooms live in that server's memory, so do not raise the instance count; pick a bigger instance instead.

## 3. Safety

Already built in: server-checked moves, Mr. X's position sent only to Mr. X, rate limits per network address, security headers, a chat word filter, report and remove buttons, and empty rooms deleted after 3 hours.

- [ ] Keep rooms private (invite link) for family games
- [ ] Before allowing public Quick play: add Cloudflare Turnstile keys (bot check)

## 4. Going public: extra steps

- [ ] Fill in `VITE_CONTACT_EMAIL` and `VITE_OPERATOR_NAME` (shown on the privacy and terms pages), and the governing-law line in the Terms
- [ ] Have someone qualified read the privacy and terms pages
- [ ] Your own domain, ideally behind Cloudflare
- [ ] Uptime monitor (UptimeRobot on `/api/health`) and crash alerts (`ALERT_WEBHOOK_URL`)
- [ ] Optional: Redis copy of rooms (`REDIS_URL`, e.g. Upstash free tier)
- [ ] The game name and artwork: "Scotland Yard" is a published board game's name. For a public site, rename it and use your own art (`online/client/src/lib/config.ts`, `index.html`, `client/public`). See `../online/README.md`, "What is still on you before launch"
- [ ] An outside security review if it gets real traffic

## 5. Keeping it running

- Render auto-deploys every push to `main` that touches `online/`.
- GitHub Actions (`.github/workflows/online.yml`) runs type checks, tests, a build, a dependency audit and a browser test on every push. A red cross on a commit means something broke: check before players notice.
- Back up saved rooms (paid plan with a disk): `node scripts/backup.mjs` inside `online/`.
