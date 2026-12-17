import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { haptic, hapticPulse } from '../lib/haptics';

/**
 * Scroll all the way to the bottom of the home page and keep going: a faint tick at first, then stronger and
 * stronger buzzes, and at the very end the secret opens. Nothing on the page explains it.
 */
export function ScrollEgg() {
  const nav = useNavigate();
  const ref = useRef<HTMLDivElement>(null);
  const [p, setP] = useState(0);
  const lastStep = useRef(0);
  const done = useRef(false);
  useEffect(() => {
    const onScroll = () => {
      const el = ref.current;
      if (!el || done.current) return;
      const top = el.getBoundingClientRect().top + window.scrollY;
      const h = el.offsetHeight;
      const v = Math.max(0, Math.min(1, (window.scrollY + window.innerHeight - top - 40) / (h - 40)));
      setP(v);
      const step = Math.floor(v * 14);
      if (step > lastStep.current) {
        hapticPulse(Math.pow(step / 14, 1.4));
        lastStep.current = step;
      } else if (step < lastStep.current) lastStep.current = step;
      if (v >= 0.995 && !done.current) {
        done.current = true;
        haptic('win');
        window.setTimeout(() => nav('/about?found=1'), 700);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [nav]);
  return (
    <div ref={ref} className="egg-zone" aria-hidden>
      <div className="egg-rings" style={{ opacity: Math.min(1, p * 1.3) }}>
        {[0, 1, 2].map((i) => (
          <span key={i} style={{ transform: `scale(${0.4 + p * (0.8 + i * 0.35)})`, opacity: 0.55 - i * 0.14 }} />
        ))}
        <motion.b animate={{ scale: 0.6 + p * 0.7, rotate: p > 0.9 ? [0, -8, 8, 0] : 0 }} transition={{ type: 'spring', stiffness: 160, damping: 14 }}>
          🥚
        </motion.b>
      </div>
    </div>
  );
}
