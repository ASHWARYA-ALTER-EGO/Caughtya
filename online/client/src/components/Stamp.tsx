import type { Ticket, Transport } from '@sy/shared';
import { Icon, type IconName } from './icons';

type Look = { icon: IconName; from: string; to: string; ink: string; ring: string };

const LOOK: Record<string, Look> = {
  taxi: { icon: 'taxi', from: '#efd27a', to: '#d9b443', ink: '#2a2005', ring: '#f6e7b8' },
  bus: { icon: 'bus', from: '#5bb37e', to: '#2f7d4f', ink: '#06170d', ring: '#bfe3cc' },
  underground: { icon: 'underground', from: '#7aa5ee', to: '#3f6fc9', ink: '#ffffff', ring: '#cddcf6' },
  ferry: { icon: 'ferry', from: '#f4eee0', to: '#d8cdb3', ink: '#0c1220', ring: '#ffffff' },
  black: { icon: 'black', from: '#3b3f44', to: '#0d0f11', ink: '#f2f2f2', ring: '#8b9096' },
  double: { icon: 'double', from: '#f4eee0', to: '#c9bfa6', ink: '#0c1220', ring: '#ffffff' },
};

/**
 * A ticket badge: a rounded, softly lit tile with the transport's own colour and a crisp icon.
 * It is drawn rather than loaded, so it stays sharp at any size and never gets cropped.
 */
export function Stamp({ kind, size = 30, className = '' }: { kind: Ticket | Transport; size?: number; className?: string }) {
  const l = LOOK[kind] ?? LOOK.taxi;
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: Math.max(6, size * 0.28),
        color: l.ink,
        background: `linear-gradient(160deg, ${l.from}, ${l.to})`,
        boxShadow: `inset 0 0 0 ${Math.max(1, size * 0.045)}px ${l.ring}55, inset 0 ${size * 0.06}px 0 rgb(255 255 255 / 0.35), 0 ${size * 0.08}px ${size * 0.18}px rgb(0 0 0 / 0.35)`,
      }}
    >
      <Icon name={l.icon} size={Math.round(size * 0.6)} strokeWidth={2.1} />
    </span>
  );
}

export const TICKET_SHORT: Record<string, string> = { taxi: 'Taxi', bus: 'Bus', underground: 'Tube', black: 'Black', double: 'Double' };
