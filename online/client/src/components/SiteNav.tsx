import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Icon } from './icons';

const HIDE = /^\/(play|watch|admin|learn)(\/|$)/;
const TABS = [
  { to: '/', label: 'Home', icon: 'map' },
  { to: '/quick', label: 'Public games', icon: 'users' },
  { to: '/learn', label: 'Practice', icon: 'detective' },
  { to: '/account', label: 'Profile', icon: 'hat' },
] as const;

/** The four places outside a game: tabs along the bottom on a phone, a bar along the top on a laptop. */
export function SiteNav() {
  const { pathname } = useLocation();
  const hidden = HIDE.test(pathname);
  const ref = useRef<HTMLElement>(null);
  // Reserve exactly the height the tabs take, so the end of a page sits just above them.
  useEffect(() => {
    const el = ref.current;
    if (!el || hidden) return;
    const set = () => document.documentElement.style.setProperty('--nav-h', `${el.offsetHeight || 0}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, [hidden]);
  useEffect(() => {
    document.body.classList.toggle('has-nav', !hidden);
    if (hidden) document.documentElement.style.setProperty('--nav-h', '0px');
    return () => document.body.classList.remove('has-nav');
  }, [hidden]);
  if (hidden) return null;
  const on = (to: string) => (to === '/' ? pathname === '/' : pathname.startsWith(to));
  return (
    <>
      <div aria-hidden className="nav-spacer" />
      <nav className="top-nav" aria-label="Main">
        <Link to="/" className="top-brand">
          Caughtya
        </Link>
        <div className="top-links">
          {TABS.map((t) => (
            <Link key={t.to} to={t.to} className={on(t.to) ? 'on' : ''} aria-current={on(t.to) ? 'page' : undefined}>
              {t.label}
            </Link>
          ))}
        </div>
      </nav>
      <nav ref={ref} className="lp-nav" aria-label="Main">
        {TABS.map((t) => (
          <Link key={t.to} to={t.to} className={on(t.to) ? 'on' : ''} aria-current={on(t.to) ? 'page' : undefined}>
            <Icon name={t.icon} size={22} />
            {t.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
