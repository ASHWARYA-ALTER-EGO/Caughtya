import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Ticket, TicketSet } from '@sy/shared';
import { TICKET_ICON, TICKET_LABEL } from '../lib/format';
import type { Toast } from '../socket';
import { Stamp } from './Stamp';
import { Icon } from './icons';
import { Link } from 'react-router-dom';

/** Wraps the game's name so tapping it always goes home. From a game screen it checks first: the game keeps running and can be rejoined from home. */
export function HomeLink({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <Link
      to="/"
      className={`home-link ${className}`}
      aria-label="Scotland Yard: go to the home screen"
      onClick={(e) => {
        const p = window.location.pathname;
        if ((p.startsWith('/tv') || p.startsWith('/play') || p.startsWith('/watch')) && !window.confirm('Go to the home screen? The game keeps going, and you can come back to it from there.')) e.preventDefault();
      }}
    >
      {children}
    </Link>
  );
}

export function Logo({ size = 'md', tone = 'light' }: { size?: 'sm' | 'md' | 'lg'; tone?: 'light' | 'dark' }) {
  const cls = size === 'lg' ? 'text-5xl md:text-6xl' : size === 'sm' ? 'text-xl' : 'text-3xl';
  const h = size === 'lg' ? 96 : size === 'sm' ? 38 : 58;
  return (
    <HomeLink className={`block leading-none ${tone === 'dark' ? 'text-ivory' : 'text-ivory'}`}>
      <img className="logo-img" src="/pop/logo.png" alt="Scotland Yard" style={{ height: h, width: 'auto' }} draggable={false} />
      <div className={`logo-text display ${cls}`}>
        Scotland <span className="text-brass">Yard</span>
      </div>
    </HomeLink>
  );
}

export function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-50 flex flex-col items-center gap-2 px-4">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={`panel-dark px-4 py-2 text-sm font-medium ${t.kind === 'error' ? '!border-bus' : t.kind === 'success' ? '!border-ferry' : ''}`}
          >
            {t.message}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function TicketCard({ ticket, count, selected, disabled, onClick, compact }: { ticket: Ticket; count: number; selected?: boolean; disabled?: boolean; onClick?: () => void; compact?: boolean }) {
  const inner = (
    <>
      <div className="flex items-center justify-between">
        <Stamp kind={ticket} size={compact ? 26 : 34} />
        <span className={`display leading-none ${compact ? 'text-2xl' : 'text-3xl'}`}>{count}</span>
      </div>
      <div className={`font-semibold ${compact ? 'truncate text-[12px] tracking-normal' : 'text-xs uppercase tracking-wider'}`} title={TICKET_LABEL[ticket]}>{compact && ticket === 'underground' ? 'Tube' : TICKET_LABEL[ticket]}</div>
    </>
  );
  const cls = `ticket ticket-${ticket} text-left ${compact ? 'min-h-[60px] p-2' : 'min-h-[84px] p-3'} ${disabled ? 'opacity-40' : ''}`;
  if (onClick) {
    return (
      <button type="button" className={cls} aria-pressed={!!selected} disabled={disabled} onClick={onClick}>
        {inner}
      </button>
    );
  }
  return <div className={cls}>{inner}</div>;
}

export function TicketPills({ tickets, dark }: { tickets: TicketSet; dark?: boolean }) {
  const list = (['taxi', 'bus', 'underground', 'black', 'double'] as Ticket[]).filter((t) => tickets[t] > 0 || ['taxi', 'bus', 'underground'].includes(t));
  return (
    <div className="flex flex-wrap gap-1.5">
      {list.map((t) => (
        <span key={t} className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-semibold ${dark ? 'bg-ivory/10 text-ivory' : 'bg-ivory-2 text-charcoal'}`} title={TICKET_LABEL[t]}>
          <Icon name={TICKET_ICON[t]} size={14} /> {tickets[t]}
        </span>
      ))}
    </div>
  );
}

export function Section({ title, children, right, className = '', dark }: { title: ReactNode; children: ReactNode; right?: ReactNode; className?: string; dark?: boolean }) {
  return (
    <section className={`${dark ? 'panel-dark' : 'panel'} p-4 ${className}`}>
      <header className="mb-3 flex items-center justify-between gap-2">
        <h2 className="eyebrow">{title}</h2>
        {right}
      </header>
      {children}
    </section>
  );
}

export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="panel p-3">
      <div className="eyebrow">{label}</div>
      <div className="display mt-1 text-3xl leading-none">{value}</div>
    </div>
  );
}

export function ConnectionDot({ on }: { on: boolean }) {
  return <span className={`inline-block h-2 w-2 rounded-full ${on ? 'bg-ferry' : 'bg-bus'}`} aria-label={on ? 'connected' : 'disconnected'} />;
}

export function Spinner() {
  return <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-slate/40 border-t-brass" />;
}
