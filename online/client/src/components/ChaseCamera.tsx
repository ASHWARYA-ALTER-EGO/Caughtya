import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { board as activeBoard } from '@sy/shared';
import type { GameEvent, PlayerPublic, PublicGameState, Ticket } from '@sy/shared';
import type { BoardHandle } from './Board';
import { Stamp } from './Stamp';
import { detectiveColor, playerName, TICKET_LABEL } from '../lib/format';

/** Everything the camera is allowed to know: only public, authoritative information. */
export interface Shot {
  id: string;
  kind: 'detective' | 'hidden' | 'reveal';
  /** Map station to look at. Null for a secret move: the camera never points at Mr. X's real destination. */
  station: number | null;
  title: string;
  sub: string;
  ticket: Ticket;
  color: string;
}

/** One place for every tunable. */
export const CAMERA = {
  panMs: 1100,
  panRevealMs: 1300,
  returnMs: 1300,
  holdMs: { detective: 1100, hidden: 900, reveal: 3400 },
  minZoom: 1.8,
  maxZoom: 2.5,
  hiddenZoom: 1.25,
  queueMax: 3,
};

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Busier stations get a gentler zoom so their neighbours and links stay in frame. */
function zoomFor(station: number): number {
  const n = activeBoard.neighbours(station).length;
  return Math.min(CAMERA.maxZoom, Math.max(CAMERA.minZoom, CAMERA.maxZoom - 0.11 * n));
}

function shotFor(e: GameEvent, game: PublicGameState, players: PlayerPublic[]): Shot | null {
  if (e.type === 'detective_moved') {
    const idx = game.detectiveOrder.indexOf(e.playerId) + 1;
    return {
      id: `d${e.at}${e.playerId}`,
      kind: 'detective',
      station: e.to,
      title: `DETECTIVE ${String(idx).padStart(2, '0')} â€” MOVED TO STATION ${e.to}`,
      sub: `${playerName(players, e.playerId)} by ${TICKET_LABEL[e.ticket].toLowerCase()}`,
      ticket: e.ticket,
      color: detectiveColor(game.detectiveOrder, e.playerId),
    };
  }
  if (e.type === 'mrx_moved' && !e.revealed) {
    return { id: `x${e.at}`, kind: 'hidden', station: null, title: 'MR. X MOVES IN THE SHADOWS', sub: e.ticket === 'black' ? 'He used a hidden ticket' : `He took the ${TICKET_LABEL[e.ticket].toLowerCase()}`, ticket: e.ticket, color: '#11100f' };
  }
  if (e.type === 'mrx_revealed') {
    return { id: `r${e.at}`, kind: 'reveal', station: e.station, title: 'MR. X REVEALED', sub: `He was at station ${e.station}`, ticket: 'black', color: '#ffd600' };
  }
  return null;
}

/**
 * The chase camera. It reacts only to completed moves announced by the server (the game event list), queues them,
 * and drives the board's single camera. It never touches game state, so it cannot block anyone's turn.
 */
export function useChaseCamera(opts: { boardRef: RefObject<BoardHandle | null>; game: PublicGameState; players: PlayerPublic[]; enabled: boolean; blocked: boolean }) {
  const { boardRef, game, players, enabled, blocked } = opts;
  const [shot, setShot] = useState<Shot | null>(null);
  const [cine, setCine] = useState(false);
  const [wipe, setWipe] = useState(0);
  const seen = useRef(game.events.length);
  const queue = useRef<Shot[]>([]);
  const running = useRef(false);
  const run = useRef(0);
  const holdSkip = useRef<(() => void) | null>(null);
  const live = useRef({ enabled, blocked });
  live.current = { enabled, blocked };

  const stop = useCallback(() => {
    run.current++;
    queue.current = [];
    running.current = false;
    holdSkip.current?.();
    boardRef.current?.cancelCamera();
    setShot(null);
    setCine(false);
    setTimeout(() => boardRef.current?.fit(), 60);
  }, [boardRef]);

  const play = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    const my = ++run.current;
    const alive = () => run.current === my && live.current.enabled && !live.current.blocked;
    const quick = reduced();
    let first = true;
    while (queue.current.length && alive()) {
      const s = queue.current.shift()!;
      setShot(s);
      if (first) {
        setCine(true);
        if (!quick) setWipe((n) => n + 1);
        await sleep(quick ? 60 : 420);
        first = false;
      }
      if (!alive()) break;
      const b = boardRef.current;
      if (!b) break;
      const ms = quick ? 0 : s.kind === 'reveal' ? CAMERA.panRevealMs : CAMERA.panMs;
      if (s.station !== null) await b.cameraTo(s.station, s.kind === 'reveal' ? CAMERA.maxZoom : zoomFor(s.station), ms, !quick);
      else await b.cameraTo('center', CAMERA.hiddenZoom, quick ? 0 : 1400, false);
      if (!alive()) break;
      // Hold the close-up. A newer shot in the queue shortens it so a flurry of moves never lags behind the game.
      const hold = CAMERA.holdMs[s.kind] * (queue.current.length ? 0.45 : 1) * (quick ? 0.7 : 1);
      await Promise.race([sleep(hold), new Promise<void>((r) => (holdSkip.current = r))]);
      holdSkip.current = null;
    }
    if (run.current === my) {
      setShot(null);
      if (!reduced()) await boardRef.current?.cameraTo(null, 1, CAMERA.returnMs, false);
      setCine(false);
      setTimeout(() => boardRef.current?.fit(), 60);
      if (!reduced()) setWipe((n) => n + 1);
    }
    running.current = false;
    if (queue.current.length && live.current.enabled && !live.current.blocked) void play();
  }, [boardRef]);

  useEffect(() => {
    if (game.events.length < seen.current) seen.current = game.events.length;
    const fresh = game.events.slice(seen.current);
    seen.current = game.events.length;
    if (!live.current.enabled || live.current.blocked) return;
    for (const e of fresh) {
      const s = shotFor(e, game, players);
      if (!s) continue;
      if (s.kind === 'reveal') queue.current = queue.current.filter((q) => q.kind === 'reveal');
      queue.current.push(s);
      while (queue.current.length > CAMERA.queueMax) {
        const i = queue.current.findIndex((q) => q.kind !== 'reveal');
        queue.current.splice(i < 0 ? 0 : i, 1);
      }
    }
    if (queue.current.length) {
      if (running.current) holdSkip.current?.();
      else void play();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.events.length]);

  // Switching the camera off, pausing or opening the explorer ends any shot in progress.
  useEffect(() => {
    if ((!enabled || blocked) && (running.current || cine)) stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, blocked]);

  useEffect(() => {
    if (!cine) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && stop();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cine, stop]);

  return { shot, cine, wipe, stop };
}

/** Brutalist broadcast graphics laid over the full-screen map during a shot. */
export function ChaseOverlay({ shot, cine, wipe, onSkip }: { shot: Shot | null; cine: boolean; wipe: number; onSkip: () => void }) {
  const quick = reduced();
  return (
    <>
      <AnimatePresence>
        {wipe > 0 && !quick && (
          <motion.div key={`wipe${wipe}`} className="pointer-events-none absolute inset-0 z-[41] bg-[#07160f]" initial={{ clipPath: 'polygon(0 0, 0 0, -12% 100%, 0 100%)' }} animate={{ clipPath: ['polygon(0 0, 0 0, -12% 100%, 0 100%)', 'polygon(0 0, 112% 0, 100% 100%, 0 100%)', 'polygon(112% 0, 112% 0, 100% 100%, 100% 100%)'] }} transition={{ duration: 0.8, times: [0, 0.5, 1], ease: 'easeInOut' }} />
        )}
      </AnimatePresence>
      {cine && (
        <>
          <div className="pointer-events-none absolute inset-0 z-[31]" style={{ background: 'radial-gradient(ellipse at 50% 50%, transparent 45%, rgba(0,0,0,0.55) 100%)' }} />
          <div className="pointer-events-none absolute inset-0 z-[31] opacity-[0.16] mix-blend-multiply" style={{ backgroundImage: 'radial-gradient(#000 0.9px, transparent 1px)', backgroundSize: '6px 6px' }} />
          <motion.div className="cine-bar pointer-events-none absolute inset-x-0 top-0 z-[32] h-[7vh]" style={{ background: 'linear-gradient(180deg, rgba(4,12,8,.96), rgba(4,12,8,.75) 55%, transparent)' }} initial={{ y: '-100%' }} animate={{ y: 0 }} exit={{ y: '-100%' }} transition={{ type: 'spring', stiffness: 160, damping: 24 }} />
          <motion.div className="cine-bar pointer-events-none absolute inset-x-0 bottom-0 z-[32] h-[7vh]" style={{ background: 'linear-gradient(0deg, rgba(4,12,8,.96), rgba(4,12,8,.75) 55%, transparent)' }} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 160, damping: 24 }} />
        </>
      )}
      <AnimatePresence mode="wait">
        {shot && (
          <motion.div key={shot.id} className="pointer-events-none absolute bottom-[6vh] left-0 z-[40] max-w-[92%]" initial={{ x: '-105%' }} animate={{ x: 0 }} exit={{ x: '-105%' }} transition={{ type: 'spring', stiffness: 220, damping: 26, delay: 0.5 }}>
            <div className="cine-ribbon flex max-w-full items-stretch overflow-hidden rounded-r-2xl border border-l-0 border-white/20 bg-[#07160fd9] shadow-[0_10px_30px_-8px_rgba(0,0,0,.7)] backdrop-blur-md">
              <div className="w-1.5 shrink-0" style={{ background: shot.kind === 'reveal' ? '#f7c61c' : shot.color }} />
              <div className="flex min-w-0 items-center gap-2.5 px-3 py-1.5">
                <Stamp kind={shot.ticket} size={26} />
                <div className="min-w-0 leading-tight text-[#f6efdc]">
                  <div className="truncate font-mono text-[9px] font-bold uppercase tracking-[0.22em] text-[#f7c61c]">{shot.kind === 'reveal' ? 'Live · reveal' : 'Live · chase'}</div>
                  <div className="truncate text-[13px] font-bold">{shot.title}<span className="ml-2 font-semibold normal-case opacity-75">{shot.sub}</span></div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
