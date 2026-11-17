// Desktop wrapper: starts the Scotland Yard server on this computer and shows the host screen in a window.
// Phones on the same Wi-Fi join by scanning the QR code, exactly like the browser version.
const { app, BrowserWindow, dialog, shell, Menu } = require('electron');
const { spawn } = require('node:child_process');
const net = require('node:net');
const http = require('node:http');
const path = require('node:path');

let server = null;
let win = null;
let port = 3001;

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

function inUse(p) {
  return new Promise((resolve) => {
    const c = net.connect({ port: p, host: '127.0.0.1' });
    c.once('connect', () => (c.destroy(), resolve(true)));
    c.once('error', () => resolve(false));
  });
}

async function freePort(preferred) {
  if (!(await inUse(preferred))) return preferred;
  return new Promise((resolve) => {
    const s = net.createServer();
    s.listen(0, '0.0.0.0', () => {
      const got = s.address().port;
      s.close(() => resolve(got));
    });
  });
}

function waitUp(p, tries = 60) {
  return new Promise((resolve, reject) => {
    const ping = (n) => {
      const req = http.get({ host: '127.0.0.1', port: p, path: '/', timeout: 1000 }, (res) => {
        res.resume();
        resolve();
      });
      req.on('error', () => (n <= 0 ? reject(new Error('The game did not start')) : setTimeout(() => ping(n - 1), 250)));
      req.on('timeout', () => req.destroy());
    };
    ping(tries);
  });
}

function startServer() {
  const base = app.isPackaged ? path.join(process.resourcesPath, 'app.asar.unpacked') : __dirname;
  const serverFile = path.join(base, 'app', 'server.mjs');
  server = spawn(process.execPath, [serverFile], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      SY_START: '1',
      PORT: String(port),
      CLIENT_DIST: path.join(base, 'app', 'client'),
      DATA_DIR: path.join(app.getPath('userData'), 'games'),
    },
    stdio: process.env.SY_DEBUG ? 'inherit' : 'ignore',
    windowsHide: true,
  });
  server.on('exit', (code) => {
    server = null;
    if (!app.isQuitting) {
      dialog.showErrorBox('Scotland Yard', 'The game server stopped unexpectedly (code ' + code + '). Please start the app again.');
      app.quit();
    }
  });
}

async function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#11100f',
    title: 'Scotland Yard',
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  // Only the game itself opens in this window; anything else opens in the normal browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(`http://localhost:${port}`)) {
      e.preventDefault();
      if (/^https?:\/\//.test(url)) shell.openExternal(url);
    }
  });
  await win.loadURL(`http://localhost:${port}/host`);
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  port = await freePort(3001);
  startServer();
  try {
    await waitUp(port);
  } catch (e) {
    dialog.showErrorBox('Scotland Yard', 'The game could not start. ' + e.message);
    app.quit();
    return;
  }
  await createWindow();
});

app.on('second-instance', () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});
app.on('before-quit', () => {
  app.isQuitting = true;
  if (server) server.kill();
});
app.on('window-all-closed', () => app.quit());
