import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useAnimationControls } from 'framer-motion';
import { board } from '@sy/shared';
import { burst } from './Magic';
import { Avatar, Icon } from './icons';
import { fun } from '../lib/fun';
import { haptic } from '../lib/haptics';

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

/** The number on a reel: while it spins each new value slides through in a blur, and when it lands it thumps. */
function Reel({ value, locked, secret }: { value: number; locked: boolean; secret?: boolean }) {
  return (
    <motion.div
      className={`display relative flex min-w-[6rem] items-center justify-center overflow-hidden rounded-lg border-2 px-3 py-1 text-4xl tabular-nums ${locked ? 'border-brass bg-brass/20 text-brass-2' : 'border-line-dark bg-night text-ivory/70'}`}
      animate={locked ? { scale: [1.35, 0.92, 1], rotate: [-3, 2, 0] } : { scale: 1 }}
      transition={{ duration: 0.5, ease: [0.2, 0.9, 0.3, 1.2] }}
    >
      {locked ? (
        <>
          {secret ? '?' : value}
          {/* A ring of light goes out from the number the instant it locks. */}
          <motion.span
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-lg border-2 border-brass"
            initial={{ opacity: 0.9, scale: 1 }}
            animate={{ opacity: 0, scale: 1.9 }}
            transition={{ duration: 0.7, ease: 'easeOut' }}
          />
        </>
      ) : (
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={value} initial={{ y: -22, opacity: 0, filter: 'blur(3px)' }} animate={{ y: 0, opacity: 1, filter: 'blur(1px)' }} exit={{ y: 22, opacity: 0 }} transition={{ duration: 0.07 }}>
            {value}
          </motion.span>
        </AnimatePresence>
      )}
    </motion.div>
  );
}

/** Slot-machine reels that land one by one on each player's randomly assigned starting station. */
export function StartDraw({ items, title, subtitle, privateNote, onDone }: { items: DrawItem[]; title: string; subtitle: string; privateNote?: string; onDone: () => void }) {
  const [locked, setLocked] = useState(0);
  const [shown, setShown] = useState<number[]>(() => items.map(() => IDS[0]));
  const shake = useAnimationControls();
  const refs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    const roll = window.setInterval(() => {
      setShown(items.map(() => IDS[(Math.random() * IDS.length) | 0]));
      fun.reel();
    }, 90);
    return () => window.clearInterval(roll);
  }, [items]);

  useEffect(() => {
    if (locked >= items.length) {
      fun.fanfare();
      haptic('success');
      return;
    }
    const t = window.setTimeout(() => {
      const el = refs.current[locked];
      if (el) {
        const r = el.getBoundingClientRect();
        burst(r.left + r.width / 2, r.top + r.height / 2, 30, 1.4);
      }
      fun.lock();
      haptic('confirm');
      void shake.start({ x: [0, -6, 6, -3, 0], transition: { duration: 0.32 } });
      setLocked((l) => l + 1);
    }, locked === 0 ? 1300 : 850);
    return () => clearTimeout(t);
  }, [locked, items.length, shake]);

  const done = locked >= items.length;
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="role-overlay fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto p-5"
      style={{ backgroundColor: '#07160f', backgroundImage: 'radial-gradient(circle at 50% 30%, #19432f, #07160f 70%)' }}
    >
      {/* A slow pool of light behind the reels; it flares when the last one lands. */}
      <motion.div
        aria-hidden
        className="pointer-events-none fixed left-1/2 top-[38%] h-[70vmin] w-[70vmin] -translate-x-1/2 -translate-y-1/2 rounded-full bg-brass blur-3xl"
        animate={{ opacity: done ? [0.28, 0.1] : 0.09, scale: done ? [0.8, 1.25] : [1, 1.08, 1] }}
        transition={done ? { duration: 1.1 } : { duration: 4, repeat: Infinity }}
      />
      <motion.div animate={shake} className="relative w-full max-w-xl text-center">
        <motion.div initial={{ scale: 0.92, y: 18, opacity: 0 }} animate={{ scale: 1, y: 0, opacity: 1 }} transition={{ duration: 0.5, ease: 'easeOut' }}>
        <div className="eyebrow">{subtitle}</div>
        <h2 className="display magic-text mt-1 text-4xl">{title}</h2>
        <div className="mt-6 flex flex-col gap-3">
          {items.map((it, i) => (
            <motion.div
              key={it.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              initial={{ opacity: 0, x: -40 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.15 + i * 0.1, type: 'spring', stiffness: 260, damping: 24 }}
              className={`panel-dark flex items-center gap-4 px-4 py-3 transition-shadow ${i < locked ? 'shadow-[0_0_28px_-6px_var(--color-brass)] ring-2 ring-brass/70' : ''}`}
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full" style={{ background: it.color }}>
                <Avatar id={it.avatar ?? 'hat'} size={26} tone="brass" />
              </span>
              <div className="min-w-0 flex-1 text-left">
                <div className="truncate text-lg font-semibold text-ivory">{it.label}</div>
                <div className="text-xs text-slate">{i < locked ? (it.secret ? 'Drawn in secret' : 'Starting station locked') : 'Drawing a random station'}</div>
              </div>
              <Reel value={i < locked ? it.station : shown[i]} locked={i < locked} secret={it.secret} />
            </motion.div>
          ))}
        </div>
        {privateNote && done && (
          <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-4 flex items-center justify-center gap-2 text-sm text-ferry">
            <Icon name="eye" size={16} /> {privateNote}
          </motion.p>
        )}
        <motion.button
          className="btn btn-primary mt-6 text-base"
          disabled={!done}
          animate={done ? { scale: [1, 1.08, 1] } : { scale: 1 }}
          transition={{ duration: 0.6 }}
          whileTap={{ scale: 0.96 }}
          onClick={onDone}
        >
          <Icon name="confirm" /> {done ? 'Begin the chase' : 'Drawing'}
        </motion.button>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
