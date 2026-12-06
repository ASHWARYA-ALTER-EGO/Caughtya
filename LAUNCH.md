# Launch checklist (offline game)

## 1. Rename (once you have the name)
```
npm run rename -- "Your Name"
npm run build
```
This rewrites the name in the game, the desktop app, the launchers and the docs. Then replace by hand: the app icon (`offline-app/build/icon.*`), `client/public/pop/logo.png`, and `appId` in `offline-app/package.json`.

## 2. Fill in your details
- `client/src/lib/about.ts`: your name, your own words for the story, the coffee link, a contact address.
- `offline-app/LICENSE.txt`: have it reviewed before you ship.

## 3. Build the installer (Windows)
Windows needs permission to make symbolic links for the packaging tool. Do one of these once:
- Settings, System, For developers, switch on Developer Mode; or
- open the terminal as Administrator.

Then:
```
cd offline-app
npm run dist
```
The installer appears in `offline-app/release/`. Mac and Linux installers are built by the GitHub workflow (`.github/workflows/release-offline.yml`) when you push a tag named `offline-v1.0.0`.

## 4. Before you hand it out
- Play one full game on the real TV and phones: join by QR, a move, a reveal, pause, a phone locking and coming back.
- Check the text on the TV from the sofa.
- Install the finished installer on a second computer that has never seen the project.
