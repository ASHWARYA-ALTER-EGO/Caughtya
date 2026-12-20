import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BOT_LEVELS, MAP_OPTIONS, type ClientView, type GameEvent, type PlayerPublic } from '@sy/shared';
import { Icon, type IconName } from './icons';
import { emitAck, useGame } from '../socket';
import { useCountdown } from './Timer';
import { haptic } from '../lib/haptics';
import { fun } from '../lib/fun';

/**
 * The springy entrance every lobby card shares, so the panels arrive as one piece of furniture.
 * Written as variants rather than as initial/animate props: a child that sets those itself opts out
 * of its parent's stagger, and then the whole column lands in one lump.
 */
export const cardVariants = {
  initial: { opacity: 0, y: 14, scale: 0.97 },
  animate: { opacity: 1, y: 0, scale: 1, transition: { type: 'spring' as const, stiffness: 420, damping: 32, mass: 0.7 } },
  exit: { opacity: 0, y: -8, scale: 0.98 },
};

/** Spread onto a card that animates on its own, outside a staggered column. */
export const cardIn = { variants: cardVariants, initial: 'initial' as const, animate: 'animate' as const, exit: 'exit' as const };

/** Put on the column: its cards then arrive one after another. */
export const cardStack = { initial: 'initial' as const, animate: 'animate' as const, variants: { animate: { transition: { staggerChildren: 0.055 } } } };

// ----------------------------------------------------------------------------------------------
// READY-UP
// ----------------------------------------------------------------------------------------------

/**
 * The player's own ready button plus the room's tally. Readying up says "I am happy with these
 * settings"; the host changing any of them clears everybody, so nobody is held to a room they did
 * not agree to.
 */
export function ReadyBar({ view, meId }: { view: ClientView; meId: string }) {
  const { toast } = useGame();
  const [busy, setBusy] = useState(false);
  const me = view.room.players.find((p) => p.id === meId);
  const people = view.room.players.filter((p) => !p.bot && p.approved);
  const readyCount = people.filter((p) => p.ready).length;
  const all = people.length > 0 && readyCount === people.length;
  const wasAll = useRef(all);
  useEffect(() => {
    if (all && !wasAll.current) fun.bell();
    wasAll.current = all;
  }, [all]);
  if (!me?.approved) return null;

  const set = async (ready: boolean) => {
    setBusy(true);
    haptic(ready ? 'confirm' : 'toggle');
    if (ready) fun.pop();
    const r = await emitAck('lobby:ready', { ready });
    setBusy(false);
    if (!r.ok) toast('error', r.error);
  };

  return (
    <motion.div variants={cardVariants} className="panel p-3 text-left">
      <div className="flex items-center justify-between gap-2">
        <div className="eyebrow">Ready to play</div>
        <motion.div
          key={readyCount}
          initial={{ scale: 1.25 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 500, damping: 20 }}
          className={`text-sm font-extrabold uppercase tracking-wider ${all ? 'text-[#2ecc71]' : 'text-slate'}`}
        >
          {readyCount} of {people.length} ready
        </motion.div>
      </div>

      <div className="mt-2 flex gap-1.5" aria-hidden>
        {people.map((p) => (
          <motion.span
            key={p.id}
            className={`h-2 flex-1 rounded-full ${p.ready ? 'bg-[#2ecc71]' : 'bg-line-dark'}`}
            animate={{ opacity: p.ready ? 1 : 0.5 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
          />
        ))}
      </div>

      <button
        className={`btn mt-3 w-full !min-h-[52px] ${me.ready ? 'btn-outline' : 'btn-primary'}`}
        disabled={busy}
        aria-pressed={!!me.ready}
        onClick={() => void set(!me.ready)}
      >
        {me.ready ? (
          <>
            <Icon name="check" /> You are ready. Tap to wait.
          </>
        ) : (
          <>
            <Icon name="play" /> I am ready
          </>
        )}
      </button>
      <p className="mt-1.5 text-xs font-semibold text-slate">
        {all ? 'Everybody is ready. The host can start.' : 'If the host changes a setting, everyone readies up again.'}
      </p>
    </motion.div>
  );
}

// ----------------------------------------------------------------------------------------------
// LIVE SETTINGS
// ----------------------------------------------------------------------------------------------

type Setting = { key: string; label: string; value: string };

function settingsOf(room: ClientView['room']): Setting[] {
  const r = room.rules;
  const map = MAP_OPTIONS.find((m) => m.id === room.mapId)?.label ?? room.mapId;
  const bots = BOT_LEVELS.find((b) => b.id === room.botLevel)?.label ?? room.botLevel;
  return [
    { key: 'map', label: 'Map', value: map },
    { key: 'rounds', label: 'Rounds', value: String(r.rounds) },
    { key: 'timer', label: 'Per move', value: r.timer.detectiveSeconds ? `${r.timer.detectiveSeconds}s` : 'no limit' },
    { key: 'reveals', label: 'Mr. X shown', value: r.revealRounds.length ? `rounds ${r.revealRounds.join(', ')}` : 'never' },
    { key: 'bots', label: 'Computers', value: bots },
    { key: 'privacy', label: 'Room', value: room.isPublic ? 'public' : 'private' },
    { key: 'chat', label: 'Chat', value: room.chatEnabled ? 'on' : 'off' },
    { key: 'season', label: 'Season', value: room.seasonGames ? `${room.seasonGames} games` : 'single games' },
  ];
}

/** The same settings on one quiet line, for the main lobby view. */
const SETTING_ICON: Record<string, IconName> = { map: 'map', rounds: 'history', timer: 'pause', reveals: 'eye', bots: 'detective', privacy: 'users', chat: 'chat', season: 'badge' };

export function SettingsLine({ view }: { view: ClientView }) {
  const items = settingsOf(view.room).filter((i) => ['map', 'rounds', 'timer', 'reveals'].includes(i.key));
  return (
    <section className="rs-card" aria-label="Room settings">
      <header>
        <b>The rules of this room</b>
        <span>{view.room.isPublic ? 'Public room' : 'Private room'}</span>
      </header>
      <ul>
        {items.map((i) => (
          <li key={i.key}>
            <Icon name={SETTING_ICON[i.key] ?? 'compass'} size={20} />
            <small>{i.label}</small>
            <b>{i.value}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * What everybody in the room sees: the settings as they stand, flashing whichever one the host has
 * just changed. The host changes them in Host controls; this is the shared copy so nobody has to ask
 * "what are we playing?".
 */
export function SettingsBoard({ view }: { view: ClientView }) {
  const items = useMemo(() => settingsOf(view.room), [view.room]);
  const previous = useRef<Map<string, string>>(new Map(items.map((i) => [i.key, i.value])));
  const [flash, setFlash] = useState<Set<string>>(new Set());

  useEffect(() => {
    const changed = items.filter((i) => previous.current.get(i.key) !== undefined && previous.current.get(i.key) !== i.value).map((i) => i.key);
    previous.current = new Map(items.map((i) => [i.key, i.value]));
    if (!changed.length) return;
    setFlash(new Set(changed));
    fun.blip();
    haptic('toggle');
    const t = setTimeout(() => setFlash(new Set()), 1400);
    return () => clearTimeout(t);
  }, [items]);

  return (
    <motion.div variants={cardVariants} className="panel p-3 text-left">
      <div className="eyebrow">Room settings</div>
      <dl className="mt-2 grid grid-cols-2 gap-1.5">
        {items.map((i) => (
          <motion.div
            key={i.key}
            className={`border-2 px-2 py-1.5 ${flash.has(i.key) ? 'border-brass bg-brass/15' : 'border-line-dark bg-night-3'}`}
            animate={flash.has(i.key) ? { scale: [1, 1.05, 1] } : { scale: 1 }}
            transition={{ duration: 0.45 }}
          >
            <dt className="text-[10px] font-extrabold uppercase tracking-wider text-slate">{i.label}</dt>
            <dd className="truncate text-sm font-bold">{i.value}</dd>
          </motion.div>
        ))}
      </dl>
    </motion.div>
  );
}

// ----------------------------------------------------------------------------------------------
// VOTE TO KICK
// ----------------------------------------------------------------------------------------------

/** The running votes, with a Back this button for anyone who has not voted yet. */
export function KickVotes({ view, meId }: { view: ClientView; meId: string }) {
  const { toast } = useGame();
  const votes = view.room.kickVotes;
  if (!votes.length) return null;
  const name = (id: string) => view.room.players.find((p) => p.id === id)?.name ?? 'somebody';
  const back = async (target: string) => {
    haptic('tap');
    const r = await emitAck('vote:kick', { playerId: target });
    if (!r.ok) toast('error', r.error);
  };
  return (
    <AnimatePresence>
      {votes.map((v) => {
        const mine = v.by.includes(meId);
        const me = view.room.players.find((p) => p.id === meId);
        const canVote = !mine && v.target !== meId && !!me?.approved;
        return (
          <motion.div key={v.target} {...cardIn} className="panel border-taxi p-3 text-left">
            <div className="eyebrow text-taxi">Vote under way</div>
            <p className="mt-1 text-sm font-bold">
              {v.target === meId ? 'The room is voting on whether to remove you.' : `Remove ${name(v.target)} from the room?`}
            </p>
            <div className="mt-2 flex items-center gap-2">
              <div className="h-2.5 flex-1 overflow-hidden rounded-full border-2 border-line-dark bg-night-3">
                <motion.div
                  className="h-full bg-taxi"
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(100, (v.by.length / v.needed) * 100)}%` }}
                  transition={{ type: 'spring', stiffness: 260, damping: 30 }}
                />
              </div>
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate">
                {v.by.length} of {v.needed}
              </span>
            </div>
            {canVote && (
              <button className="btn btn-outline mt-2 w-full !min-h-[44px]" onClick={() => void back(v.target)}>
                Yes, remove {name(v.target)}
              </button>
            )}
            {mine && <p className="mt-1.5 text-xs font-semibold text-slate">Your vote is counted. The vote lapses if the room does not agree.</p>}
          </motion.div>
        );
      })}
    </AnimatePresence>
  );
}

// ----------------------------------------------------------------------------------------------
// AFK GRACE
// ----------------------------------------------------------------------------------------------

/** The last grace the server granted on this round, if it is for the player we are watching. */
function graceFor(events: GameEvent[], playerId: string | null, round: number): number | null {
  if (!playerId) return null;
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (e.type === 'timer_grace' && e.playerId === playerId && e.round === round) return e.seconds;
    if (e.type === 'detective_moved' || e.type === 'mrx_moved' || e.type === 'turn_skipped') break;
  }
  return null;
}

/**
 * A bar that empties as the clock runs down on whoever is on the move, and turns to a warning once
 * the server has granted extra time. Everybody sees the same bar, so being skipped is never a shock.
 */
export function AfkBar({ view }: { view: ClientView }) {
  const game = view.room.game;
  const active = game?.activePlayerId ?? null;
  const left = useCountdown(game?.turnDeadline ?? null, view.serverTime, game?.pausedAt ?? null);
  const total = useRef(left ?? 0);
  const deadline = game?.turnDeadline ?? null;
  useEffect(() => {
    total.current = 0;
  }, [deadline]);
  if (!game || game.phase !== 'playing' || left === null || active === null) return null;
  total.current = Math.max(total.current, left);
  const who = view.room.players.find((p) => p.id === active);
  const grace = graceFor(game.events, active, game.round);
  const pct = total.current > 0 ? (left / total.current) * 100 : 0;
  const away = who && !who.connected;
  const expiry = game.phase === 'playing' ? view.room.rules.timer.onExpire : 'end_turn';
  const fate = expiry === 'pause' ? 'the game pauses' : expiry === 'grace' && grace === null ? 'they get a little longer' : 'their turn is skipped';
  const urgent = left <= 10;

  return (
    <motion.div
      {...cardIn}
      className={`panel p-2.5 text-left ${grace !== null || away ? 'border-taxi' : urgent ? 'border-bus' : ''}`}
      aria-live="polite"
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-bold">
          {who?.name ?? 'Somebody'}
          {away && <span className="ml-1.5 text-xs font-extrabold uppercase text-taxi">away</span>}
          {grace !== null && <span className="ml-1.5 text-xs font-extrabold uppercase text-taxi">extra time</span>}
        </span>
        <span className={`font-mono text-sm font-bold tabular-nums ${urgent ? 'text-bus' : 'text-slate'}`}>{left}s</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full border-2 border-line-dark bg-night-3">
        <motion.div
          className={`h-full ${grace !== null ? 'bg-taxi' : urgent ? 'bg-bus' : 'bg-brass'}`}
          animate={{ width: `${pct}%` }}
          transition={{ ease: 'linear', duration: 0.3 }}
        />
      </div>
      <p className="mt-1 text-[11px] font-semibold text-slate">When the bar empties, {fate}.</p>
    </motion.div>
  );
}

// ----------------------------------------------------------------------------------------------
// GAME LOG
// ----------------------------------------------------------------------------------------------

/** One line of plain English per thing that happened. Shared by the side feed and the Log tab. */
export function logLines(events: GameEvent[], players: PlayerPublic[]): Array<{ id: string; at: number; text: string; tone: 'plain' | 'reveal' | 'warn' }> {
  const name = (id: string) => players.find((p) => p.id === id)?.name ?? 'A player';
  return events.map((e, i) => {
    const id = `${e.at}-${i}`;
    switch (e.type) {
      case 'game_started':
        return { id, at: e.at, text: 'The chase begins.', tone: 'plain' as const };
      case 'detective_moved':
        return { id, at: e.at, text: `${name(e.playerId)} took the ${e.ticket} to ${e.to}.`, tone: 'plain' as const };
      case 'mrx_moved':
        return { id, at: e.at, text: e.revealed && e.station ? `Mr. X surfaced at ${e.station}.` : `Mr. X slipped away by ${e.ticket}.`, tone: e.revealed ? ('reveal' as const) : ('plain' as const) };
      case 'mrx_double_move':
        return { id, at: e.at, text: 'Mr. X used a double move.', tone: 'reveal' as const };
      case 'mrx_revealed':
        return { id, at: e.at, text: `Mr. X was seen at ${e.station}.`, tone: 'reveal' as const };
      case 'detective_stuck':
        return { id, at: e.at, text: `${name(e.playerId)} has nowhere to go.`, tone: 'warn' as const };
      case 'turn_skipped':
        return { id, at: e.at, text: `${name(e.playerId)}'s turn was skipped${e.byHost ? ' by the host' : ''}.`, tone: 'warn' as const };
      case 'timer_grace':
        return { id, at: e.at, text: `${name(e.playerId)} was given ${e.seconds} more seconds.`, tone: 'warn' as const };
      case 'timer_expired':
        return { id, at: e.at, text: `${name(e.playerId)} ran out of time.`, tone: 'warn' as const };
      case 'undo':
        return { id, at: e.at, text: 'The host took a move back.', tone: 'warn' as const };
      case 'paused':
        return { id, at: e.at, text: 'The game was paused.', tone: 'warn' as const };
      case 'resumed':
        return { id, at: e.at, text: 'Back on.', tone: 'plain' as const };
      case 'tickets_reset':
        return { id, at: e.at, text: 'Tickets were topped up.', tone: 'warn' as const };
      case 'game_over':
        return { id, at: e.at, text: e.winner === 'mrx' ? 'Mr. X got away.' : 'Mr. X was caught.', tone: 'reveal' as const };
      default:
        // Every event kind is handled above; this only keeps a future one from crashing the feed.
        return { id, at: 0, text: '', tone: 'plain' as const };
    }
  });
}

/**
 * The running feed of what has happened, newest at the bottom. On a wide screen this sits down the
 * side of the board; on a phone it is the Log tab.
 */
/** The latest happenings as a small card on the map. Tap it for the whole log. */
export function LogPeek({ view, onOpen }: { view: ClientView; onOpen: () => void }) {
  const game = view.room.game;
  const lines = useMemo(() => (game ? logLines(game.events, view.room.players).filter((l) => l.text) : []), [game?.events, view.room.players]);
  const [mini, setMini] = useState(() => {
    try {
      const saved = localStorage.getItem('sy.logmini');
      // On a phone the log starts as a small icon so it never covers the map; people can open it when they want it.
      return saved === null ? window.innerWidth < 700 : saved === '1';
    } catch {
      return false;
    }
  });
  const flip = (v: boolean) => {
    setMini(v);
    try {
      localStorage.setItem('sy.logmini', v ? '1' : '0');
    } catch {
      /* not remembered */
    }
  };
  const last = lines.slice(-2);
  if (!last.length) return null;
  if (mini)
    return (
      <button type="button" onClick={() => flip(false)} className="pointer-events-auto grid h-9 w-9 place-items-center rounded-full border border-white/20 bg-[#07160fcc] text-[#f6efdc]" aria-label="Show the latest moves" title="Show the latest moves">
        <Icon name="history" size={18} />
      </button>
    );
  return (
    <div className="pointer-events-auto flex max-w-full items-stretch overflow-hidden rounded-xl border border-white/15 bg-[#07160fcc] text-[#f6efdc]">
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 px-2.5 py-1.5 text-left text-xs" aria-label="Open the game log">
        <AnimatePresence mode="popLayout" initial={false}>
          {last.map((l) => (
            <motion.div key={l.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="truncate font-semibold">
              {l.text}
            </motion.div>
          ))}
        </AnimatePresence>
        <span className="text-[10px] uppercase tracking-widest opacity-60">Tap for the full log</span>
      </button>
      <button type="button" onClick={() => flip(true)} className="grid w-9 shrink-0 place-items-center border-l border-white/15" aria-label="Minimise the log" title="Minimise">
        <Icon name="cancel" size={14} />
      </button>
    </div>
  );
}

export function GameLog({ view, className = '' }: { view: ClientView; className?: string }) {
  const game = view.room.game;
  const lines = useMemo(() => (game ? logLines(game.events, view.room.players).filter((l) => l.text) : []), [game?.events, view.room.players]);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [lines.length]);
  return (
    <div className={`panel flex min-h-0 flex-col p-3 text-left ${className}`}>
      <div className="eyebrow">Game log</div>
      <div className="mt-2 min-h-0 flex-1 overflow-y-auto pr-1" role="log" aria-live="polite" aria-label="What has happened so far">
        {lines.length === 0 && <p className="text-sm text-slate">Nothing yet.</p>}
        <AnimatePresence initial={false}>
          {lines.map((l) => (
            <motion.p
              key={l.id}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ type: 'spring', stiffness: 500, damping: 36 }}
              className={`border-b border-line-dark/60 py-1 text-sm font-semibold last:border-0 ${l.tone === 'reveal' ? 'text-brass-2' : l.tone === 'warn' ? 'text-taxi' : 'text-ivory/85'}`}
            >
              {l.text}
            </motion.p>
          ))}
        </AnimatePresence>
        <div ref={end} />
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------------------------------
// REMATCH
// ----------------------------------------------------------------------------------------------

/**
 * One tap back into another game in the same room, with the same people and settings. Mr. X passes
 * to whoever has not had a turn at it, which is what nextGame does on the server.
 */
export function Rematch({ view, meId }: { view: ClientView; meId: string }) {
  const { hostAction, toast } = useGame();
  const [busy, setBusy] = useState(false);
  const isHost = view.room.hostPlayerId === meId;
  const seated = view.room.players.filter((p) => p.approved).length;
  if (view.room.game?.phase !== 'finished') return null;

  if (!isHost) {
    return (
      <motion.p {...cardIn} className="panel p-3 text-sm font-semibold text-slate">
        Waiting for the host to start another game. Your seat is kept.
      </motion.p>
    );
  }
  const again = async () => {
    setBusy(true);
    haptic('confirm');
    fun.fanfare();
    const r = await hostAction({ type: 'nextGame' });
    setBusy(false);
    if (!r.ok) toast('error', r.error);
  };
  return (
    <motion.button
      {...cardIn}
      whileTap={{ scale: 0.97 }}
      className="btn btn-primary !min-h-[58px] w-full text-lg"
      disabled={busy || seated < 2}
      onClick={() => void again()}
    >
      <Icon name="play" /> {busy ? 'Setting up' : 'Rematch, same room'}
    </motion.button>
  );
}
