import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { ClientView } from '@sy/shared';
import { Avatar, Icon } from './icons';
import { Recap } from './Recap';
import { squadLabel } from './TvExtras';
import { playerName, TICKET_LABEL } from '../lib/format';
import { sfx } from '../lib/sound';
import { haptic } from '../lib/haptics';

const Reel = lazy(() => import('./Reel').then((m) => ({ default: m.Reel })));

/**
 * The end of the game on every phone: who won, the secret route Mr. X took, the decoy reveal and the same
 * highlight reel the TV plays, so nobody has to crowd round the TV to see how it went.
 */
export function PhoneEnd({ view, meId }: { view: ClientView; meId: string }) {
  const game = view.room.game!;
  const players = view.room.players;
  const me = players.find((p) => p.id === meId);
  const xWon = game.winner === 'mrx';
  const iAmX = game.mrxPlayerId === meId;
  const iWon = (xWon && iAmX) || (!xWon && !!game.detectives[meId]);
  const played = !!(iAmX || game.detectives[meId]);
  const mrxName = playerName(players, game.mrxPlayerId);
  const squad = squadLabel(view.room.squadName);
  const [reel, setReel] = useState(false);
  const [recap, setRecap] = useState(false);
  const cheered = useRef(false);
  useEffect(() => {
    if (cheered.current) return;
    cheered.current = true;
    if (played) {
      haptic(iWon ? 'success' : 'turn');
      if (iWon) sfx.win();
    }
  }, [iWon, played]);

  if (recap) {
    return (
      <div className="flex h-dvh flex-col bg-night px-3 py-3">
        <div className="mb-2 flex items-center justify-between">
          <div className="display magic-text text-2xl">{xWon ? 'Mr. X escaped' : 'Mr. X was caught'}</div>
          <button className="btn btn-outline !px-3" onClick={() => setRecap(false)}>
            Close
          </button>
        </div>
        <Recap game={game} players={players} records={view.room.records} roomName={view.room.name} code={view.room.code} compact />
      </div>
    );
  }

  const route = game.mrx.log.filter((e) => typeof e.station === 'number');
  const headline = !played ? (xWon ? `${mrxName} escapes` : `${squad} win!`) : iWon ? 'You won!' : 'So close!';
  const sub = xWon ? (iAmX ? 'You gave them the slip.' : `${mrxName} got away as Mr. X.`) : iAmX ? 'The detectives caught you.' : `${squad} caught ${mrxName}.`;

  return (
    <div className={`pe ${iWon ? 'is-win' : 'is-lose'}`}>
      {iWon && <Confetti />}
      <motion.div className="pe-hero" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 20 }}>
        <motion.div className="pe-badge" initial={{ scale: 0.3, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 12, delay: 0.15 }}>
          {me && <Avatar id={me.avatar} photo={me.photo} size={96} tone={iAmX ? 'dark' : 'brass'} />}
          <span className="pe-medal">
            <Icon name={iWon ? 'badge' : xWon ? 'mrx' : 'detective'} size={22} />
          </span>
        </motion.div>
        <div className="pe-kicker">Case closed</div>
        <h1 className="pe-title">{headline}</h1>
        <p className="pe-sub">{sub}</p>
        <p className="pe-why">{game.winReason}</p>
      </motion.div>

      {game.mrx.decoyUsed && (
        <motion.div className="pe-card pe-decoy" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>
          <Icon name="mask" size={22} />
          <span>
            The round {game.mrx.decoyUsed.round} sighting at <b>{game.mrx.decoyUsed.station}</b> was a decoy!
          </span>
        </motion.div>
      )}

      <motion.div className="pe-actions" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 }}>
        <button className="pe-btn pe-btn-main" onClick={() => setReel(true)}>
          <Icon name="play" size={22} />
          <span>
            <b>Watch the highlight reel</b>
            <small>30 seconds, with music. Turn your phone sideways.</small>
          </span>
        </button>
        <button className="pe-btn" onClick={() => setRecap(true)}>
          <Icon name="history" size={22} />
          <span>
            <b>Replay, stats and awards</b>
            <small>Every move, step by step</small>
          </span>
        </button>
      </motion.div>

      {route.length > 0 && (
        <motion.div className="pe-card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55 }}>
          <div className="pe-label">Mr. X&apos;s secret route</div>
          <ol className="pe-route">
            {route.map((e, i) => (
              <motion.li key={`${e.round}-${i}`} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.6 + i * 0.04 }} className={e.revealed ? 'is-seen' : ''} title={`Round ${e.round}: ${TICKET_LABEL[e.ticket]}`}>
                <small>R{e.round}</small>
                {e.station}
              </motion.li>
            ))}
          </ol>
          <p className="pe-hint">Yellow stops are where he was seen.</p>
        </motion.div>
      )}

      <p className="pe-wait sy-dots">Waiting for the host to start a new game</p>

      <AnimatePresence>
        {reel && (
          <Suspense fallback={null}>
            <Reel game={game} players={players} squad={squad} onClose={() => setReel(false)} />
          </Suspense>
        )}
      </AnimatePresence>
    </div>
  );
}

function Confetti() {
  const bits = Array.from({ length: 26 }, (_, i) => i);
  const colors = ['#ffd600', '#ff2e88', '#22b85f', '#4fa3ff', '#fffaf0'];
  return (
    <div className="pe-confetti" aria-hidden="true">
      {bits.map((i) => (
        <i key={i} style={{ left: `${(i * 37) % 100}%`, background: colors[i % colors.length], animationDelay: `${(i % 9) * 0.18}s`, animationDuration: `${2.6 + (i % 5) * 0.4}s` }} />
      ))}
    </div>
  );
}
