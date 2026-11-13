import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Icon } from './icons';
import { fun } from '../lib/fun';
import { haptic } from '../lib/haptics';
import { sfx } from '../lib/sound';

/**
 * "Who is Mr. X?" Each phone shows a face-down card. Hold it to see your secret role (nobody can peek unless you hold),
 * with a heartbeat of vibration while you do. Skippable.
 */
export function RoleReveal({ isX, detectiveNumber, color, rounds, onDone }: { isX: boolean; detectiveNumber: number; color: string; rounds: number; onDone: () => void }) {
  const [holding, setHolding] = useState(false);
  const [seen, setSeen] = useState(false);
  const beat = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (beat.current) clearInterval(beat.current);
    },
    [],
  );

  const press = () => {
    setHolding(true);
    if (!seen) {
      setSeen(true);
      sfx.role();
    }
    haptic('heartbeat');
    beat.current = window.setInterval(() => haptic('heartbeat'), 760);
  };
  const release = () => {
    setHolding(false);
    if (beat.current) clearInterval(beat.current);
    beat.current = null;
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[62] flex flex-col items-center justify-center bg-[radial-gradient(circle_at_50%_30%,var(--color-night-4),var(--color-night)_75%)] p-6 text-center">
      <div className="eyebrow">Secret role</div>
      <h2 className="display mt-1 text-3xl">Who is Mr. X?</h2>
      <p className="mt-1 max-w-xs text-sm text-slate">Make sure only you can see this screen. Press and hold the card to look. Let go to hide it again.</p>

      <motion.button
        type="button"
        data-sfx="none"
        className="relative mt-8 h-72 w-52 select-none rounded-2xl border-[3px] shadow-2xl"
        style={{ touchAction: 'none', borderColor: holding ? (isX ? '#d4b36f' : color) : 'var(--color-line-dark)', background: holding ? (isX ? '#0a0a0a' : 'var(--color-night-3)') : 'var(--color-night-2)' }}
        animate={{ rotateY: holding ? 0 : 8, scale: holding ? 1.04 : 1 }}
        transition={{ type: 'spring', stiffness: 220, damping: 18 }}
        onPointerDown={press}
        onPointerUp={release}
        onPointerLeave={release}
        onPointerCancel={release}
        onContextMenu={(e) => e.preventDefault()}
        aria-label="Press and hold to see your role"
      >
        {holding ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-4">
            {isX ? (
              <>
                <span className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-[#d4b36f] text-[#d4b36f]">
                  <Icon name="mrx" size={54} strokeWidth={1.6} />
                </span>
                <div className="display text-3xl text-[#f4efe0]">You are Mr. X</div>
                <div className="text-xs leading-snug text-[#cfc8ad]">Stay hidden for {rounds} rounds. The detectives only see where you were on reveal rounds.</div>
              </>
            ) : (
              <>
                <span className="flex h-24 w-24 items-center justify-center rounded-full text-4xl font-black text-white" style={{ background: color }}>
                  {detectiveNumber}
                </span>
                <div className="display text-3xl">Detective {detectiveNumber}</div>
                <div className="text-xs leading-snug text-slate">Hunt Mr. X across London. Land on his station before round {rounds} ends.</div>
              </>
            )}
          </div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-slate">
            <Icon name="eye" size={44} />
            <div className="display text-2xl text-ivory">{seen ? 'Hold again' : 'Hold to reveal'}</div>
            <div className="text-xs">Scotland Yard</div>
          </div>
        )}
      </motion.button>

      <div className="mt-8 flex w-full max-w-xs gap-2">
        <button className="btn btn-outline" onClick={onDone}>
          Skip
        </button>
        <button
          className="btn btn-primary flex-1"
          disabled={!seen}
          onClick={() => {
            fun.magic();
            onDone();
          }}
        >
          <Icon name="confirm" /> I know my role
        </button>
      </div>
    </motion.div>
  );
}
