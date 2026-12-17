import { useEffect, useRef, useState } from 'react';
import { animate, motion, useAnimationControls, useMotionValue } from 'framer-motion';
import type { PlayerPublic } from '@sy/shared';
import { sfx } from '../lib/sound';
import { haptic } from '../lib/haptics';
import { Glyph, Icon, type IconName } from './icons';

/** Segment colours with the ink that reads on each. */
const SEGMENTS: Array<[string, string]> = [
  ['#ffe500', '#11100f'],
  ['#ff287f', '#11100f'],
  ['#00503a', '#fff9ed'],
  ['#1e6cff', '#fff9ed'],
  ['#ff8a00', '#11100f'],
  ['#fff9ed', '#11100f'],
  ['#7b3fe4', '#fff9ed'],
  ['#14b8a6', '#11100f'],
];

/** Spin-the-wheel role picker: a game-show wheel that lands on the player who becomes Mr. X. */
export function Wheel({ players, onResult, onClose }: { players: PlayerPublic[]; onResult: (mrxId: string) => Promise<void>; onClose: () => void }) {
  const n = players.length;
  const rotate = useMotionValue(0);
  const pointer = useAnimationControls();
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<{ p: PlayerPublic; i: number } | null>(null);
  const lastSeg = useRef(0);
  const stopRef = useRef<(() => void) | null>(null);
  const slice = 360 / n;
  const R = 180;

  useEffect(() => () => stopRef.current?.(), []);

  const spin = async () => {
    if (spinning || n < 2) return;
    haptic('confirm');
    setSpinning(true);
    setWinner(null);
    const idx = Math.floor(Math.random() * n);
    const start = rotate.get() % 360;
    rotate.set(start);
    const target = start + 360 * 7 + (360 - ((idx + 0.5) * slice) - start % 360) + (Math.random() - 0.5) * slice * 0.6;
    lastSeg.current = Math.floor(start / slice);
    await new Promise<void>((resolve) => {
      const ctl = animate(rotate, target, {
        duration: 6,
        ease: [0.1, 0.75, 0.15, 1],
        onUpdate: (v) => {
          // Every time a peg passes the pointer: a click, a buzz and a flick of the pointer. They slow down with the wheel.
          const seg = Math.floor(v / slice);
          if (seg !== lastSeg.current) {
            lastSeg.current = seg;
            sfx.move();
            haptic('tick');
            void pointer.start({ rotate: [-22, 0], transition: { duration: 0.18, ease: 'easeOut' } });
          }
        },
        onComplete: resolve,
      });
      stopRef.current = () => ctl.stop();
    });
    const w = players[idx];
    setWinner({ p: w, i: idx });
    sfx.reveal();
    haptic('turn');
    setSpinning(false);
    await onResult(w.id);
  };

  const arc = (i: number) => {
    const a0 = ((i * slice - 90) * Math.PI) / 180;
    const a1 = (((i + 1) * slice - 90) * Math.PI) / 180;
    return `M 0 0 L ${R * Math.cos(a0)} ${R * Math.sin(a0)} A ${R} ${R} 0 ${slice > 180 ? 1 : 0} 1 ${R * Math.cos(a1)} ${R * Math.sin(a1)} Z`;
  };
  const bulbCount = Math.max(16, n * 3);
  const bulbs = Array.from({ length: bulbCount }, (_, i) => {
    const a = ((i / bulbCount) * 360 * Math.PI) / 180;
    return { x: (R + 17) * Math.cos(a), y: (R + 17) * Math.sin(a), odd: i % 2 === 1 };
  });

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="wheel-stage fixed inset-0 z-[80] flex items-center justify-center overflow-hidden p-4">
      <div className="wheel-rays" aria-hidden />
      <motion.div initial={{ scale: 0.85, y: 30, rotate: -2 }} animate={{ scale: 1, y: 0, rotate: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 20 }} className="wheel-card relative flex w-full max-w-[560px] flex-col items-center px-6 pb-7 pt-6 text-center">
        <span className="wheel-kicker">Who will be Mr. X?</span>
        <h2 className="wheel-title">Spin the wheel</h2>

        <div className={`wheel-wrap ${spinning ? 'is-spinning' : ''} ${winner ? 'is-done' : ''}`}>
          <motion.svg className="wheel-pointer" animate={pointer} width="54" height="62" viewBox="0 0 54 62" aria-hidden style={{ originX: '50%', originY: '18%' }}>
            <path d="M6 6h42L27 58z" fill="#ff287f" stroke="#11100f" strokeWidth="5" strokeLinejoin="round" />
            <circle cx="27" cy="16" r="6" fill="#fff9ed" stroke="#11100f" strokeWidth="3" />
          </motion.svg>

          <svg className="wheel-svg" viewBox={`${-R - 34} ${-R - 34} ${2 * R + 68} ${2 * R + 68}`} role="img" aria-label="Wheel of players">
            <circle r={R + 30} fill="#11100f" />
            <circle r={R + 26} fill="none" stroke="#ffe500" strokeWidth={3} />
            {bulbs.map((b, i) => (
              <circle key={i} cx={b.x} cy={b.y} r={5.5} className={`wheel-bulb ${b.odd ? 'odd' : ''}`} />
            ))}
            <motion.g style={{ rotate }}>
              {players.map((p, i) => {
                const [bg, ink] = SEGMENTS[i % SEGMENTS.length];
                const mid = (((i + 0.5) * slice - 90) * Math.PI) / 180;
                const lx = R * 0.62 * Math.cos(mid);
                const ly = R * 0.62 * Math.sin(mid);
                const won = winner?.i === i;
                return (
                  <g key={p.id} className={won ? 'wheel-win' : winner ? 'wheel-lose' : ''}>
                    <path d={arc(i)} fill={bg} stroke="#11100f" strokeWidth={4} strokeLinejoin="round" />
                    <g transform={`translate(${lx} ${ly}) rotate(${(i + 0.5) * slice})`}>
                      {p.photo ? (
                        <>
                          <clipPath id={`wheel-face-${p.id}`}>
                            <circle r={21} cy={-16} />
                          </clipPath>
                          <image href={p.photo} x={-21} y={-37} width={42} height={42} clipPath={`url(#wheel-face-${p.id})`} preserveAspectRatio="xMidYMid slice" />
                          <circle r={21} cy={-16} fill="none" stroke="#11100f" strokeWidth={3} />
                        </>
                      ) : (
                        <>
                          <circle r={17} cy={-14} fill="#fff9ed" stroke="#11100f" strokeWidth={3} />
                          <Glyph name={p.avatar as IconName} x={0} y={-14} size={20} color="#11100f" strokeWidth={2.2} />
                        </>
                      )}
                      <text textAnchor="middle" y={20} fontFamily="'Barlow Condensed', sans-serif" fontWeight={900} fontSize={n > 8 ? 13 : 17} fill={ink} style={{ textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        {p.name.slice(0, 11)}
                      </text>
                    </g>
                  </g>
                );
              })}
              {/* pegs on the rim */}
              {players.map((_, i) => {
                const a = ((i * slice - 90) * Math.PI) / 180;
                return <circle key={i} cx={(R - 6) * Math.cos(a)} cy={(R - 6) * Math.sin(a)} r={5} fill="#fff9ed" stroke="#11100f" strokeWidth={2.5} />;
              })}
            </motion.g>
            <circle r={R} fill="none" stroke="#11100f" strokeWidth={6} />
          </svg>

          <motion.button type="button" className="wheel-hub" onClick={spin} disabled={spinning || n < 2 || !!winner} whileTap={{ scale: 0.9 }} aria-label="Spin the wheel">
            <Icon name="mrx" size={30} />
            <span>{spinning ? '...' : 'Spin'}</span>
          </motion.button>
        </div>

        <div className="min-h-[92px]">
          {winner ? (
            <motion.div initial={{ opacity: 0, scale: 1.6, rotate: -8 }} animate={{ opacity: 1, scale: 1, rotate: -3 }} transition={{ type: 'spring', stiffness: 300, damping: 14 }} className="wheel-result">
              <small>Wanted</small>
              <b>{winner.p.name} is Mr. X</b>
              <span>Everyone else is a detective. Check your phones.</span>
            </motion.div>
          ) : (
            <p className="mt-4 text-base font-bold">{n < 2 ? 'Add at least two players first.' : 'Tap the middle or the big button. Nobody knows where it will stop.'}</p>
          )}
        </div>

        <div className="mt-3 flex w-full flex-wrap justify-center gap-3">
          {!winner ? (
            <button className="wheel-btn wheel-btn-go" disabled={spinning || n < 2} onClick={spin}>
              <Icon name="wheel" /> {spinning ? 'Spinning' : 'Spin the wheel'}
            </button>
          ) : (
            <button className="wheel-btn wheel-btn-go" onClick={onClose}>
              <Icon name="confirm" /> Continue to the game
            </button>
          )}
          {!spinning && !winner && (
            <button className="wheel-btn" onClick={onClose}>
              Cancel
            </button>
          )}
        </div>
        {winner && <Confetti />}
      </motion.div>
    </motion.div>
  );
}

function Confetti() {
  const colors = ['#ffe500', '#ff287f', '#00503a', '#1e6cff', '#fff9ed'];
  return (
    <div className="wheel-confetti" aria-hidden>
      {Array.from({ length: 46 }, (_, i) => (
        <i key={i} style={{ left: `${(i * 37) % 100}%`, background: colors[i % colors.length], animationDelay: `${(i % 9) * 0.06}s`, ['--drift' as string]: `${((i * 53) % 120) - 60}px`, ['--spin' as string]: `${(i * 97) % 720}deg` }} />
      ))}
    </div>
  );
}
