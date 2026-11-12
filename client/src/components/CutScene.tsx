import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { board, type PlayerPublic, type PublicGameState } from '@sy/shared';
import { Board, type BoardHandle, type TokenSpec } from './Board';
import { Icon } from './icons';
import { burstCentre } from './Magic';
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

const bars = 'pointer-events-none fixed inset-x-0 z-[45] bg-black';

/** Cinematic reveal: letterbox bars, big title, and a close-call line when a detective is right there. */
export function RevealBanner({ reveal, near }: { reveal: { station: number; round: number } | null; near: { name: string; steps: number } | null }) {
  return (
    <AnimatePresence>
      {reveal && (
        <>
          <motion.div key="top" className={`${bars} top-0`} initial={{ height: 0 }} animate={{ height: '9vh' }} exit={{ height: 0 }} transition={{ duration: 0.45, ease: 'easeOut' }} />
          <motion.div key="bot" className={`${bars} bottom-0`} initial={{ height: 0 }} animate={{ height: '9vh' }} exit={{ height: 0 }} transition={{ duration: 0.45, ease: 'easeOut' }} />
          <motion.div key="txt" initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.04 }} transition={{ delay: 0.25, duration: 0.5 }} className="pointer-events-none fixed inset-x-0 top-[11vh] z-[46] flex flex-col items-center text-center">
            <div className="eyebrow !text-white">Round {reveal.round} · reveal</div>
            <div className="display cine-title text-6xl md:text-7xl">Mr. X was at {reveal.station}</div>
            {near ? (
              <div className="mt-2 rounded-md border-2 border-bus bg-night/85 px-4 py-1.5 text-lg font-bold text-ivory">
                Close call: {near.name} {near.steps === 0 ? 'is standing right where he was' : 'is one step away'}
              </div>
            ) : (
              <div className="mt-2 text-sm text-ivory/80">He has already moved on. His new station stays hidden.</div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

/**
 * Full-screen finale before the recap: the camera goes to the last station, the final move plays in slow motion,
 * and the result lands with a sound. Skippable.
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
      window.setTimeout(() => {
        setTitle(true);
        if (caught) {
          reactionSfx('gotcha');
          burstCentre(80);
        } else {
          reactionSfx('taunt');
          burstCentre(50);
        }
        fun.fanfare();
      }, caught ? 4200 : 2200),
    );
    t.push(window.setTimeout(onDone, caught ? 9500 : 7000));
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
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,transparent_35%,rgba(0,0,0,0.75)_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[9vh] bg-black" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[9vh] bg-black" />
      <div className="pointer-events-none absolute inset-x-0 bottom-[11vh] flex flex-col items-center text-center">
        <AnimatePresence>
          {!title && caught && (
            <motion.div key="c" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="eyebrow !text-white">
              The final move, in slow motion
            </motion.div>
          )}
          {title && (
            <motion.div key="t" initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 18 }}>
              <div className="display cine-title text-7xl md:text-8xl">{caught ? 'Arrested' : 'Escaped'}</div>
              <div className="mt-1 text-xl font-semibold text-white">{caught ? `${playerName(players, caught.playerId)} caught ${mrxName} at station ${final}` : `${mrxName} slipped through all ${game.mrx.log.length} round${game.mrx.log.length === 1 ? "" : "s"}`}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <button className="btn btn-outline absolute right-4 top-[11vh] !bg-black/60 !text-white" onClick={onDone} data-sfx="none">
        <Icon name="skip" /> Skip
      </button>
    </motion.div>
  );
}
