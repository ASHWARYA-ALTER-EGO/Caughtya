import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Icon } from './icons';

const HIDE = /^\/(play|watch|admin|learn)(\/|$)/;
const TABS = [
  { to: '/', label: 'Home', icon: 'map' },
  { to: '/quick', label: 'Discover', icon: 'eye' },
  { to: '/host', label: 'Create', icon: 'double' },
  { to: '/account', label: 'Profile', icon: 'hat' },
] as const;

/** The bottom tabs stay on every page outside a live game. */
export function SiteNav() {
  const { pathname } = useLocation();
  const hidden = HIDE.test(pathname);
  useEffect(() => {
    document.body.classList.toggle('has-nav', !hidden);
    return () => document.body.classList.remove('has-nav');
  }, [hidden]);
  if (hidden) return null;
  return (
    <nav className="lp-nav" aria-label="Main">
      {TABS.map((t) => (
        <Link key={t.to} to={t.to} className={pathname === t.to ? 'on' : ''} aria-current={pathname === t.to ? 'page' : undefined}>
          <Icon name={t.icon} size={22} />
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
