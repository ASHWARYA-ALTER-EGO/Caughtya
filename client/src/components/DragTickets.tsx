import { useRef, useState } from 'react';
import type { Ticket } from '@sy/shared';
import { Stamp } from './Stamp';
import { haptic } from '../lib/haptics';

/**
 * Pick a ticket up with a finger and drop it on a glowing station. The drop picks the station and the ticket in one
 * move; the Confirm button then sends it. Tapping a station on the map still works exactly as before.
 */
export function DragTickets({ tickets, counts, onDrop }: { tickets: Ticket[]; counts: Partial<Record<Ticket, number>>; onDrop: (ticket: Ticket, x: number, y: number) => boolean }) {
  const [drag, setDrag] = useState<{ ticket: Ticket; x: number; y: number } | null>(null);
  const active = useRef<number | null>(null);

  const start = (t: Ticket) => (e: React.PointerEvent) => {
    active.current = e.pointerId;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* pointer already gone */
    }
    haptic('select');
    setDrag({ ticket: t, x: e.clientX, y: e.clientY });
  };
  const move = (e: React.PointerEvent) => {
    if (active.current !== e.pointerId) return;
    setDrag((d) => (d ? { ...d, x: e.clientX, y: e.clientY } : d));
  };
  const end = (e: React.PointerEvent) => {
    if (active.current !== e.pointerId) return;
    active.current = null;
    const d = drag;
    setDrag(null);
    if (d && !onDrop(d.ticket, e.clientX, e.clientY)) haptic('tap');
  };

  if (tickets.length === 0) return null;
  return (
    <div className="mt-2">
      <p className="mb-1 text-xs font-semibold text-slate">Or drag a ticket onto a glowing station</p>
      <div className="flex gap-2">
        {tickets.map((t) => (
          <div
            key={t}
            role="button"
            tabIndex={0}
            aria-label={`Drag the ${t} ticket onto a station`}
            className="flex min-h-[52px] min-w-[72px] cursor-grab select-none flex-col items-center justify-center gap-0.5 rounded-lg border-2 border-line-dark bg-night-3 px-3 py-1 active:cursor-grabbing"
            style={{ touchAction: 'none', opacity: drag?.ticket === t ? 0.5 : 1 }}
            onPointerDown={start(t)}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={() => {
              active.current = null;
              setDrag(null);
            }}
          >
            <Stamp kind={t} size={22} />
            <span className="text-[11px] font-extrabold uppercase">{t} x{counts[t] ?? 0}</span>
          </div>
        ))}
      </div>
      {drag && (
        <div className="pointer-events-none fixed z-[90]" style={{ left: drag.x, top: drag.y, transform: 'translate(-50%, -130%) scale(1.25) rotate(-6deg)', filter: 'drop-shadow(0 8px 10px rgba(0,0,0,0.5))' }}>
          <Stamp kind={drag.ticket} size={34} />
        </div>
      )}
    </div>
  );
}
