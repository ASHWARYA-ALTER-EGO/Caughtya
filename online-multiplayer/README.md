# Online multiplayer: start here

This folder is the guide for putting Scotland Yard on the internet so friends can play from anywhere, each on their own phone or laptop.
The game code itself lives in [`../online`](../online). Nothing here changes the TV-and-phones game in the main folder.

| File | What it is for |
|---|---|
| [DEPLOY.md](DEPLOY.md) | Step by step: from GitHub to a live https address on Render, in about 15 minutes |
| [PLAYING.md](PLAYING.md) | What to send your players: how to host, invite and join |
| [CHECKLIST.md](CHECKLIST.md) | Before you share the link widely: costs, limits, legal, safety, monitoring |

## How the online game works

- One player creates a room on the website and becomes the host. Their phone has the host controls.
- They share an invite link (or the 6-letter room code). Friends open it and join straight away, no approval and no app to install.
- Every player sees the whole board on their own screen. There is no TV.
- The server decides every move. Mr. X's position is only ever sent to Mr. X's phone, so nobody can peek.
- A dropped connection rejoins automatically. If the host leaves, host controls pass to someone else after 45 seconds.

## Offline game compared with online game

| | Offline (main folder) | Online (`../online`) |
|---|---|---|
| Where it runs | Your laptop, on one Wi-Fi or hotspot | A server on the internet (Render) |
| Screens | One TV plus a phone each | A phone or laptop each |
| Joining | Scan the QR on the TV | Invite link or room code |
| Cost | Free | Free plan, or about 7 US dollars a month for an always-on server |

## Good to know

- The online version was split off before the December 2026 phone redesign (whole-map screen with the slide-up drawer, Join page pass, footprints and so on). Those changes are in the offline game only for now; porting them to `../online` is a separate job.
- The free Render plan sleeps after 15 minutes without players. The first person to open the link then waits about a minute while it wakes up. Rooms are forgotten when it restarts. See [CHECKLIST.md](CHECKLIST.md) for the paid option.
