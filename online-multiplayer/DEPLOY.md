# Deploy the online game on Render

Render builds the game from your GitHub repo and gives it a free https address such as `https://scotland-yard-online.onrender.com`.
Every time you push changes to `online/` on the `main` branch, Render rebuilds and redeploys by itself.

## What you need

- The project pushed to GitHub (a private repo is fine).
- A free Render account: https://render.com. Sign up with your GitHub account, which saves a step.

## Steps

1. **Open Render** and sign in.
2. Click **New** then **Blueprint**.
3. **Connect GitHub** when asked and give Render access to your Scotland Yard repo (you can allow just that one repo).
4. Pick the repo. Render finds `render.yaml` in the top folder and shows one service: `scotland-yard-online`.
5. It asks for two values. Leave them blank for now and click **Apply** (you fill them in at step 8, once you know your address).
6. Wait for the first build, about 3 to 6 minutes. The log shows `Server listening on ...` and the status turns **Live**.
7. Copy the address shown at the top of the service page, for example `https://scotland-yard-online.onrender.com`.
8. Go to **Environment** on the service and set:
   - `PUBLIC_URL` to that address (no slash at the end). Invite links and QR codes use it.
   - `ALLOWED_ORIGIN` to the same address. Only your own site can then open game connections.

   Save. Render restarts the service (about a minute).
9. **Test it:** open the address on your phone using mobile data (not Wi-Fi), create a room, and join it from a second phone or a laptop. Play a round.

## Checking it is healthy

- `https://YOUR-ADDRESS/api/health` should show `{"ok":true,...}`.
- On Render, **Logs** shows what the server is doing; **Events** shows deploys and restarts.

## Updating the game

Change files in `online/`, commit and push to `main`. Render rebuilds automatically. Players already in a game see a short "server restarting" message.
On the free plan rooms are lost on a restart, so push when nobody is playing.

## Optional upgrades

| Want | Do this |
|---|---|
| No wake-up wait, rooms kept across restarts | Service **Settings**: change the instance type to **Starter** (about 7 US dollars a month). Then in `render.yaml` set `plan: starter`, uncomment the `disk` block, set `DATA_DIR` to `/data`, and push |
| Your own address (play.yourname.com) | Service **Settings** > **Custom Domains** > add it and create the DNS record Render shows you. Then update `PUBLIC_URL` and `ALLOWED_ORIGIN` |
| A message when the server crashes | Make a Discord or Slack webhook and set `ALERT_WEBHOOK_URL` |
| An email when the site is down | Free monitor at https://uptimerobot.com pointing at `/api/health` |
| Bot protection for public rooms | Cloudflare Turnstile keys: `TURNSTILE_SECRET` on the server, `VITE_TURNSTILE_SITEKEY` at build time |

All the settings are listed in [`../online/README.md`](../online/README.md#settings-environment-variables).

## If something goes wrong

| What you see | Likely cause |
|---|---|
| Build fails at `npm ci` | `online/package-lock.json` out of date: run `npm install` inside `online/`, commit, push |
| Page loads but "Connecting..." forever | `ALLOWED_ORIGIN` does not exactly match the address in the browser bar (https, no slash at the end) |
| Invite links point to the wrong address | `PUBLIC_URL` is missing or wrong |
| First visit takes a minute | The free plan was asleep. Normal; upgrade to Starter to avoid it |
