# Deploy the online game on Railway

Railway builds the game from your GitHub repo and gives it an https address such as
`https://chase-production.up.railway.app`. Every push to `main` rebuilds and redeploys by itself.

The whole thing is one service: one container serves the web app, the API and the game connections.

## What you need

- The project pushed to GitHub (a private repo is fine).
- A Railway account: https://railway.com. Sign in with GitHub, which saves a step.
- Railway's Hobby plan. The free trial works for testing, but it does not keep a volume, so rooms are
  forgotten on every redeploy.

## Steps

1. **New Project** then **Deploy from GitHub repo**, and pick your Caughtya repo.
2. Railway creates a service and starts building the wrong thing: it looks at the top folder. Open the
   service, go to **Settings** and set **Root Directory** to `online`. Railway then finds
   and `online/Dockerfile` and builds the game. Railway has deprecated config files and newer
   services cannot add one, so set these by hand in **Settings**: Healthcheck Path `/api/health`, timeout 120,
   Restart Policy On Failure (10 retries), Serverless off, one replica.
3. Still in **Settings**, under **Networking**, click **Generate Domain**. Railway gives you an address such as
   `chase-production.up.railway.app`. Copy it.
4. Go to **Variables** and add:

   | Variable | Value |
   |---|---|
   | `PUBLIC_URL` | `https://chase-production.up.railway.app` (your address, no slash at the end) |
   | `ALLOWED_ORIGIN` | the same address |
   | `DATA_DIR` | `/data` |

   Do **not** set `PORT`. The container already listens on the right one.

5. **Attach a volume** so rooms survive a redeploy: on the service, **Settings → Volumes → Add Volume**, mount
   path `/data`. Without it, everyone mid-game is dropped whenever you deploy.
6. Wait for the build, about 3 to 6 minutes. The deploy log ends with `Server listening on ...` and the health
   check on `/api/health` turns green.
7. **Test it:** open the address on your phone using mobile data, not Wi-Fi. Create a room, join from a second
   phone or a laptop, and play a round.

## If you forget step 4

The server reads `RAILWAY_PUBLIC_DOMAIN`, which Railway sets for you, and uses it for both the invite links and
the origin check. So a deploy with no variables at all still works and is still locked to your own address.
Setting `PUBLIC_URL` and `ALLOWED_ORIGIN` by hand matters once you put a custom domain in front.

## Your own domain

**Settings → Networking → Custom Domain**, add `play.yourdomain.com`, and put the CNAME Railway shows into your
DNS. Then change `PUBLIC_URL` and `ALLOWED_ORIGIN` to the new address. If you keep the Railway address working
too, list both in `ALLOWED_ORIGIN`, separated by commas.

## Optional extras

| Variable | What it does |
|---|---|
| `REDIS_URL` | A second copy of every room in Redis, restored on start. Add Railway's Redis and use its private URL. |
| `TURNSTILE_SECRET` | Cloudflare's human check on public rooms. Needs `VITE_TURNSTILE_SITEKEY` set at build time too. |
| `ALERT_WEBHOOK_URL` | A Discord or Slack webhook that messages you if the server crashes. |
| `ADMIN_TOKEN` | Lets you read `/api/metrics` with an `x-admin-token` header. |

## Things to know about Railway

- **One instance only.** Rooms live in one process's memory. Leave the replica count at 1; `railway.json` already
  pins it. Running two would split players across servers that cannot see each other's rooms.
- **A deploy restarts the server.** Players in a game are told the server is restarting and reconnect by
  themselves, but a redeploy mid-game is still rude. Deploy when nobody is playing.
- **Watch your usage.** Railway bills by the minute for an always-awake service. `sleepApplication` is off in
  `railway.json` on purpose: a sleeping server drops everyone's game.
- **Health check.** Railway polls `/api/health`. If it fails, the deploy is rolled back to the last good one.

## Checks after a deploy

```bash
curl https://your-address/api/health          # {"ok":true,...}
curl -I https://your-address                  # look for content-security-policy and strict-transport-security
```

Then from a browser console on **another** website, try to connect to your server. It must be refused: that is
`ALLOWED_ORIGIN` doing its job.
