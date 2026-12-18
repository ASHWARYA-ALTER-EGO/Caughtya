import { useEffect, useRef } from 'react';
import { TURNSTILE_SITEKEY } from '../lib/config';

declare global {
  interface Window {
    turnstile?: { render: (el: HTMLElement, o: Record<string, unknown>) => string; remove: (id: string) => void; reset: (id: string) => void };
  }
}

/** The "are you a person?" check for public rooms. Shows nothing when no site key is configured (local play). */
/** quiet: the check runs out of sight and only shows itself if Cloudflare needs the person to tap. */
export function Turnstile({ onToken, quiet = false }: { onToken: (t: string) => void; quiet?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!TURNSTILE_SITEKEY || !box.current) return;
    let id: string | undefined;
    let cancelled = false;
    const mount = () => {
      if (cancelled || !box.current || !window.turnstile) return;
      id = window.turnstile.render(box.current, { sitekey: TURNSTILE_SITEKEY, callback: (t: string) => onToken(t), 'expired-callback': () => onToken(''), theme: 'dark', ...(quiet ? { appearance: 'interaction-only' } : {}) });
    };
    if (window.turnstile) mount();
    else {
      const existing = document.querySelector('script[data-turnstile]');
      if (existing) existing.addEventListener('load', mount);
      else {
        const sc = document.createElement('script');
        sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        sc.async = true;
        sc.dataset.turnstile = '1';
        sc.onload = mount;
        document.head.appendChild(sc);
      }
    }
    return () => {
      cancelled = true;
      if (id && window.turnstile) window.turnstile.remove(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!TURNSTILE_SITEKEY) return null;
  return <div ref={box} className={quiet ? 'turnstile-quiet' : 'mt-3'} />;
}
export const captchaRequired = !!TURNSTILE_SITEKEY;
