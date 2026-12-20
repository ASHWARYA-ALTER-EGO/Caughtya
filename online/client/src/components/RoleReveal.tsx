import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Icon } from './icons';
import { fun } from '../lib/fun';
import { haptic } from '../lib/haptics';
import { sfx } from '../lib/sound';

/** A slow sweep of stage light, so the card is lit like a prop on a set rather than pasted on a page. */
function Spotlight({ tint }: { tint: string }) {
  void tint;
  return (<div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(ellipse at 50% 45%, transparent 38%, rgba(0,0,0,0.55) 100%)' }} aria-hidden />);
}
function SpotlightOld({ tint }: { tint: string }) {
  return (
    <>
      <motion.div
        className="pointer-events-none absolute left-1/2 top-[-20%] h-[140%] w-[160%] -translate-x-1/2 opacity-60"
        style={{ background: `conic-gradient(from 180deg at 50% 0%, transparent 0deg, ${tint}33 12deg, transparent 26deg, transparent 154deg, ${tint}2a 168deg, transparent 182deg)`, transformOrigin: '50% 0%' }}
        animate={{ rotate: [-14, 14, -14] }}
        transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
        aria-hidden
      />
      <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(ellipse at 50% 45%, transparent 38%, rgba(0,0,0,0.65) 100%)' }} aria-hidden />
    </>
  );
}

/** Slow drifting haze behind the card. Mr. X gets a cold one; detectives get a warm one in their own colour. */
function Haze({ tint }: { tint: string }) {
  void tint;
  return null;
}
function HazeOld({ tint }: { tint: string }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {[0, 1, 2, 3, 4].map((i) => (
        <motion.span
          key={i}
          className="absolute rounded-full blur-3xl"
          style={{ left: `${10 + i * 19}%`, bottom: '-12%', width: 180 + (i % 3) * 60, height: 180 + (i % 3) * 60, background: tint, opacity: 0.16 }}
          animate={{ y: [0, -520 - i * 40], opacity: [0, 0.2, 0], scale: [0.8, 1.4] }}
          transition={{ duration: 7 + i * 1.3, repeat: Infinity, delay: i * 1.1, ease: 'easeOut' }}
        />
      ))}
    </div>
  );
}

/**
 * "Who is Mr. X?" Each phone shows a face-down card that drops onto the table. Hold it and it turns over to show
 * your secret role (nobody can peek unless you hold), with a heartbeat of vibration and light while you do.
 */
export function RoleReveal({ isX, detectiveNumber, color, rounds, others = [], onDone }: { isX: boolean; detectiveNumber: number; color: string; rounds: number; others?: string[]; onDone: () => void }) {
  const [pressed, setPressed] = useState(false);
  // A quick tap turns the card over and leaves it turned; holding shows it only while the finger is down.
  const [stuck, setStuck] = useState(false);
  const downAt = useRef(0);
  const holding = pressed || stuck;
  const [seen, setSeen] = useState(false);
  const beat = useRef<number | null>(null);
  const tint = isX ? '#d4b36f' : color;

  useEffect(
    () => () => {
      if (beat.current) clearInterval(beat.current);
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

  const press = () => {
    downAt.current = Date.now();
    if (stuck) {
      setStuck(false);
      haptic('tick');
      return;
    }
    setPressed(true);
    if (!seen) {
      setSeen(true);
      sfx.role();
    }
    fun.whoosh();
    haptic('heartbeat');
    beat.current = window.setInterval(() => haptic('heartbeat'), 760);
  };
  const release = () => {
    if (beat.current) clearInterval(beat.current);
    beat.current = null;
    if (!pressed) return;
    setPressed(false);
    if (Date.now() - downAt.current < 320) setStuck(true);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.04 }}
      className="role-overlay fixed inset-0 z-[62] flex flex-col items-center justify-center overflow-hidden p-6 text-center"
      style={{ backgroundColor: '#07160f', backgroundImage: 'radial-gradient(circle at 50% 30%, #19432f, #07160f 75%)' }}
    >
      <Spotlight tint={tint} />
      <Haze tint={tint} />

      <motion.div initial={{ opacity: 0, y: -14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.5 }} className="relative">
        <div className="eyebrow">Your secret role</div>
        <h2 className="display mt-1 text-4xl">Reveal your role</h2>
        <p className="mx-auto mt-1 max-w-xs text-sm text-slate">Tap the card to turn it over, or hold it to peek.</p>
      </motion.div>

      <div className="relative mt-8" style={{ perspective: 1100 }}>
        {/* The card falls in from above and settles with a small overshoot, like it was dealt. */}
        {/* The flat outer layer takes the touch and never moves, so the card turning over cannot make the finger "leave" it. */}
        <motion.div
          initial={{ y: -520, rotate: -9, opacity: 0 }}
          animate={{ y: 0, rotate: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 150, damping: 15, mass: 1.1, delay: 0.1 }}
          role="button"
          tabIndex={0}
          data-sfx="none"
          aria-label="Press and hold to see your role"
          style={{ touchAction: 'none', WebkitTouchCallout: 'none', userSelect: 'none', cursor: 'pointer' }}
          onPointerDown={(e) => {
            try {
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            } catch {
              /* older browsers */
            }
            if (!pressed) press();
          }}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
          onKeyDown={(e) => {
            if ((e.key === ' ' || e.key === 'Enter') && !holding) {
              e.preventDefault();
              press();
            }
          }}
          onKeyUp={release}
          onContextMenu={(e) => e.preventDefault()}
        >
          <motion.div
            className="pointer-events-none relative block h-80 w-56 select-none"
            style={{ transformStyle: 'preserve-3d' }}
            animate={{ rotateY: holding ? 180 : 0, scale: holding ? 1.06 : 1 }}
            transition={{ type: 'spring', stiffness: 170, damping: 17 }}
          >
            {/* The glow behind the card breathes in time with the heartbeat while it is held. */}
            <motion.span
              aria-hidden
              className="absolute -inset-5 rounded-[2rem] blur-2xl"
              style={{ background: tint }}
              animate={holding ? { opacity: [0.25, 0.6, 0.25], scale: [1, 1.07, 1] } : { opacity: 0.18, scale: 1 }}
              transition={holding ? { duration: 0.76, repeat: Infinity } : { duration: 0.4 }}
            />
            {/* Face down */}
            <span
              className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-2xl border-[3px] bg-night-2 shadow-2xl"
              style={{ backfaceVisibility: 'hidden', borderColor: 'var(--color-line-dark)', backgroundImage: 'repeating-linear-gradient(135deg, rgba(255,255,255,0.04) 0 10px, transparent 10px 20px)' }}
            >
              <span className="absolute inset-3 rounded-xl border border-dashed border-ivory/25" />
              <Icon name="eye" size={46} className="text-ivory/70" />
              <span className="display text-2xl text-ivory">{seen ? 'Hold again' : 'Hold to turn'}</span>
              <span className="text-xs font-bold uppercase tracking-[0.3em] text-slate">Caughtya</span>
            </span>
            {/* Face up */}
            <span
              className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-2xl border-[3px] px-5 shadow-2xl"
              style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)', borderColor: tint, background: isX ? 'linear-gradient(160deg,#171717,#050505)' : 'linear-gradient(160deg,var(--color-night-3),var(--color-night))' }}
            >
              {isX ? (
                <>
                  <span className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-[#d4b36f] text-[#d4b36f]">
                    <Icon name="mrx" size={54} strokeWidth={1.6} />
                  </span>
                  <span className="display text-3xl text-[#f4efe0]">You are Mr. X</span>
                  <span className="text-xs leading-snug text-[#cfc8ad]">Stay hidden for {rounds} rounds. The detectives only see where you were on reveal rounds.</span>
                  {others.length > 0 && <span className="text-xs font-bold text-[#f4efe0]">Hunting you: {others.join(', ')}</span>}
                </>
              ) : (
                <>
                  <span className="flex h-24 w-24 items-center justify-center rounded-full text-4xl font-black text-white shadow-[0_0_30px_-4px_currentColor]" style={{ background: color, color }}>
                    <span className="text-white">{detectiveNumber}</span>
                  </span>
                  <span className="display text-3xl">Detective {detectiveNumber}</span>
                  <span className="text-xs leading-snug text-slate">Hunt Mr. X across London. Land on his station before round {rounds} ends.</span>
                  {others.length > 0 && <span className="text-xs font-bold">Your team: {others.join(', ')}</span>}
                </>
              )}
            </span>
          </motion.div>
        </motion.div>
      </div>

      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }} className="relative mt-9 flex w-full max-w-xs gap-2">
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
