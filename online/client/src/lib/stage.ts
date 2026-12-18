import { useEffect, useState } from 'react';
import { applyPrefs } from './prefs';

/** While the live game is on screen the page is held still: it must never scroll or grow sideways (that made phones zoom out). */
export function useStageTheme(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const root = document.documentElement;
    root.dataset.stage = 'on';
    const prev = [root.style.overflow, document.body.style.overflow];
    root.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    window.scrollTo(0, 0);
    return () => {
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
