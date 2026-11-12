import { useEffect, useRef, useState } from 'react';
import { motion, useAnimationControls } from 'framer-motion';
import type { PlayerPublic } from '@sy/shared';
import { DETECTIVE_COLORS } from '../lib/format';
import { sfx } from '../lib/sound';
import { Glyph, Icon, type IconName } from './icons';

/** Spin-the-wheel role picker: lands on one player who becomes Mr. X, everyone else a detective. */
export function Wheel({ players, onResult, onClose }: { players: PlayerPublic[]; onResult: (mrxId: string) => Promise<void>; onClose: () => void }) {
  const n = players.length;
  const controls = useAnimationControls();
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<PlayerPublic | null>(null);
  const tick = useRef<number | null>(null);
  const slice = 360 / n;
  const R = 160;

  useEffect(() => () => { if (tick.current) window.clearInterval(tick.current); }, []);

  const spin = async () => {
    if (spinning || n < 2) return;
    setSpinning(true);
    setWinner(null);
    const idx = Math.floor(Math.random() * n);
    const target = 360 * 6 + (360 - (idx + 0.5) * slice) + (Math.random() - 0.5) * slice * 0.6;
    tick.current = window.setInterval(() => sfx.move(), 110);
    await controls.start({ rotate: target, transition: { duration: 5.2, ease: [0.12, 0.8, 0.18, 1] } });
    if (tick.current) window.clearInterval(tick.current);
    const w = players[idx];
    setWinner(w);
    sfx.reveal();
    setSpinning(false);
    await onResult(w.id);
  };

  const arc = (i: number) => {
    const a0 = ((i * slice - 90) * Math.PI) / 180;
    const a1 = (((i + 1) * slice - 90) * Math.PI) / 180;
    return `M 0 0 L ${R * Math.cos(a0)} ${R * Math.sin(a0)} A ${R} ${R} 0 ${slice > 180 ? 1 : 0} 1 ${R * Math.cos(a1)} ${R * Math.sin(a1)} Z`;
  };
  const labelPos = (i: number) => {
    const a = (((i + 0.5) * slice - 90) * Math.PI) / 180;
    return { x: R * 0.64 * Math.cos(a), y: R * 0.64 * Math.sin(a), rot: (i + 0.5) * slice };
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-40 flex items-center justify-center bg-forest-2/90 p-6">
      <motion.div initial={{ scale: 0.92, y: 12 }} animate={{ scale: 1, y: 0 }} className="panel flex max-w-3xl flex-col items-center p-8 text-center">
        <div className="eyebrow">Who will be Mr. X?</div>
        <h2 className="display mt-1 text-3xl text-forest">Spin the wheel</h2>
        <div className="relative mt-6">
          <svg className="absolute left-1/2 top-[-10px] z-10 -translate-x-1/2" width="28" height="22" viewBox="0 0 28 22" aria-hidden>
            <path d="M2 2h24L14 20z" fill="#263c32" stroke="#b69a62" strokeWidth="2" />
          </svg>
          <motion.svg animate={controls} initial={{ rotate: 0 }} width={2 * R + 24} height={2 * R + 24} viewBox={`${-R - 12} ${-R - 12} ${2 * R + 24} ${2 * R + 24}`} style={{ originX: '50%', originY: '50%' }}>
            <circle r={R + 10} fill="#263c32" stroke="#b69a62" strokeWidth={4} />
            {players.map((p, i) => (
              <g key={p.id}>
                <path d={arc(i)} fill={DETECTIVE_COLORS[i % DETECTIVE_COLORS.length]} stroke="#263c32" strokeWidth={3} />
                <g transform={`translate(${labelPos(i).x} ${labelPos(i).y}) rotate(${labelPos(i).rot})`}>
                  <Glyph name={p.avatar as IconName} x={0} y={-12} size={22} color="#f3eedc" strokeWidth={2} />
                  <text textAnchor="middle" fontSize={n > 8 ? 10 : 13} fontWeight={700} fill="#f3eedc" y={14}>
                    {p.name.slice(0, 12)}
                  </text>
                </g>
              </g>
            ))}
            <circle r={28} fill="#1b1b1b" stroke="#b69a62" strokeWidth={3} />
            <Glyph name="mrx" x={0} y={0} size={34} color="#b69a62" strokeWidth={2.2} />
          </motion.svg>
        </div>
        {winner && (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-5">
            <div className="display flex items-center justify-center gap-3 text-4xl text-forest">
              <Icon name="mrx" size={34} className="text-brass" /> {winner.name} is Mr. X
            </div>
            <div className="mt-1 text-sm text-slate">Everyone else is a detective. Check your phones.</div>
          </motion.div>
        )}
        <div className="mt-6 flex gap-2">
          {!winner ? (
            <button className="btn btn-brass text-base" disabled={spinning || n < 2} onClick={spin}>
              <Icon name="wheel" /> {spinning ? 'Spinning' : 'Spin'}
            </button>
          ) : (
            <button className="btn btn-primary text-base" onClick={onClose}>
              <Icon name="confirm" /> Continue to the game
            </button>
          )}
          {!spinning && !winner && (
            <button className="btn btn-outline" onClick={onClose}>
              Cancel
            </button>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
