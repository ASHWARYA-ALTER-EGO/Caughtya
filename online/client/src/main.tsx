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
import { applyPrefs } from './lib/prefs';
import { installErrorReporting } from './lib/report';

applyPrefs();
installErrorReporting();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);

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
