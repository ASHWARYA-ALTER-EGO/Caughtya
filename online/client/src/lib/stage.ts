import { useEffect, useState } from 'react';
import { applyPrefs } from './prefs';

/**
 * The cinematic dark look for the live game. The rest of the site is printed-paper cream; the chase itself
 * is played after dark, with the board lit and everything else in shadow. While `on`, the page is held in the
 * dark theme whatever the player picked in Look and comfort, and the choice comes back when the game screen
 * goes away.
 */
export function useStageTheme(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const root = document.documentElement;
    // Someone who chose the white and yellow look keeps it in the game too.
    const chosen = () => (localStorage.getItem('sy.theme') === 'brutal' ? 'brutal' : 'london');
    const force = () => {
      if (root.dataset.theme !== chosen()) root.dataset.theme = chosen();
    };
    force();
    root.dataset.stage = 'on';
    // The live game is a fixed screen: the page behind it must never scroll or grow sideways (that made phones zoom out).
    const prev = [root.style.overflow, document.body.style.overflow];
    root.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    window.scrollTo(0, 0);
    // A preference change elsewhere re-applies the saved theme; put the dark one straight back.
    const watch = new MutationObserver(force);
    watch.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      watch.disconnect();
      delete root.dataset.stage;
      root.style.overflow = prev[0];
      document.body.style.overflow = prev[1];
      applyPrefs();
    };
  }, [on]);
}

/** True on a laptop or bigger: where the map can fill its frame and the side panels have room. */
export function useWide(): boolean {
  const query = '(min-width: 1024px)';
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}
