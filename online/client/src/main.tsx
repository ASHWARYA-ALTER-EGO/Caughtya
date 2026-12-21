import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import '@fontsource/archivo-black';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import '@fontsource/barlow-condensed/900.css';
import '@fontsource/barlow-condensed/900-italic.css';
import '@fontsource/dm-mono/400.css';
import '@fontsource/dm-mono/500.css';
import '@fontsource/space-grotesk/400.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import './styles.css';
import './pop-landing.css';
import './pop.css';
import './london.css';
import './landing.css';
import './motion.css';
import './wheel.css';
import './brutal.css';
import { setActiveMap } from '@sy/shared';
import { setOpenForAll } from './lib/mapLock';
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
    setOpenForAll(c?.classicMap === true);
    // Old Smoke is earned, so a saved choice of it only holds for people it is open to; the picker re-checks once the account loads.
    if (c && c.classicMap !== true && localStorage.getItem('sy.map') === 'classic') {
      localStorage.setItem('sy.map', 'rivercity');
      setActiveMap('rivercity');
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
    const m = localStorage.getItem('sy.map');
    const base = m === 'classic' ? '/board' : `/board-${m && /^[a-z-]+$/.test(m) ? m : 'rivercity'}`;
    const src = window.matchMedia?.('(max-width: 820px)').matches ? `${base}-s.webp` : `${base}.webp`;
    const im = new Image();
    im.src = src;
    void im.decode?.().catch(() => {});
  } catch {
    /* ignore */
  }
})();
