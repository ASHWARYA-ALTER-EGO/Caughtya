import { Icon } from './icons';
import { TICKET_ICON, TICKET_LABEL } from '../lib/format';
import type { Ticket } from '@sy/shared';

/** A tiny running list of the tickets Mr. X has used so far (newest last). Everyone is allowed to see these. */
export function TicketTrail({ log, max = 8, className = '' }: { log: Array<{ round: number; ticket: Ticket }>; max?: number; className?: string }) {
  if (!log.length) return null;
  const shown = log.slice(-max);
  return (
    <div className={`flex items-center gap-0.5 ${className}`} aria-label={`Mr. X tickets so far: ${log.map((e) => TICKET_LABEL[e.ticket]).join(', ')}`} title="Tickets Mr. X has used">
      {log.length > shown.length && <span className="px-0.5 text-[10px] font-bold opacity-60">…</span>}
      {shown.map((e) => (
        <span key={e.round} title={`Round ${e.round}: ${TICKET_LABEL[e.ticket]}`} className="grid h-5 w-5 place-items-center rounded-[4px] border border-current/30 bg-black/25">
          <Icon name={TICKET_ICON[e.ticket]} size={12} />
        </span>
      ))}
    </div>
  );
}
