import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { board } from '@sy/shared';
import { burst } from './Magic';
import { Avatar, Icon } from './icons';
import { fun } from '../lib/fun';

export interface DrawItem {
  id: string;
  label: string;
  avatar?: string;
  color: string;
  station: number;
  /** Rolled but never revealed (Mr. X on the shared screen). */
  secret?: boolean;
}

const IDS = [...board.stations.keys()];

/** Slot-machine reels that land one by one on each player's randomly assigned starting station. */
export function StartDraw({ items, title, subtitle, privateNote, onDone }: { items: DrawItem[]; title: string; subtitle: string; privateNote?: string; onDone: () => void }) {
  const [locked, setLocked] = useState(0);
  const [shown, setShown] = useState<number[]>(() => items.map(() => IDS[0]));
  const refs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    const roll = window.setInterval(() => {
      setShown(items.map(() => IDS[(Math.random() * IDS.length) | 0]));
      fun.reel();
    }, 70);
    return () => window.clearInterval(roll);
  }, [items]);

  useEffect(() => {
    if (locked >= items.length) {
      fun.fanfare();
      return;
    }
    const t = window.setTimeout(() => {
      const el = refs.current[locked];
      if (el) {
        const r = el.getBoundingClientRect();
        burst(r.left + r.width / 2, r.top + r.height / 2, 30, 1.4);
      }
      fun.lock();
      setLocked((l) => l + 1);
    }, locked === 0 ? 1100 : 750);
    return () => clearTimeout(t);
  }, [locked, items.length]);

  const done = locked >= items.length;
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-[radial-gradient(circle_at_50%_30%,var(--color-night-4),var(--color-night)_70%)] p-5">
      <motion.div initial={{ scale: 0.9, y: 18 }} animate={{ scale: 1, y: 0 }} className="w-full max-w-xl text-center">
        <div className="eyebrow">{subtitle}</div>
        <h2 className="display mt-1 text-4xl md:text-5xl"><span className="magic-text">{title}</span></h2>
        <div className="mt-6 flex flex-col gap-3">
          {items.map((it, i) => (
            <div key={it.id} ref={(el) => { refs.current[i] = el; }} className={`panel-dark flex items-center gap-4 px-4 py-3 ${i < locked ? 'ring-2 ring-brass/70' : ''}`}>
              <span className="flex h-11 w-11 items-center justify-center rounded-full" style={{ background: it.color }}>
                <Avatar id={it.avatar ?? 'hat'} size={26} tone="brass" />
              </span>
              <div className="min-w-0 flex-1 text-left">
                <div className="truncate text-lg font-semibold text-ivory">{it.label}</div>
                <div className="text-xs text-slate">{i < locked ? (it.secret ? 'Drawn in secret' : 'Starting station locked') : 'Drawing a random station'}</div>
              </div>
              <div className={`display min-w-[5.5rem] rounded-lg border px-3 py-1 text-4xl tabular-nums ${i < locked ? 'border-brass bg-brass/15 text-brass-2' : 'border-line-dark bg-night text-ivory/70'}`}>{i < locked ? (it.secret ? '?' : it.station) : shown[i]}</div>
            </div>
          ))}
        </div>
        {privateNote && done && (
          <p className="mt-4 flex items-center justify-center gap-2 text-sm font-semibold text-slate">
            <Icon name="eye" size={16} /> {privateNote}
          </p>
        )}
        <button className="btn btn-primary mt-6 !min-h-[56px] !px-8 text-lg" disabled={!done} onClick={onDone}>
          <Icon name="confirm" /> {done ? 'Begin the chase' : 'Drawing'}
        </button>
      </motion.div>
    </motion.div>
  );
}
