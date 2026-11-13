import type { Ticket, Transport } from '@sy/shared';
import { Icon } from './icons';
import { TICKET_ICON } from '../lib/format';

const SRC: Partial<Record<Ticket | Transport, string>> = {
  taxi: '/pop/stamp-taxi.png',
  bus: '/pop/stamp-bus.png',
  underground: '/pop/stamp-train.png',
  ferry: '/pop/stamp-ferry.png',
};

/** A postage-stamp icon for a kind of transport. Black and double tickets get a dark stamp drawn in CSS. */
export function Stamp({ kind, size = 30, className = '' }: { kind: Ticket | Transport; size?: number; className?: string }) {
  const src = SRC[kind];
  if (src) return <img src={src} alt="" width={Math.round(size * 1.42)} height={size} draggable={false} className={`inline-block shrink-0 ${className}`} style={{ imageRendering: 'auto' }} />;
  const icon = TICKET_ICON[kind as Ticket] ?? 'ticket';
  return (
    <span className={`stamp-css inline-flex shrink-0 items-center justify-center ${className}`} style={{ width: Math.round(size * 1.42), height: size }}>
      <Icon name={icon} size={Math.round(size * 0.58)} />
    </span>
  );
}
