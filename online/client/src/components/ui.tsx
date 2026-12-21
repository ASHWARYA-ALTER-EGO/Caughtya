import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { board, type Ticket, type TicketSet } from '@sy/shared';
import { TICKET_ICON, TICKET_LABEL } from '../lib/format';
import type { Toast } from '../socket';
import { Stamp, TICKET_SHORT } from './Stamp';
import { Icon } from './icons';

export function Logo({ size = 'md', tone = 'light' }: { size?: 'sm' | 'md' | 'lg'; tone?: 'light' | 'dark' }) {
  const cls = size === 'lg' ? 'text-5xl md:text-6xl' : size === 'sm' ? 'text-xl' : 'text-3xl';
  const h = size === 'lg' ? 150 : size === 'sm' ? 74 : 104;
  return (
    <div className={`leading-none ${tone === 'dark' ? 'text-ivory' : 'text-ivory'}`}>
      <img className="logo-img logo-sticker" src="/art/s/logo.webp" alt="Caughtya" style={{ height: h, width: 'auto' }} draggable={false} />
      <div className={`logo-text display ${cls}`}>
        Caught<span className="text-brass">ya</span>
      </div>
    </div>
  );
}

export function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[95] flex flex-col items-center gap-2 px-4">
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
            {t.action && (
              <button className="pointer-events-auto ml-3 rounded-full bg-[#f2c230] px-3 py-1 text-xs font-extrabold text-[#1a1405]" onClick={t.action.run}>
                {t.action.label}
              </button>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function TicketCard({ ticket, count, selected, disabled, onClick, compact }: { ticket: Ticket; count: number; selected?: boolean; disabled?: boolean; onClick?: () => void; compact?: boolean }) {
  const inner = (
    <>
      <span className="relative">
        <Stamp kind={ticket} size={compact ? 34 : 44} />
        <span className={`absolute -right-2 -top-2 flex min-w-[1.5rem] items-center justify-center rounded-full border-2 border-[var(--color-night,#07160f)] bg-[var(--lc-gold,#f2c230)] px-1 font-mono font-extrabold leading-none text-[#1a1407] ${compact ? 'h-6 text-xs' : 'h-7 text-sm'}`}>{count}</span>
      </span>
      <span className="mt-2 block text-center text-xs font-semibold uppercase tracking-wide">{board.data.labels?.[ticket] ?? TICKET_SHORT[ticket] ?? TICKET_LABEL[ticket]}</span>
    </>
  );
  const cls = `ticket ticket-${ticket} flex w-full min-w-0 flex-col items-center justify-center text-center ${compact ? 'min-h-[84px] px-1 py-2' : 'min-h-[104px] p-3'} ${disabled || count === 0 ? 'opacity-45' : ''}`;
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
  return <span role="img" className={`inline-block h-2 w-2 rounded-full ${on ? 'bg-ferry' : 'bg-bus'}`} aria-label={on ? 'connected' : 'disconnected'} />;
}

export function Spinner() {
  return <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-slate/40 border-t-brass" />;
}
