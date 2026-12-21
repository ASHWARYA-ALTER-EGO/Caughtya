import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Icon } from './icons';
import { fun } from '../lib/fun';
import { haptic } from '../lib/haptics';
import { sfx } from '../lib/sound';

/** Gold dust drifting up behind the card. Few, slow and soft: it lights the scene without competing with the card. */
function Dust({ tint }: { tint: string }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {Array.from({ length: 14 }, (_, i) => (
        <motion.span
          key={i}
          className="absolute rounded-full"
          style={{ left: `${(i * 37) % 100}%`, bottom: '-4%', width: 3 + (i % 3), height: 3 + (i % 3), background: tint, opacity: 0 }}
          animate={{ y: [0, -760 - (i % 5) * 60], opacity: [0, 0.55, 0] }}
          transition={{ duration: 7 + (i % 6), repeat: Infinity, delay: (i * 0.7) % 6, ease: 'easeOut' }}
        />
      ))}
    </div>
  );
}

const SHOW_MS = 7000;

/**
 * "Who is Mr. X?" A sealed card is dealt onto the table. Tap it to turn it over and read your secret role; tap it again to
 * hide it. It also hides itself after a few seconds, so a glance from the next seat never shows the answer.
 * One plain tap handler does all of it, so there is no hold to lose and nothing to get stuck.
 */
export function RoleReveal({ isX, detectiveNumber, color, rounds, others = [], onDone }: { isX: boolean; detectiveNumber: number; color: string; rounds: number; others?: string[]; onDone: () => void }) {
  const [shown, setShown] = useState(false);
  const [seen, setSeen] = useState(false);
  const timer = useRef<number | null>(null);
  const tint = isX ? '#d4b36f' : color;

  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );
  // The card lands with a thud, so the moment is announced before anybody touches anything.
  useEffect(() => {
    const t = setTimeout(() => {
      fun.lock();
      haptic('tap');
    }, 380);
    return () => clearTimeout(t);
  }, []);

  const flip = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    if (shown) {
      setShown(false);
      fun.whoosh();
      haptic('tick');
      return;
    }
    setShown(true);
    fun.whoosh();
    haptic('reveal');
    if (!seen) {
      setSeen(true);
      sfx.role();
    }
    timer.current = window.setTimeout(() => {
      setShown(false);
      timer.current = null;
    }, SHOW_MS);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.04 }}
      className="role-overlay fixed inset-0 z-[62] flex flex-col items-center justify-center overflow-hidden p-6 text-center"
      style={{ backgroundColor: '#07160f', backgroundImage: `radial-gradient(circle at 50% 34%, ${isX ? '#1d3a2c' : '#19432f'}, #07160f 72%)` }}
    >
      <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(ellipse at 50% 45%, transparent 36%, rgba(0,0,0,0.6) 100%)' }} aria-hidden />
      <Dust tint={tint} />

      <motion.div initial={{ opacity: 0, y: -14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.5 }} className="relative">
        <div className="eyebrow">Your secret role</div>
        <h2 className="display mt-1 text-4xl">Turn the card over</h2>
        <p className="mx-auto mt-1 max-w-xs text-sm text-slate">Tap it to see who you are. Tap again to hide it. Keep your screen to yourself.</p>
      </motion.div>

      <div className="relative mt-8" style={{ perspective: 1200 }}>
        <motion.button
          type="button"
          initial={{ y: -520, rotate: -9, opacity: 0 }}
          animate={{ y: 0, rotate: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 150, damping: 15, mass: 1.1, delay: 0.1 }}
          data-sfx="none"
          data-haptic="none"
          data-shown={shown}
          onClick={flip}
          className="role-card-btn"
        >
          <motion.span
            className="role-card"
            style={{ transformStyle: 'preserve-3d' }}
            animate={{ rotateY: shown ? 180 : 0, y: shown ? -6 : 0 }}
            transition={{ type: 'spring', stiffness: 130, damping: 16 }}
          >
            <span className="role-glow" aria-hidden style={{ background: tint, opacity: shown ? 0.5 : 0.2 }} />
            {/* Back of the card */}
            <span className="role-face role-back" aria-hidden={shown}>
              <span className="role-lattice" aria-hidden />
              <span className="role-frame" aria-hidden />
              <span className="role-seal">
                <Icon name="eye" size={40} />
              </span>
              <span className="display text-2xl text-ivory">{seen ? 'Tap to look again' : 'Tap to turn over'}</span>
              <span className="text-xs font-bold tracking-[0.3em] text-slate">CAUGHTYA</span>
              <span className="role-sheen" aria-hidden />
            </span>
            {/* Front of the card */}
            <span className="role-face role-front" aria-hidden={!shown} style={{ borderColor: tint, background: isX ? 'linear-gradient(165deg,#1a1a17,#060606 70%)' : 'linear-gradient(165deg,#fbf6e6,#e9e0c4)', color: isX ? '#f4efe0' : '#12201a' }}>
              <span className="role-frame" aria-hidden style={{ borderColor: `${tint}88` }} />
              {isX ? (
                <>
                  <span className="role-medal" style={{ borderColor: tint, color: tint }}>
                    <Icon name="mrx" size={54} strokeWidth={1.6} />
                  </span>
                  <span className="display text-3xl">You are Mr. X</span>
                  <span className="text-xs leading-snug opacity-80">Stay hidden for {rounds} rounds. The detectives only see where you were on reveal rounds.</span>
                  {others.length > 0 && <span className="text-xs font-bold">Hunting you: {others.join(', ')}</span>}
                </>
              ) : (
                <>
                  <span className="role-medal text-4xl font-black text-white" style={{ background: color, borderColor: color }}>
                    {detectiveNumber}
                  </span>
                  <span className="display text-3xl">Detective {detectiveNumber}</span>
                  <span className="text-xs leading-snug opacity-75">Find Mr. X and land on his station before round {rounds} ends.</span>
                  {others.length > 0 && <span className="text-xs font-bold">Your team: {others.join(', ')}</span>}
                </>
              )}
              <span className="role-stamp" style={{ color: tint, borderColor: tint }}>Eyes only</span>
              <span className="role-sheen" aria-hidden />
            </span>
          </motion.span>
        </motion.button>
        <span className="sr-only" role="status">{shown ? (isX ? 'You are Mr. X.' : `You are Detective ${detectiveNumber}.`) : ''}</span>
        {/* A thin bar runs down while the role is showing, so you know it is about to hide itself. */}
        <div className="role-timer" aria-hidden>
          {shown && <motion.span key="t" initial={{ scaleX: 1 }} animate={{ scaleX: 0 }} transition={{ duration: SHOW_MS / 1000, ease: 'linear' }} style={{ background: tint }} />}
        </div>
      </div>

      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }} className="relative mt-8 flex w-full max-w-xs gap-2">
        <button className="btn btn-outline" onClick={onDone}>
          Skip
        </button>
        <motion.button
          className="btn btn-primary flex-1"
          disabled={!seen}
          animate={seen ? { scale: [1, 1.04, 1] } : { scale: 1 }}
          transition={{ duration: 0.6, delay: 0.3 }}
          onClick={() => {
            fun.magic();
            onDone();
          }}
        >
          <Icon name="confirm" /> I know my role
        </motion.button>
      </motion.div>
    </motion.div>
  );
}
