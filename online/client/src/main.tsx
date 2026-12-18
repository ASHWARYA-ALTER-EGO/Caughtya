import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import '@fontsource/archivo-black';
import '@fontsource-variable/archivo';
import './theme.css';
import './wheel.css';
import './v2.css';
import { MAP_OPTIONS, setActiveMap } from '@sy/shared';
import { applyPrefs } from './lib/prefs';
import { installErrorReporting } from './lib/report';
import { installTapHaptics } from './lib/haptics';

applyPrefs();
installErrorReporting();
installTapHaptics();

// Learn which maps are switched on before the first screen, so the picker never flashes a map that is off.
async function boot() {
  try {
    const c = await Promise.race([
      fetch('/api/config', { cache: 'no-store' }).then((r) => r.json() as Promise<{ classicMap?: boolean }>),
      new Promise<null>((r) => setTimeout(() => r(null), 1500)),
    ]);
    if (c && c.classicMap !== true) {
      const i = MAP_OPTIONS.findIndex((m) => m.id === 'classic');
      if (i >= 0) MAP_OPTIONS.splice(i, 1);
      if (localStorage.getItem('sy.map') === 'classic') localStorage.setItem('sy.map', 'illustrated');
      setActiveMap('illustrated');
    }
  } catch {
    /* show everything the game knows */
  }
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </React.StrictMode>,
  );
}
void boot();

// Decode the board picture before the game screens need it, so the TV and phones never open on a blank map.
(function preloadMap() {
  try {
    const src = localStorage.getItem('sy.map') === 'illustrated' ? '/board-illustrated.webp' : '/board.webp';
    const im = new Image();
    im.src = src;
    void im.decode?.().catch(() => {});
  } catch {
    /* ignore */
  }
})();
