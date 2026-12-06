import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { board, type PlayerPublic, type PublicGameState, type Ticket } from '@sy/shared';
import { Stamp } from './Stamp';
import { Board, type BoardHandle, type TokenSpec } from './Board';
import { Icon } from './icons';
import { detectiveColor, playerName } from '../lib/format';
import { fun, reactionSfx } from '../lib/fun';

/** Non-ferry step distance from one station to every other (detectives never use ferries). */
function walk(src: number): Map<number, number> {
  const d = new Map<number, number>([[src, 0]]);
  const q = [src];
  for (let i = 0; i < q.length; i++) {
    for (const n of board.neighbours(q[i])) {
      if (n.transport === 'ferry' || d.has(n.to)) continue;
      d.set(n.to, d.get(q[i])! + 1);
      q.push(n.to);
    }
  }
  return d;
}

/** Who is closest to a revealed station, and how many steps away they are. */
export function nearMiss(game: PublicGameState, players: PlayerPublic[], station: number): { name: string; steps: number } | null {
  const d = walk(station);
  let best: { name: string; steps: number } | null = null;
  for (const id of game.detectiveOrder) {
    const steps = d.get(game.detectives[id].station) ?? 99;
    if (steps <= 1 && (!best || steps < best.steps)) best = { name: playerName(players, id), steps };
  }
  return best;
}

const GOLD = '#ffd600';
const bars = 'pointer-events-none fixed inset-x-0 z-[45] bg-[#11100f]';
const HAZARD = 'repeating-linear-gradient(135deg, #ffd600 0 14px, #11100f 14px 28px)';

/** A solid ink band with hazard-stripe edges and a halftone texture: the readable stage for every title. */
function Plate({ children, delay = 0.2 }: { children: React.ReactNode; delay?: number }) {
  return (
    <motion.div initial={{ scaleY: 0, opacity: 0 }} animate={{ scaleY: 1, opacity: 1 }} exit={{ scaleY: 0, opacity: 0 }} transition={{ delay, duration: 0.4, ease: [0.2, 0.9, 0.2, 1] }} className="relative w-full overflow-hidden py-7 text-center" style={{ background: '#11100f' }}>
      <div className="pointer-events-none absolute inset-0 opacity-[0.12]" style={{ backgroundImage: 'radial-gradient(#fff 0.9px, transparent 1px)', backgroundSize: '7px 7px' }} />
      <motion.div initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: delay + 0.1, duration: 0.5 }} className="absolute inset-x-0 top-0 h-[12px]" style={{ background: HAZARD }} />
      <motion.div initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: delay + 0.1, duration: 0.5 }} className="absolute inset-x-0 bottom-0 h-[12px]" style={{ background: HAZARD }} />
      <div className="relative">{children}</div>
    </motion.div>
  );
}

/** Cinematic reveal: spotlight dim, letterbox, a solid title plate, a huge station badge and a close-call line. */
export function RevealBanner({ reveal, near }: { reveal: { station: number; round: number; since?: Ticket[] } | null; near: { name: string; steps: number } | null }) {
  return (
    <AnimatePresence>
      {reveal && (
        <>
          <motion.div key="dim" className="pointer-events-none fixed inset-0 z-[44]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }} style={{ background: 'radial-gradient(ellipse at 50% 46%, rgba(0,0,0,0.15) 0%, rgba(0,0,0,0.72) 62%, rgba(0,0,0,0.9) 100%)' }} />
          <motion.div key="top" className={`${bars} top-0`} initial={{ height: 0 }} animate={{ height: '11vh' }} exit={{ height: 0 }} transition={{ duration: 0.45, ease: 'easeOut' }} />
          <motion.div key="bot" className={`${bars} bottom-0`} initial={{ height: 0 }} animate={{ height: '11vh' }} exit={{ height: 0 }} transition={{ duration: 0.45, ease: 'easeOut' }} />
          <div key="stage" className="pointer-events-none fixed inset-x-0 top-1/2 z-[46] flex -translate-y-1/2 justify-center">
            <Plate>
              <motion.div initial={{ opacity: 0, letterSpacing: '0.6em' }} animate={{ opacity: 1, letterSpacing: '0.32em' }} transition={{ delay: 0.5, duration: 0.7 }} className="text-sm font-extrabold uppercase" style={{ color: GOLD }}>
                Round {reveal.round} · Reveal
              </motion.div>
              <div className="mt-1 flex items-center justify-center gap-6 md:gap-10">
                <motion.div initial={{ opacity: 0, x: -40 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.6, type: 'spring', stiffness: 160, damping: 16 }} className="display text-5xl text-white md:text-7xl" style={{ textShadow: '0 4px 24px rgba(0,0,0,0.9)' }}>
                  Mr. X was at
                </motion.div>
                <motion.div initial={{ scale: 3, opacity: 0, rotate: -8 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ delay: 0.85, type: 'spring', stiffness: 220, damping: 14 }} className="relative flex h-32 w-32 items-center justify-center rounded-full md:h-44 md:w-44" style={{ background: '#ffd600', border: '6px solid #11100f', boxShadow: '8px 8px 0 #fffaf0' }}>
                  <span className="display text-6xl text-[#1a1407] md:text-8xl">{reveal.station}</span>
                  <motion.span initial={{ scale: 1, opacity: 0.8 }} animate={{ scale: 1.9, opacity: 0 }} transition={{ delay: 1.1, duration: 1.4, repeat: 2 }} className="absolute inset-0 rounded-full" style={{ border: `4px solid ${GOLD}` }} />
                </motion.div>
              </div>
              {near ? (
                <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.2 }} className="mx-auto mt-3 inline-block px-5 py-2 text-xl font-black uppercase text-[#11100f]" style={{ background: '#ffd600', border: '3px solid #fffaf0', boxShadow: '5px 5px 0 #fffaf0' }}>
                  Close call: {near.name} {near.steps === 0 ? 'is standing right where he was' : 'is one step away'}
                </motion.div>
              ) : (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2 }} className="mt-2 text-base font-semibold text-white/85">
                  He has already moved on. His new station stays hidden.
                </motion.div>
              )}
              {reveal.since && reveal.since.length > 0 && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.6 }} className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <span className="text-sm font-extrabold uppercase tracking-widest text-white/80">Since he was last seen he used</span>
                  {reveal.since.map((tk, i) => (
                    <motion.span key={i} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 1.8 + i * 0.18, type: 'spring', stiffness: 300, damping: 16 }} className="flex items-center">
                      {i > 0 && <span className="mx-1 text-white/60">→</span>}
                      <Stamp kind={tk} size={36} />
                    </motion.span>
                  ))}
                </motion.div>
              )}
            </Plate>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}

/** Flashing blue and red edge lights, for the arrest. */
function PoliceLights() {
  return (
    <>
      <motion.div className="pointer-events-none absolute inset-y-0 left-0 w-[40%]" animate={{ opacity: [0.65, 0, 0.65] }} transition={{ duration: 0.9, repeat: Infinity }} style={{ background: 'linear-gradient(90deg, rgba(40,110,255,0.7), transparent)' }} />
      <motion.div className="pointer-events-none absolute inset-y-0 right-0 w-[40%]" animate={{ opacity: [0, 0.65, 0] }} transition={{ duration: 0.9, repeat: Infinity }} style={{ background: 'linear-gradient(270deg, rgba(255,60,50,0.7), transparent)' }} />
    </>
  );
}

/**
 * Full-screen finale before the recap: the camera goes to the last station, the final move plays in slow motion,
 * and the result lands on a solid plate with a sound. Skippable.
 */
export function Finale({ game, players, onDone }: { game: PublicGameState; players: PlayerPublic[]; onDone: () => void }) {
  const ref = useRef<BoardHandle>(null);
  const [moved, setMoved] = useState(false);
  const [title, setTitle] = useState(false);
  const final = game.mrx.finalStation ?? game.mrx.log.at(-1)?.station ?? 0;
  const lastMove = useMemo(() => [...game.events].reverse().find((e) => e.type === 'detective_moved'), [game.events]);
  const caught = game.winner === 'detectives' && lastMove?.type === 'detective_moved' && lastMove.to === final ? lastMove : null;
  const mrxName = playerName(players, game.mrxPlayerId);

  useEffect(() => {
    const t: number[] = [];
    t.push(window.setTimeout(() => ref.current?.focus(final, 0.95), 350));
    t.push(window.setTimeout(() => setMoved(true), 1700));
    t.push(
      window.setTimeout(
        () => {
          setTitle(true);
          reactionSfx(caught ? 'gotcha' : 'taunt');
          fun.fanfare();
        },
        caught ? 4200 : 2200,
      ),
    );
    t.push(window.setTimeout(onDone, caught ? 10500 : 8000));
    return () => t.forEach(clearTimeout);
  }, [final, caught, onDone]);

  const tokens: TokenSpec[] = game.detectiveOrder.map((id, i) => ({
    id,
    station: caught && caught.playerId === id && !moved ? caught.from : game.detectives[id].station,
    color: detectiveColor(game.detectiveOrder, id),
    label: String(i + 1),
    kind: 'detective',
    name: playerName(players, id),
  }));
  tokens.push({ id: 'mrx', station: final, color: '#1b1b1b', label: 'X', kind: 'mrx', name: mrxName, callout: mrxName });
  const trail = game.mrx.log.map((e) => e.station!).filter((s) => typeof s === 'number');

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[46] bg-black">
      <Board ref={ref} tokens={tokens} trail={trail} highlight={final} moveDuration={caught ? 2.4 : 0.6} cover className="h-full w-full" />
      {/* spotlight: the map stays visible in the middle and falls away to black at the edges */}
      <div className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(ellipse at 50% 50%, rgba(0,0,0,${title ? 0.35 : 0.05}) 0%, rgba(0,0,0,${title ? 0.78 : 0.7}) 62%, rgba(0,0,0,0.95) 100%)`, transition: 'background 0.8s' }} />
      {title && caught && <PoliceLights />}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[11vh] border-b-[4px] border-[#ffd600] bg-[#11100f]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[11vh] border-t-[4px] border-[#ffd600] bg-[#11100f]" />

      <AnimatePresence>
        {!title && caught && (
          <motion.div key="c" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="pointer-events-none absolute inset-x-0 bottom-[13vh] flex justify-center">
            <div className="px-6 py-2 text-lg font-black uppercase tracking-[0.3em]" style={{ background: '#ffd600', color: '#11100f', border: '3px solid #11100f', boxShadow: '5px 5px 0 #11100f' }}>
              The final move, in slow motion
            </div>
          </motion.div>
        )}
        {title && (
          <div key="t" className="pointer-events-none absolute inset-x-0 top-1/2 z-10 flex -translate-y-1/2 justify-center">
            <Plate delay={0}>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="text-sm font-extrabold uppercase tracking-[0.35em]" style={{ color: GOLD }}>
                {caught ? 'Case closed' : 'The trail goes cold'}
              </motion.div>
              <motion.div initial={{ scale: 2.2, opacity: 0, filter: 'blur(14px)' }} animate={{ scale: 1, opacity: 1, filter: 'blur(0px)' }} transition={{ delay: 0.15, type: 'spring', stiffness: 170, damping: 15 }} className="display cine-title text-7xl leading-none md:text-9xl">
                {caught ? 'Arrested' : 'Escaped'}
              </motion.div>
              <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }} className="mt-2 text-2xl font-bold text-white md:text-3xl" style={{ textShadow: '0 2px 14px rgba(0,0,0,0.9)' }}>
                {caught ? `${playerName(players, caught.playerId)} caught ${mrxName} at station ${final}` : `${mrxName} slipped through all ${game.mrx.log.length} round${game.mrx.log.length === 1 ? '' : 's'}`}
              </motion.div>
            </Plate>
          </div>
        )}
      </AnimatePresence>

      <button className="btn btn-outline absolute right-4 top-[13vh] !border-white/70 !bg-black/70 !text-white" onClick={onDone} data-sfx="none">
        <Icon name="skip" /> Skip
      </button>
    </motion.div>
  );
}
