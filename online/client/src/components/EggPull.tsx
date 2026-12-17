import { useRef } from 'react';
import { animate, motion, useMotionValue, useTransform } from 'framer-motion';
import { useNavigate } from 'react-router-dom';

const THRESHOLD = 150;

/**
 * The skyline can be pulled down. Each notch of the pull buzzes harder than the last, and if you pull all the
 * way something is waiting behind it. Nothing on the page says so: it is for people who like to poke around.
 */
export function EggPull() {
  const nav = useNavigate();
  const y = useMotionValue(0);
  const last = useRef(0);
  const reveal = useTransform(y, [0, 40, THRESHOLD], [0, 0.35, 1]);
  const scale = useTransform(y, [0, THRESHOLD], [0.7, 1.15]);
  const buzz = (v: number) => {
    const step = Math.floor(v / 18);
    if (step !== last.current && step > 0 && step > last.current) {
      const strength = Math.min(60, 6 + step * 6);
      try {
        navigator.vibrate?.(strength);
      } catch {
        /* no vibration on this device */
      }
    }
    last.current = step;
  };
  return (
    <div className="egg-pull" aria-hidden>
      <motion.div className="egg-behind" style={{ opacity: reveal }}>
        <motion.span style={{ scale }}>🥚</motion.span>
        <small>keep pulling</small>
      </motion.div>
      <motion.div
        className="egg-skyline"
        drag="y"
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.9 }}
        style={{ y, touchAction: 'pan-x' }}
        onDrag={(_, i) => buzz(Math.max(0, i.offset.y))}
        onDragEnd={(_, i) => {
          last.current = 0;
          if (i.offset.y > THRESHOLD * 0.8) {
            try {
              navigator.vibrate?.([30, 40, 80, 40, 140]);
            } catch {
              /* ignore */
            }
            nav('/about?found=1');
          } else void animate(y, 0, { type: 'spring', stiffness: 300, damping: 22 });
        }}
      >
        <img src="/art/skyline.webp" alt="" draggable={false} />
      </motion.div>
    </div>
  );
}
