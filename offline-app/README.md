# Scotland Yard: offline desktop app

A small desktop app (Electron) around the offline game. Players install it, double-click, and the host screen opens.
Phones on the same Wi-Fi scan the QR code. No Node, no internet, no source code to see.

## Changing the game (no rebuild of the app needed day to day)

Work in the main folder exactly as before: edit code, run `start.bat` (or `npm run dev`). The desktop app is only a
packaging step. Rebuild it only when you want to publish a new version.

## Try it locally

```
cd offline-app
npm install
npm start          # builds the game and opens it in the desktop window
```

## Make an installer on this computer

```
npm run dist       # Windows installer in offline-app/release
```

On Windows this may need Developer Mode switched on (Settings, For developers) because the tool creates symbolic links.
Mac and Linux installers must be built on those systems, so use the GitHub workflow below.

## Publish a release for players

1. Keep this repo **private**. Create a separate **public** repo with only a README (the downloads page).
2. Add the secret `DOWNLOADS_TOKEN` and the variable `DOWNLOADS_REPO` as described in `.github/workflows/release-offline.yml`.
3. Bump `version` in `offline-app/package.json`, then: `git tag offline-v1.0.1 && git push --tags`.
4. The workflow builds Windows, Mac and Linux installers and attaches them to a Release in the public repo.

## Before you publish

- Add your artwork, icon (`build.icon`) and the final name; update `appId` in `package.json`.
- Review and finish `LICENSE.txt` (it is a template).
- Unsigned installers show a "unknown publisher" warning (Windows SmartScreen, Mac Gatekeeper). A code-signing
  certificate removes it; it costs money and is optional at the start.
- The first launch may trigger a Windows Firewall prompt. Players must allow private networks so phones can connect.
