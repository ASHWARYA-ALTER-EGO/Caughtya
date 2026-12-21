import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { StartDraw } from '../components/StartDraw';
import { Recap } from '../components/Recap';
import { Coach } from '../components/Coach';
import { PlanPanel } from '../components/PlanPanel';
import { TeamChat, useTeamPings } from '../components/TeamChat';
import { ReactionTray } from '../components/Reactions';
import { SelfieButton } from '../components/Selfie';
import { ColorPicker } from '../components/ColorPicker';
import { EmoteArt } from '../components/EmoteArt';
import { ComfortButton } from '../components/Comfort';
import { Stamp } from '../components/Stamp';
import { RoleReveal } from '../components/RoleReveal';
import { MrXHelper, threatsTo } from '../components/MrXHelper';
import { haptic } from '../lib/haptics';
import { board, MAP_OPTIONS, possibleFromPublic, stationOn, TWISTS } from '@sy/shared';
import { fun } from '../lib/fun';
import type { ClientView, MoveOption, Ticket } from '@sy/shared';
import { Board, Legend, type BoardHandle, type TokenSpec } from '../components/Board';
import { Avatar, Icon, type IconName } from '../components/icons';
import { RulesGuide } from '../components/RulesGuide';
import { ClockRing, turnTotal } from '../components/Timer';
import { TicketTrail } from '../components/TicketTrail';
import { HostControls, RolesCard, InviteBar, PlayerList, RoomChat, RoundRail } from '../components/Online';
import { AfkBar, cardStack, GameLog, LogPeek, KickVotes, ReadyBar, Rematch, SettingsBoard, SettingsLine } from '../components/Lobby';
import { Earned } from '../components/Earned';
import { nearMiss, RevealBanner } from '../components/CutScene';
import { ReactionLayer } from '../components/Reactions';
import { useStageTheme, useWide } from '../lib/stage';
import { setSpeakEnabled, speak, speakEnabled, speechSupported } from '../lib/speech';
import { Link } from 'react-router-dom';
import { ChaseOverlay, useChaseCamera } from '../components/ChaseCamera';
import { ConnectionDot, Logo, Spinner, TicketCard } from '../components/ui';
import { detectiveColor, playerName, TICKET_COLOR, TICKET_HELP, TICKET_ICON, TICKET_LABEL } from '../lib/format';
import { playTransport, sfx, transportSfx } from '../lib/sound';
import { useGame, emitAuthed } from '../socket';
import { DecoyPicker, TwistBadge, TwistFlash } from '../components/Variety';

type Tab = 'map' | 'tickets' | 'team' | 'log' | 'trail';

export default function Play() {
  const nav = useNavigate();
  const { view, connected, session, authState, setSession, leave } = useGame();

  if (!session || session.kind !== 'player') {
    return (
      <Center>
        <p className="text-slate">You are not seated in a game.</p>
        <button className="btn btn-primary mt-4" onClick={() => nav('/join')}>
          Join a room
        </button>
      </Center>
    );
  }
  if (!view || view.you.kind !== 'player') {
    return (
      <Center>
        <Spinner />
        <p className="mt-3 text-sm text-slate">{!connected ? 'Reconnecting' : authState === 'failed' ? 'Your seat could not be restored.' : 'Taking your seat'}</p>
        {authState === 'failed' && (
          <button className="btn btn-outline mt-4" onClick={() => { setSession(null); nav('/join'); }}>
            Join again
          </button>
        )}
      </Center>
    );
  }
  const me = view.room.players.find((p) => p.id === (view.you as { playerId: string }).playerId);
  const game = view.room.game;
  if (!me) return <Center><p>You were removed from this room.</p></Center>;
  return <InGame view={view} meId={me.id} leave={leave} />;
}

const Finale = lazy(() => import('../components/CutScene').then((m) => ({ default: m.Finale })));

/**
 * Decides between the live game, the closing cinematic and the waiting room. It lives above all three so it can
 * remember that this player watched the game from the inside: only then do they get the finale, and only once.
 */
function InGame({ view, meId, leave }: { view: ClientView; meId: string; leave: () => Promise<void> }) {
  const game = view.room.game;
  const playing = !!game && game.phase !== 'finished' && (game.mrxPlayerId === meId || !!game.detectives[meId]);
  const sawLive = useRef(false);
  if (playing) sawLive.current = true;
  const [finaleDone, setFinaleDone] = useState<number | null>(null);
  const showFinale = !!game && game.phase === 'finished' && sawLive.current && finaleDone !== game.startedAt && !!game.mrx.finalStation;
  useStageTheme(playing || showFinale);
  if (showFinale && game) {
    return (
      <Suspense fallback={null}>
        <Finale game={game} players={view.room.players} onDone={() => setFinaleDone(game.startedAt)} />
      </Suspense>
    );
  }
  if (!playing) return <WaitingRoom view={view} meId={meId} leave={leave} />;
  return <Dashboard view={view} meId={meId} />;
}

function Center({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-full flex-col items-center justify-center p-6 text-center">{children}</div>;
}

/** Shown while waiting: a one-tap way to have every move read out loud, for anyone who finds the screen hard to see. */
function NarratorHint() {
  const [on, setOn] = useState(speakEnabled());
  if (!speechSupported()) return null;
  return (
    <button type="button" className="narr-hint" aria-pressed={on} onClick={() => { const v = !on; setSpeakEnabled(v); setOn(v); if (v) speak('Narrator on. Every move will be read out loud.'); }}>
      <Icon name="sound" size={22} />
      <span>
        <b>{on ? 'Narrator is on' : 'Hard to see the screen?'}</b>
        <small>{on ? 'Every move is read out loud. Tap to turn it off.' : 'Tap to have every move read out loud. You can change it later in More.'}</small>
      </span>
    </button>
  );
}

function WaitingRoom({ view, meId, leave }: { view: ClientView; meId: string; leave: () => Promise<void> }) {
  const nav = useNavigate();
  const me = view.room.players.find((p) => p.id === meId)!;
  const game = view.room.game;
  const finished = game?.phase === 'finished';
  const [recapOpen, setRecapOpen] = useState(false);
  const [tab, setTab] = useState<'lobby' | 'settings' | 'chat'>('lobby');
  const isHost = view.room.hostPlayerId === meId;
  const iWon = finished && ((game.winner === 'mrx' && game.mrxPlayerId === meId) || (game.winner === 'detectives' && !!game.detectives[meId]));
  if (recapOpen && game && finished) {
    return (
      <div className="flex h-dvh flex-col bg-night px-3 py-3">
        <div className="mb-2 flex items-center justify-between">
          <div className="display magic-text text-2xl">{game.winner === 'mrx' ? 'Mr. X escaped' : 'Mr. X was caught'}</div>
          <button className="btn btn-outline !px-3" onClick={() => setRecapOpen(false)}>
            Close
          </button>
        </div>
        <Recap game={game} players={view.room.players} records={view.room.records} roomName={view.room.name} code={view.room.code} meId={meId} compact />
      </div>
    );
  }
  const seated = view.room.players.filter((p) => !p.bot && p.approved);
  const readyCount = seated.filter((p) => p.ready).length;
  const status = finished
    ? iWon
      ? 'You won'
      : game!.winner === 'mrx'
        ? 'Mr. X got away'
        : 'Mr. X was caught'
    : !me.approved
      ? 'Waiting for the host to let you in'
      : me.role
        ? `You will play as ${me.role === 'mrx' ? 'Mr. X' : 'a detective'}`
        : isHost
          ? 'You are the host'
          : 'You are in. The host starts the game.';
  const tabs: Array<[typeof tab, string]> = [['lobby', 'Players'], ['settings', 'Settings'], ['chat', 'Chat']];
  return (
    <div className="wr">
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-6 pt-4">
      <header className="flex items-center justify-between">
        <Logo size="sm" />
        <span className="chip">
          <ConnectionDot on={view.room.hostConnected} /> Room {view.room.code}
        </span>
      </header>

      {!finished && (
        <section className="wr-me mt-5">
          <div className="wr-me-row">
            <Avatar id={me.avatar} photo={me.photo} size={56} tone={me.role === 'mrx' ? 'dark' : 'brass'} />
            <div className="min-w-0 flex-1">
              <h1 className="display truncate text-2xl leading-tight">{me.name}</h1>
              <p className="text-sm text-slate">{status}</p>
            </div>
            {isHost && <span className="wr-host">Host</span>}
          </div>
          {me.approved && (
            <details className="wr-look">
              <summary>Your look</summary>
              <div className="mt-3 grid justify-items-center gap-3">
                {!view.room.isPublic && <SelfieButton has={!!me.photo} />}
                {!game && <ColorPicker players={view.room.players.filter((p) => !p.bot)} meId={me.id} />}
              </div>
            </details>
          )}
          <Earned />
        </section>
      )}
      {finished && game && (
        <section className={`ov mt-5 ${iWon ? 'is-win' : 'is-loss'}`}>
          <span className="ov-kicker">{iWon ? 'Victory' : me.role ? 'Defeat' : 'Game over'}</span>
          <h1 className="ov-title">{game.winner === 'mrx' ? 'Mr. X got away' : 'Mr. X is caught'}</h1>
          <p className="ov-reveal">
            Mr. X was <b>{view.room.players.find((p) => p.id === game.mrxPlayerId)?.name ?? 'unknown'}</b>
          </p>
          {game.winReason && <p className="ov-reason">{game.winReason}</p>}
          <div className="ov-meta">
            <span><b>{game.round}</b> rounds</span>
            {view.room.records.at(-1) && <span><b>{Math.max(1, Math.round(view.room.records.at(-1)!.durationMs / 60000))}</b> min</span>}
            <span><b>{Object.keys(game.detectives).length}</b> detectives</span>
          </div>
          <div className="ov-me">
            <Avatar id={me.avatar} photo={me.photo} size={36} tone={me.role === 'mrx' ? 'dark' : 'brass'} />
            <span>{me.name}{isHost ? ' · host' : ''}</span>
          </div>
          <div className="mt-4 grid w-full gap-2">
            <button className="btn btn-primary w-full" onClick={() => setRecapOpen(true)}>
              <Icon name="play" /> Replay, stats and awards
            </button>
            <Rematch view={view} meId={meId} />
            <Link to="/support" className="text-sm font-semibold text-slate underline">Enjoyed the game? Say thanks</Link>
          </div>
          <Earned />
        </section>
      )}

      <div className="mt-5 grid gap-3">
        <InviteBar code={view.room.code} roomName={view.room.name} />
        <KickVotes view={view} meId={meId} />
      </div>

      <div className="mt-5 grid grid-cols-3 rounded-xl border border-line bg-black/20 p-1" role="tablist" aria-label="Room">
        {tabs.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`!min-h-[40px] rounded-lg text-sm font-semibold transition ${tab === id ? 'bg-[var(--lc-gold,#f2c230)] text-[#1a1407]' : 'text-slate'}`}>
            {label}
            {id === 'lobby' && seated.length > 0 && <span className="ml-1.5 font-mono text-xs opacity-70">{readyCount}/{seated.length}</span>}
          </button>
        ))}
      </div>

      <motion.div key={tab} className="mt-3 grid gap-3" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
        {tab === 'lobby' && (
          <>
            <PlayerList view={view} meId={meId} isHost={isHost} />
            {!finished && <ReadyBar view={view} meId={meId} />}
            {isHost && !finished && <div className="panel p-3 text-left"><HostControls view={view} meId={meId} part="start" /></div>}
            {isHost && !finished && (
              <details className="wr-fold">
                <summary>Who is Mr. X?</summary>
                <div className="mt-3"><RolesCard view={view} /></div>
              </details>
            )}
            <p className="wr-sum">
              {MAP_OPTIONS.find((m) => m.id === view.room.mapId)?.label ?? 'Map'} · {view.room.rules.rounds} rounds · {view.room.rules.timer.enabled ? `${view.room.rules.timer.detectiveSeconds}s a move` : 'no clock'}
              {view.room.rules.variety?.junior ? ' · Junior' : ''}{view.room.rules.variety?.twists ? ' · Twists' : ''}{view.room.rules.variety?.decoy ? ' · Decoy' : ''}
              {' · '}<button type="button" className="underline" onClick={() => setTab('settings')}>{isHost ? 'Change' : 'See rules'}</button>
            </p>
            {!isHost && !finished && !view.room.hostConnected && <p className="text-center text-xs font-semibold text-slate">The host seems to be away. If they do not come back, the room passes to another player.</p>}
          </>
        )}
        {tab === 'settings' && !finished && me.approved && <NarratorHint />}
        {tab === 'settings' && (isHost ? <div className="panel p-3 text-left"><HostControls view={view} meId={meId} part="options" /></div> : <SettingsBoard view={view} />)}
        {tab === 'chat' && <RoomChat view={view} meId={meId} />}
      </motion.div>

      {!finished && (
        <details className="mt-4 rounded-xl border border-line px-3 py-2">
          <summary className="cursor-pointer text-sm font-semibold text-slate">How to play</summary>
          <div className="mt-3">
            <RulesGuide rules={view.room.rules} compact />
          </div>
        </details>
      )}
      <button className="btn btn-outline mt-4 w-full safe-bottom" onClick={async () => { await leave(); nav('/'); }}>
        Leave room
      </button>
      <img className="wr-sky" src="/art/skyline.webp" alt="" draggable={false} />
    </div>
    </div>
  );
}

// ----------------------------------------------------------------------------------------------
// DASHBOARD
// ----------------------------------------------------------------------------------------------

function Dashboard({ view, meId }: { view: ClientView; meId: string }) {
  const { move, doubleMove, toast, team, say, marks, mark, ready, fx, leave } = useGame();
  const room = view.room;
  const wide = useWide();
  const [speaking, setSpeaking] = useState(speakEnabled());
  const spoken = useRef(view.room.game?.events.length ?? 0);
  const game = room.game!;
  const isX = game.mrxPlayerId === meId;
  const myTurn = game.phase === 'playing' && game.activePlayerId === meId;
  const myStation = isX ? view.mrxPrivate?.station ?? null : game.detectives[meId].station;
  const myTickets = isX ? view.mrxPrivate?.tickets : game.detectives[meId].tickets;
  const options = view.legalMoves ?? [];
  const boardRef = useRef<BoardHandle>(null);
  const [tab, setTab] = useState<Tab>('map');
  const [dest, setDest] = useState<number | null>(null);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(false);
  // The host pressed Start: buzz, chime and flash so nobody misses it.
  const [starting, setStarting] = useState(() => game.phase === 'playing' && game.round === 1 && game.mrx.log.length === 0 && game.movedThisRound.length === 0);
  useEffect(() => {
    if (!starting) return;
    haptic('turn');
    sfx.yourTurn();
    const t = setTimeout(() => setStarting(false), 1700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [nudge, setNudge] = useState(false);
  const wasMyTurn = useRef(false);
  const seenEvents = useRef(game.events.length);
  const [reveal, setReveal] = useState<number | null>(null);
  const [showDetectives, setShowDetectives] = useState(true);
  const [plan, setPlan] = useState(false);
  const [planStation, setPlanStation] = useState<number | null>(null);
  const [reactOpen, setReactOpen] = useState(false);
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [playersOpen, setPlayersOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setLeaveAsk(false);
      setMoreOpen(false);
      setReactOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const nav = useNavigate();
  const [moreOpen, setMoreOpen] = useState(false);
  const [teamSeen, setTeamSeen] = useState(0);
  const [coach, setCoach] = useState(() => {
    try {
      return localStorage.getItem('sy.coach.v1') !== '1';
    } catch {
      return true;
    }
  });
  const closeCoach = () => {
    setCoach(false);
    try {
      localStorage.setItem('sy.coach.v1', '1');
    } catch {
      /* ignore */
    }
  };
  const pings = useTeamPings(team, game.detectiveOrder, room.players, !isX);
  const [showClues, setShowClues] = useState(false);
  const [dblAsk, setDblAsk] = useState(false);
  // Detectives: where could Mr. X be? Worked out from the same public clues the computer players use.
  const possibleSet = useMemo(() => (!isX && showClues ? possibleFromPublic(game, room.rules.mrxStartStations.map((id) => stationOn(room.mapId, id)), board) : undefined), [isX, showClues, game, room.rules.mrxStartStations, room.mapId]);
  // Mr. X: which detectives could land on his station next move, and which of his options are unsafe?
  const threats = isX && game.phase === 'playing' && view.mrxPrivate ? threatsTo(view.mrxPrivate.station, game) : [];
  const unsafe = useMemo(() => (isX ? new Set(options.filter((o) => threatsTo(o.to, game).length > 0).map((o) => o.to)) : new Set<number>()), [options, game, isX]);
  useEffect(() => {
    if (isX && myTurn && threats.length > 0) haptic('danger');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myTurn, game.version]);
  const prevTeam = useRef(team.length);
  useEffect(() => {
    if (team.length > prevTeam.current && team[team.length - 1]?.playerId !== meId) haptic('message');
    prevTeam.current = team.length;
  }, [team.length, meId]);

  useEffect(() => {
    if (game.events.length < seenEvents.current) seenEvents.current = game.events.length;
    const fresh = game.events.slice(seenEvents.current);
    seenEvents.current = game.events.length;
    for (const e of fresh) {
      if (e.type === 'mrx_revealed' && !isX) {
        sfx.reveal();
        haptic('reveal');
        setReveal(e.station);
        setTimeout(() => setReveal(null), 6000);
      } else if (e.type === 'mrx_moved' && !e.revealed && !isX) {
        sfx.hidden();
        haptic('tick');
      }
      else if (e.type === 'detective_moved' || e.type === 'mrx_moved') {
        playTransport(e.ticket);
        haptic('move');
      }
      else if (e.type === 'game_over') {
        const win = (e.winner === 'mrx') === isX;
        const stinger = () => (win ? sfx.win() : sfx.lose());
        if (e.winner === 'detectives') {
          sfx.caught();
          haptic('lose');
          setTimeout(() => {
            stinger();
            haptic(win ? 'win' : 'lose');
          }, 1100);
        } else {
          stinger();
          haptic(win ? 'win' : 'lose');
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.events.length]);

  useEffect(() => {
    if (myTurn && !wasMyTurn.current) {
      sfx.yourTurn();
      haptic('turn');
      setTab('map');
    }
    if (!myTurn && wasMyTurn.current && myStation) {
      const st = myStation;
      setTimeout(() => !document.hidden && boardRef.current?.centerOn(st), 900);
    }
    wasMyTurn.current = myTurn;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myTurn]);

  // A new board state always starts a fresh selection: no stale highlight can survive a turn change.
  useEffect(() => {
    setDest(null);
    setTicket(null);
  }, [game.version]);

  const destOptions = useMemo(() => options.filter((o) => o.to === dest), [options, dest]);
  const destTickets = useMemo(() => {
    const set = new Set<Ticket>();
    for (const o of destOptions) for (const t of o.tickets) set.add(t);
    return [...set];
  }, [destOptions]);
  useEffect(() => {
    setTicket(destTickets.length === 1 ? destTickets[0] : null);
  }, [destTickets]);

  const chooseDestination = (to: number) => {
    haptic('select');
    setDest(to);
    if (myStation) boardRef.current?.ensureVisible([myStation, to], 190);
  };
  /** Frames the player and every station they can reach, so the glowing choices are always readable. */
  const frameOptions = () => {
    if (!myStation) return;
    const ids = [myStation, ...options.map((o) => o.to)];
    if (ids.length > 1) boardRef.current?.fitStations(ids, 110);
    else boardRef.current?.focus(myStation, 0.9);
  };
  const cancel = () => {
    setDest(null);
    setTicket(null);
    frameOptions();
  };
  // Not my turn on arrival (or after a reload): open on my own station, not the whole of London.
  useEffect(() => {
    const t = setTimeout(() => {
      if (!myTurn && myStation) boardRef.current?.focus(myStation, 0.8);
    }, 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const frameKey = `${game.version}:${myTurn}:${tab}:${plan}`;
  useEffect(() => {
    if (!myTurn || plan || tab !== 'map') return;
    // Twice: once the sheet has slid in, and again after layout and overlays have fully settled.
    // A hand on the map always wins: once the player has touched it, the automatic framing stops for this turn
    // instead of snapping the map back mid-drag (which felt like the map was locked).
    let touched = false;
    const onTouch = () => {
      touched = true;
    };
    window.addEventListener('pointerdown', onTouch, true);
    // One calm framing, after the previous mover's token has finished sliding. Framing twice made the map jump.
    const t1 = setTimeout(() => !touched && !document.hidden && frameOptions(), 850);
    const t2 = 0 as unknown as ReturnType<typeof setTimeout>;
    return () => {
      window.removeEventListener('pointerdown', onTouch, true);
      clearTimeout(t1);
      clearTimeout(t2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameKey]);
  const chosen: MoveOption | undefined = destOptions.find((o) => ticket && o.tickets.includes(ticket));

  // Confirm starts a short countdown so a slip of the finger can still be undone.
  useEffect(() => {
    if (!pending) return;
    const t = setTimeout(() => {
      setPending(false);
      void submit();
    }, 2000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending]);
  useEffect(() => {
    setPending(false);
    setNudge(false);
  }, [game.version]);
  // A gentle nudge if nothing has happened for a while on your turn.
  useEffect(() => {
    if (!myTurn || dest !== null) return setNudge(false);
    const t = setTimeout(() => {
      setNudge(true);
      haptic('warn');
    }, 30000);
    return () => clearTimeout(t);
  }, [myTurn, dest, game.version]);

  const submit = async () => {
    if (dest === null || !ticket || busy) return;
    setBusy(true);
    const r = await move(game.version, dest, ticket);
    setBusy(false);
    if (!r.ok) {
      toast('error', r.error);
      haptic('error');
      fun.error();
    } else {
      haptic('confirm');
    }
  };

  const tokens: TokenSpec[] = game.detectiveOrder
    .filter((id) => showDetectives || id === meId)
    .map((id) => ({
      id,
      station: game.detectives[id].station,
      color: detectiveColor(game.detectiveOrder, id),
      label: String(game.detectiveOrder.indexOf(id) + 1),
      kind: 'detective' as const,
      active: id === meId,
      callout: id === meId ? 'YOU' : undefined,
      name: playerName(room.players, id),
      role: id === meId ? 'You' : `Detective ${game.detectiveOrder.indexOf(id) + 1}`,
      status: game.activePlayerId === id ? 'to move' : game.movedThisRound.includes(id) ? 'moved this round' : 'waiting',
    }));
  if (isX && myStation) tokens.push({ id: 'me-x', station: myStation, color: '#0a0a0a', label: 'X', kind: 'mrx', active: true, callout: 'YOU', name: 'You (Mr. X)' });
  else if (!isX && game.mrx.lastRevealed) tokens.push({ id: 'ghost', station: game.mrx.lastRevealed.station, color: '#0a0a0a', label: 'X', kind: 'ghost', name: playerName(room.players, game.mrxPlayerId), role: `Mr. X, last revealed round ${game.mrx.lastRevealed.round}` });
  if (!isX && game.mrx.sighting) tokens.push({ id: 'sighting', station: game.mrx.sighting.station, color: '#0a0a0a', label: '?', kind: 'ghost', callout: 'WITNESS?', name: 'A witness report', role: `Round ${game.mrx.sighting.round}: it may be true, or one of his tricks` });
  const trail = game.mrx.log.filter((e) => e.revealed && typeof e.from === 'number').map((e) => e.from!);
  const activeName = game.activePlayerId ? playerName(room.players, game.activePlayerId) : '';
  const nextReveal = isX ? view.mrxPrivate?.nextReveal : game.revealRounds.filter((r) => r >= game.round)[0];
  const revealNow = isX && game.revealRounds.includes(game.round);

  const roundsLeft = game.rounds - game.round + 1;
  const finale = game.phase === 'playing' && roundsLeft <= 3;
  const status: [IconName, string] =
    game.phase === 'paused'
      ? ['pause', 'The host paused the game']
      : myTurn
        ? isX
          ? game.mrx.doubleMoveInProgress
            ? ['double', 'Double move: make your second move']
            : revealNow
              ? ['eye', 'Your move. The station you leave is revealed']
              : ['mrx', 'Your move. Stay hidden']
          : ['detective', 'Your turn to move']
        : game.turn === 'mrx'
          ? ['mrx', isX ? 'Mr. X is moving' : 'Mr. X is making a hidden move']
          : ['history', `${activeName} is thinking`];

  // The narrator: a voice that calls out each move, for the people who play with their eyes on the table.
  useEffect(() => {
    if (game.events.length < spoken.current) spoken.current = game.events.length;
    const fresh = game.events.slice(spoken.current);
    spoken.current = game.events.length;
    const how = (t: string) => (t === 'underground' ? 'by underground' : t === 'black' ? 'using a hidden ticket' : `by ${t}`);
    for (const e of fresh) {
      if (e.type === 'detective_moved') speak(`${playerName(room.players, e.playerId)} moved ${how(e.ticket)}`);
      else if (e.type === 'mrx_moved') speak(`Mr. X moved ${how(e.ticket)}`);
      else if (e.type === 'mrx_revealed') speak(`Mr. X was seen at station ${e.station}`);
      else if (e.type === 'game_over') speak(e.winner === 'mrx' ? 'Mr. X escapes' : 'The detectives win');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.events.length]);
  const near = reveal !== null ? nearMiss(game, room.players, reveal) : null;

  const myAvatar = room.players.find((p) => p.id === meId)?.avatar ?? 'detective';
  const drawKey = `sy.draw.${room.code}.${game.startedAt}.${meId}`;
  const [drawn, setDrawn] = useState(() => {
    try {
      return localStorage.getItem(drawKey) === '1';
    } catch {
      return false;
    }
  });
  const roleKey = `sy.role.${room.code}.${game.startedAt}.${meId}`;
  const [roleSeen, setRoleSeen] = useState(() => {
    try {
      return localStorage.getItem(roleKey) === '1';
    } catch {
      return false;
    }
  });
  const atStart = myStation !== null && game.phase === 'playing' && game.round === 1 && (isX ? game.mrx.log.length === 0 : !game.movedThisRound.includes(meId));
  const showRole = !roleSeen && atStart;
  const showDraw = !drawn && atStart && !showRole;
  // Once my role card and draw are finished, computer players may begin.
  const readySent = useRef('');
  useEffect(() => {
    const key = `${room.code}:${game.startedAt}`;
    if (!showRole && !showDraw && readySent.current !== key) {
      readySent.current = key;
      void ready();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showRole, showDraw]);
  const finishRole = () => {
    setRoleSeen(true);
    try {
      localStorage.setItem(roleKey, '1');
    } catch {
      /* ignore */
    }
  };
  const finishDraw = () => {
    setDrawn(true);
    fun.magic();
    try {
      localStorage.setItem(drawKey, '1');
    } catch {
      /* ignore */
    }
  };

  const [follow, setFollow] = useState(() => {
    try {
      return localStorage.getItem('sy.follow') !== '0';
    } catch {
      return true;
    }
  });
  const chase = useChaseCamera({ boardRef, game, players: room.players, enabled: follow, blocked: myTurn || plan || starting || showRole || showDraw || tab !== 'map' || game.phase !== 'playing' });
  const isHost = room.hostPlayerId === meId;

  return (
    <div className="fixed inset-0 z-0 flex w-full min-w-0 max-w-full flex-col overflow-hidden bg-night">
      <AnimatePresence>
        {starting && (
          <motion.div key="starting" initial={{ opacity: 0, scale: 1.1 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-[#ffd600] text-center text-[#11100f]">
            <div className="text-sm font-black uppercase tracking-[0.3em]">Get ready</div>
            <div className="display mt-2 text-6xl">The chase begins!</div>
            <div className="mt-3 px-8 text-lg font-semibold">Hold your phone. Your secret role is next.</div>
          </motion.div>
        )}
      </AnimatePresence>
      {myTurn && <div className="turn-pulse pointer-events-none fixed inset-0 z-[35]" aria-hidden />}
      <RevealBanner reveal={reveal !== null ? { station: reveal, round: game.round } : null} near={near} />
      <ReactionLayer fx={fx} />
      <AnimatePresence>
        {showRole && <RoleReveal key="role" isX={isX} detectiveNumber={game.detectiveOrder.indexOf(meId) + 1} color={detectiveColor(game.detectiveOrder, meId)} rounds={game.rounds} others={(isX ? game.detectiveOrder : game.detectiveOrder.filter((d) => d !== meId)).map((d) => playerName(room.players, d))} onDone={finishRole} />}
        {showDraw && myStation !== null && (
          <StartDraw
            title={isX ? 'Your secret hideout' : 'Your starting station'}
            subtitle={isX ? 'Drawn only for you' : 'Randomised by the server'}
            privateNote={isX ? 'Only you can see this. Do not show your screen.' : undefined}
            items={[{ id: meId, label: playerName(room.players, meId), avatar: myAvatar, color: isX ? '#1b1b1b' : detectiveColor(game.detectiveOrder, meId), station: myStation }]}
            onDone={finishDraw}
          />
        )}
      </AnimatePresence>
      {view.room.kickVotes.length > 0 && (
        <div className="pointer-events-auto fixed inset-x-2 top-2 z-[45] mx-auto max-w-md"><KickVotes view={view} meId={meId} /></div>
      )}
      <header className="border-b border-line bg-night-2 px-3 pb-2 pt-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Avatar id={myAvatar} size={36} tone={isX ? 'dark' : 'brass'} />
            <div>
              <div className="text-sm font-semibold leading-tight">{playerName(room.players, meId)}</div>
              <div className="text-xs text-slate">{isX ? 'Mr. X, the fugitive' : `Detective ${game.detectiveOrder.indexOf(meId) + 1}`}</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 rounded-2xl border border-line bg-black/15 p-1">
            <button className="btn-icon !h-9 !w-9" aria-label="Leave or go home" title="Leave or go home" onClick={() => { haptic('tap'); setLeaveAsk(true); }}>
              <Icon name="exit" size={18} />
            </button>
            <button className="btn-icon !h-9 !w-9 text-lg leading-none" aria-label="Send an emote" title="Send an emote" aria-expanded={reactOpen} onClick={() => { haptic('tap'); setReactOpen((o) => !o); }}>
              <Icon name="smile" size={20} />
            </button>
            <ComfortButton onHelp={() => setCoach(true)} />
            </div>
            <button className="btn btn-outline !hidden !min-h-0 !px-3 !py-2 xl:!inline-flex" aria-expanded={moreOpen} onClick={() => { haptic('toggle'); fun.whoosh(); setMoreOpen((o) => !o); }}>
              <Icon name="settings" size={18} /> More
            </button>
            <div className="text-right">
              <div className="eyebrow">{isX ? 'Secret' : 'Station'}</div>
              <div className="display text-2xl leading-none text-brass-2">{myStation ?? '?'}</div>
            </div>
            <div className="text-right">
              <div className="eyebrow">Round</div>
              <div className="display text-2xl leading-none">
                {game.round}
                <span className="text-sm text-slate">/{game.rounds}</span>
              </div>
            </div>
          </div>
        </div>
        <div className={`mt-2 flex items-center gap-2 rounded-lg px-3 py-2.5 text-lg font-black leading-tight ${myTurn ? 'bg-brass text-[#1a1407]' : 'border border-line-dark bg-night-3 text-ivory'}`}>
          <Icon name={status[0]} size={26} /> <span className="flex-1">{status[1]}{!myTurn && game.phase === 'playing' && game.turn !== 'mrx' ? <span className="think-dots" aria-hidden><i /><i /><i /></span> : null}</span>
          <TicketTrail log={game.mrx.log} max={4} className="max-w-[6rem] flex-wrap" />
          {game.turnDeadline !== null && <ClockRing deadline={game.turnDeadline} serverTime={view.serverTime} pausedAt={game.pausedAt} warning={room.rules.timer.warningSeconds} total={turnTotal(room.rules.timer, game.turn, game.mrx.doubleMoveInProgress, false)} label={myTurn ? 'your clock' : 'turn clock'} size={myTurn ? 60 : 46} sound={myTurn} />}
        </div>
        {finale && (
          <div className={`finale-chip ${roundsLeft === 1 ? 'is-last' : ''}`} role="status">
            {roundsLeft === 1 ? (isX ? 'Last round. Survive it and you escape.' : 'Last round. Catch him now.') : `${roundsLeft} rounds left. ${isX ? 'Keep running.' : 'Close in.'}`}
          </div>
        )}
        <RoundRail game={game} />
        {/* Only worth showing for somebody else's turn: your own clock is the big ring above. */}
        {!myTurn && <div className="mt-2"><AfkBar view={view} /></div>}
      </header>

      <main className="relative flex min-h-0 flex-1">
        {/*
          On a laptop or a tablet there is room for the feed beside the board, which is where it
          belongs: you can watch the chase and read what happened without leaving the map. On a phone
          there is not, so it stays behind the Log tab.
        */}
        {tab === 'map' && (
          <aside className="hidden w-72 shrink-0 border-r border-line bg-night-2 p-3">
            <GameLog view={view} className="h-full !border-0 !bg-transparent !p-0" />
          </aside>
        )}
        <div className="relative min-h-0 flex-1">
        {(
          <div className="flex h-full flex-col">
            <div className="relative min-h-0 flex-1">
              <TwistFlash twist={game.twist} />
              <Board
                zone={game.zone}
                ref={boardRef}
                touch
                bare
                cover={wide}
                tokens={tokens}
                options={!plan && myTurn ? options : undefined}
                from={!plan && myTurn ? myStation : null}
                selected={plan ? planStation : dest}
                explore={plan}
                pings={pings}
                marks={!isX ? marks : undefined}
                possible={possibleSet}
                onSelect={plan ? (s) => setPlanStation((c) => (c === s ? null : s)) : myTurn ? chooseDestination : undefined}
                locateStation={myStation}
                highlight={reveal}
                trail={trail}
                className="h-full w-full"
                display={{ names: true }}
                extraControls={
                  <button className="btn-bare" aria-pressed={plan} onClick={() => { setPlan((p) => !p); setPlanStation(null); setDest(null); setTicket(null); }} aria-label="Station explorer">
                    <Icon name="compass" size={24} />Explore
                  </button>
                }
              />
              <ChaseOverlay shot={chase.shot} cine={chase.cine} wipe={chase.wipe} onSkip={chase.stop} />
              <AnimatePresence>{reactOpen && <ReactionTray isX={isX} onClose={() => setReactOpen(false)} />}</AnimatePresence>
              <div className="pointer-events-none absolute left-2 top-2 flex max-w-[70%] flex-col gap-1.5">
                <LogPeek view={view} onOpen={() => setTab('log')} />
                {!isX && game.mrx.lastRevealed && <div className="panel-dark px-2.5 py-1.5 text-xs">Mr. X last seen at <b>{game.mrx.lastRevealed.station}</b> (round {game.mrx.lastRevealed.round})</div>}
                {nextReveal && <div className="panel-dark px-2.5 py-1.5 text-xs">{isX ? 'You surface' : 'Reveal'} on round <b>{nextReveal}</b></div>}
                {isX && threats.length > 0 && <div className="rounded-md border-2 border-bus bg-bus px-2.5 py-1.5 text-xs font-extrabold text-white">Danger: {threats.map((t) => playerName(room.players, t)).join(' and ')} can reach you next move</div>}
                {!isX && showClues && possibleSet && <div className="panel-dark border-2 !border-[#ffb81c] px-2.5 py-1.5 text-xs">Amber rings: Mr. X could be on any of these <b>{possibleSet.size}</b> stations</div>}
              </div>
            </div>

            {plan ? (
              <PlanPanel
                station={planStation}
                myStation={myStation}
                canGo={myTurn && planStation !== null && options.some((o) => o.to === planStation)}
                onPick={(s) => { setPlanStation(s); boardRef.current?.focus(s, 0.75); }}
                onGo={() => { const to = planStation; setPlan(false); setPlanStation(null); if (to !== null) chooseDestination(to); }}
                onPing={isX ? undefined : async () => { if (planStation === null) return; const r = await say(`Look at station ${planStation}`, planStation); if (r.ok) toast('success', 'Pinged your team'); else toast('error', r.error); }}
                onMark={isX ? undefined : (m) => { if (planStation !== null) void mark(planStation, m); }}
                mark={planStation !== null ? marks[String(planStation)] : undefined}
                onClose={() => { setPlan(false); setPlanStation(null); }}
              />
            ) : myTurn ? (
              <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="rounded-t-2xl border-t border-line-dark bg-night-2 px-3 pb-2 pt-2 shadow-[0_-12px_30px_-12px_rgba(0,0,0,0.8)]">
                {dest === null ? (
                  <>
                    <p className="mb-2 text-base font-extrabold text-ivory">
                      {nudge ? 'Take your time. ' : ''}Tap a glowing station on the map
                    </p>
                    <div className="flex w-full min-w-0 gap-2 overflow-x-auto pb-1 scrollbar-thin">
                      {groupOptions(options).map((g) => (
                        <button key={g.to} className={`flex min-h-[64px] shrink-0 flex-col items-center gap-1.5 rounded-lg border-2 bg-night-3 px-4 py-2 active:bg-night-4 ${unsafe.has(g.to) ? 'border-bus' : 'border-line-dark'}`} onClick={() => chooseDestination(g.to)}>
                          <span className="display text-2xl leading-none">{g.to}</span>
                          {unsafe.has(g.to) && <span className="text-xs font-extrabold uppercase text-bus">Danger</span>}
                          <span className="flex gap-1">
                            {g.tickets.map((t) => (
                              <Stamp key={t} kind={t} size={20} />
                            ))}
                          </span>
                        </button>
                      ))}
                      {options.length === 0 && <div className="text-sm text-slate">No legal moves. The host may skip your turn.</div>}
                    </div>
                    {isX && view.canDoubleMove && (
                      <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-brass/40 bg-brass/10 px-3 py-2">
                        <span className="text-sm text-ivory">Double move: two moves in a row.</span>
                        <button
                          className="btn btn-brass !min-h-[44px] shrink-0 !px-3 text-sm"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            const r = await doubleMove(game.version);
                            setBusy(false);
                            if (!r.ok) toast('error', r.error);
                          }}
                        >
                          <Icon name="double" size={14} /> Use
                        </button>
                      </div>
                    )}
                    {isX && view.mrxPrivate?.decoyAvailable && myStation !== null && (
                      <div className="mt-2">
                        <DecoyPicker
                          myStation={myStation}
                          blocked={game.detectiveOrder.map((id) => game.detectives[id].station)}
                          zone={game.zone}
                          onPlant={async (station) => {
                            const r = await emitAuthed('player:decoy', { station });
                            if (!r.ok) toast('error', r.error);
                            else toast('success', `Decoy planted at ${station}. Now make your move.`);
                            return r.ok;
                          }}
                        />
                      </div>
                    )}
                    {game.twist && <div className="mt-2"><TwistBadge kind={game.twist.kind} /></div>}
                    {!isX && game.mrx.sighting && <p className="mt-2 text-sm text-slate">A witness says Mr. X was seen at <b>{game.mrx.sighting.station}</b> on round {game.mrx.sighting.round}. True, or a trick?</p>}
                  </>
                ) : (
                  <>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="flex items-baseline gap-2">
                        <span className="text-sm font-bold uppercase text-slate">Go to</span>
                        <span className="display text-4xl leading-none text-brass-2">{dest}</span>
                      </div>
                      <button className="text-sm font-extrabold underline" onClick={cancel} disabled={busy || pending}>
                        Pick another
                      </button>
                    </div>
                    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.max(1, destTickets.length)}, minmax(0, 1fr))` }}>
                      {destTickets.map((t) => (
                        <div key={t} className="flex min-w-0 flex-col">
                          <TicketCard ticket={t} count={myTickets?.[t] ?? 0} selected={ticket === t} onClick={() => { haptic('select'); setTicket(t); }} compact />
                          <div className="mt-1 text-center text-xs font-semibold text-slate">{TICKET_HELP[t].short}</div>
                        </div>
                      ))}
                    </div>
                    {(
                      <button data-sfx="none" className="btn btn-primary mt-2 w-full !min-h-[56px] text-lg" disabled={busy || !ticket} onClick={() => { haptic('confirm'); void submit(); }}>
                        {busy ? <><Spinner /> Sending move</> : ticket ? <><Icon name="confirm" /> Confirm: go to {dest}</> : 'Choose a ticket'}
                      </button>
                    )}
                    {isX && ticket === 'black' && <p className="mt-2 text-center text-xs text-slate">Detectives will only see a black ticket.</p>}
                  </>
                )}
              </motion.div>
            ) : (
              game.phase !== 'finished' && (
                <div className="border-t border-line bg-night-2 px-4 py-3 text-center text-sm text-slate">
                  {game.phase === 'paused' ? 'Paused by the host.' : <>Waiting for <b className="text-ivory">{game.turn === 'mrx' && !isX ? 'Mr. X' : activeName || 'the next player'}</b>. Your move options will glow on the map when it is your turn.</>}
                </div>
              )
            )}
          </div>
        )}

        {tab !== 'map' && (
          <div className="absolute inset-0 z-30 flex flex-col bg-night">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 className="display text-2xl">{tab === 'tickets' ? 'Your tickets' : tab === 'team' ? 'Detective team chat' : tab === 'trail' ? 'My moves' : 'What happened'}</h2>
              <button className="btn btn-outline !min-h-0 !px-3 !py-2" onClick={() => setTab('map')}>
                <Icon name="cancel" size={16} /> Back to map
              </button>
            </div>
            <div className="min-h-0 flex-1">
        {tab === 'tickets' && myTickets && (
          <div className="h-full overflow-y-auto p-4 scrollbar-thin">
            <h2 className="eyebrow">Your tickets</h2>
            <div className={`mt-3 grid gap-2 ${isX ? 'grid-cols-5' : 'grid-cols-3'}`}>
              {(['taxi', 'bus', 'underground'] as Ticket[]).map((t) => (
                <TicketCard key={t} ticket={t} count={myTickets[t]} compact />
              ))}
              {isX && (
                <>
                  <TicketCard ticket="black" count={myTickets.black} compact />
                  <TicketCard ticket="double" count={myTickets.double} compact />
                </>
              )}
            </div>
            <h2 className="eyebrow mt-6">How tickets work</h2>
            <ul className="mt-2 grid gap-2.5">
              {(isX ? (['taxi', 'bus', 'underground', 'black', 'double'] as Ticket[]) : (['taxi', 'bus', 'underground'] as Ticket[])).map((t) => (
                <li key={t} className="tg-card" style={{ ['--c' as string]: TICKET_COLOR[t] }}>
                  <Stamp kind={t} size={52} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <b className="text-base">{TICKET_LABEL[t]}</b>
                      <span className="tg-chip">{TICKET_HELP[t].short}</span>
                    </div>
                    <p className="mt-1 text-sm leading-snug text-slate">{TICKET_HELP[t].long}</p>
                  </div>
                </li>
              ))}
            </ul>
            {isX && view.mrxPrivate && (
              <>
                <h2 className="eyebrow mt-6">Your secret route</h2>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {view.mrxPrivate.log.length === 0 && <span className="text-sm text-slate">No moves yet.</span>}
                  {view.mrxPrivate.log.map((e) => (
                    <span key={e.round} className={`ticket ticket-${e.ticket} !flex-row items-center gap-1 px-2 py-1 text-xs font-semibold ${e.revealed ? 'outline outline-2 outline-brass' : ''}`} title={`Round ${e.round}${e.revealed ? ` (detectives saw you leave ${e.from})` : ''}`}>
                      {e.round}: <Icon name={TICKET_ICON[e.ticket]} size={13} /> {e.from} to {e.station}
                    </span>
                  ))}
                </div>
                <p className="mt-3 text-xs text-slate">Brass outline: on that round the detectives were shown the station you left. Reveal rounds: {game.revealRounds.join(', ')}.</p>
              </>
            )}
            <h2 className="eyebrow mt-6">Detectives</h2>
            <ul className="mt-2 grid gap-1.5">
              {game.detectiveOrder.map((id, i) => (
                <li key={id} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${id === meId ? 'border-brass bg-brass/10' : 'border-line bg-night-3'}`}>
                  <span className="h-3.5 w-3.5 rounded-full" style={{ background: detectiveColor(game.detectiveOrder, id) }} />
                  <span className="font-semibold">{i + 1}. {playerName(room.players, id)}</span>
                  <span className="ml-auto text-slate">station {game.detectives[id].station}</span>
                </li>
              ))}
            </ul>
            <div className="mt-6"><Legend /></div>
            <h2 className="eyebrow mt-6">Rule pointers</h2>
            <div className="mt-2"><RulesGuide rules={room.rules} compact /></div>
          </div>
        )}

        {tab === 'trail' && isX && <MrXHelper view={view} />}

        {tab === 'team' && !isX && (
          <TeamChat
            team={team}
            meId={meId}
            players={room.players}
            order={game.detectiveOrder}
            onSend={async (t) => { const r = await say(t); if (!r.ok) toast('error', r.error); }}
            onPingMode={() => { setTab('map'); setPlan(true); toast('info', 'Tap a station on the map, then press Ping.'); }}
            onLook={(s) => { setTab('map'); setPlan(true); setPlanStation(s); setTimeout(() => boardRef.current?.focus(s, 0.8), 150); }}
          />
        )}

        {tab === 'log' && (
          <div className="h-full p-4">
            <GameLog view={view} className="h-full" />
          </div>
        )}
            </div>
          </div>
        )}
        </div>
        {/*
          Wide screens have the room for what a phone has to hide behind tabs, so it all sits beside the map:
          the tickets, who is where, and the detectives' talk (or Mr. X's own notes).
        */}
        <aside className="hidden w-[17rem] shrink-0 flex-col gap-4 overflow-y-auto border-l border-line bg-night-2/95 p-3 scrollbar-thin lg:flex" aria-label="Tickets and team">
          {myTickets && (
            <section>
              <div className="eyebrow">Your tickets</div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {(['taxi', 'bus', 'underground'] as Ticket[]).map((t) => (
                  <TicketCard key={t} ticket={t} count={myTickets[t]} compact />
                ))}
                {isX && (
                  <>
                    <TicketCard ticket="black" count={myTickets.black} compact />
                    <TicketCard ticket="double" count={myTickets.double} compact />
                  </>
                )}
              </div>
            </section>
          )}
          <section>
            <div className="eyebrow">Detectives</div>
            <ul className="mt-2 grid gap-1.5">
              {game.detectiveOrder.map((id, i) => (
                <li key={id} className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm ${game.activePlayerId === id ? 'border-brass bg-brass/15' : id === meId ? 'border-brass/50 bg-brass/5' : 'border-line bg-night-3'}`}>
                  <span className="h-3.5 w-3.5 rounded-full ring-2 ring-black/40" style={{ background: detectiveColor(game.detectiveOrder, id) }} />
                  <span className="truncate font-semibold">{i + 1}. {playerName(room.players, id)}{id === meId ? ' (you)' : ''}</span>
                  <span className="ml-auto text-slate">{game.detectives[id].station}</span>
                </li>
              ))}
            </ul>
          </section>
          {isX ? (
            <section className="min-h-0 flex-1">
              <MrXHelper view={view} />
            </section>
          ) : (
            <section className="flex shrink-0 flex-col overflow-hidden rounded-lg border border-line">
              <TeamChat
                compact
                team={team}
                meId={meId}
                players={room.players}
                order={game.detectiveOrder}
                onSend={async (t) => { const r = await say(t); if (!r.ok) toast('error', r.error); }}
                onPingMode={() => { setTab('map'); setPlan(true); toast('info', 'Tap a station on the map, then press Ping.'); }}
            onLook={(s) => { setTab('map'); setPlan(true); setPlanStation(s); setTimeout(() => boardRef.current?.focus(s, 0.8), 150); }}
              />
            </section>
          )}
          <section className="flex shrink-0 flex-col" aria-label="Room chat">
            <RoomChat view={view} meId={meId} />
          </section>
        </aside>
      </main>

      <nav className="game-nav relative mx-2 mb-[max(8px,env(safe-area-inset-bottom))] mt-1 grid shrink-0 grid-cols-4 rounded-2xl border border-line bg-night-2 p-1 shadow-[0_10px_30px_-10px_rgba(0,0,0,.7)] xl:hidden" aria-label="Game menu">
        {(
          [
            ['map', 'Map', 'map', false, 0],
            ['tickets', 'Tickets', 'ticket', false, 0],
            ...(isX ? [['trail', 'My moves', 'mrx', threats.length > 0, 0]] : [['team', 'Team chat', 'users', false, Math.max(0, team.length - teamSeen)]]),
          ] as Array<[Tab, string, IconName, boolean, number]>
        ).map(([id, label, icon, danger, unread]) => (
          <button
            key={id}
            aria-current={tab === id}
            onClick={() => {
              setMoreOpen(false);
              setTab(id);
              if (id === 'team') setTeamSeen(team.length);
              if (id === 'map') boardRef.current?.fit();
            }}
            className={`relative flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl text-[12px] font-semibold transition-colors ${tab === id && !moreOpen ? 'text-[#1a1407]' : 'text-ivory'}`}
          >
            {tab === id && !moreOpen && <motion.span layoutId="navpill" className="absolute inset-0 -z-0 rounded-xl bg-brass" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
            <span className="relative z-10 flex flex-col items-center gap-0.5"><Icon name={icon} size={22} />
            {label}</span>
            {(danger || unread > 0) && (
              <span className="absolute right-[22%] top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-night bg-bus px-1 text-xs font-black text-white">{unread > 0 ? unread : '!'}</span>
            )}
          </button>
        ))}
        <button aria-expanded={moreOpen} onClick={() => { haptic('toggle'); fun.whoosh(); setMoreOpen((o) => !o); }} className={`relative flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl text-[12px] font-semibold transition-colors ${moreOpen ? 'text-[#1a1407]' : 'text-ivory'}`}>
          {moreOpen && <motion.span layoutId="navpill" className="absolute inset-0 rounded-xl bg-brass" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
          <span className="relative z-10 flex flex-col items-center gap-0.5"><Icon name="settings" size={22} />
          More</span>
        </button>
      </nav>

      <AnimatePresence>
        {moreOpen && (
          <>
            <motion.div key="more-bg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-40 bg-black/60-[2px]" onClick={() => setMoreOpen(false)} />
            {/*
              The sheet arrives on a spring and can be thrown back down with a thumb, the way a phone
              sheet should. Dragging only goes downwards, and a flick counts as well as a long drag.
            */}
            <motion.div
              key="more"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 420, damping: 38, mass: 0.8 }}
              drag="y"
              dragDirectionLock
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.45 }}
              onDragEnd={(_e, info) => {
                if (info.offset.y > 120 || info.velocity.y > 650) {
                  haptic('tap');
                  setMoreOpen(false);
                }
              }}
              className="panel-dark fixed inset-x-0 bottom-0 z-50 max-h-[80dvh] overflow-y-auto rounded-t-2xl p-3 pb-6 lg:inset-x-auto lg:bottom-6 lg:right-6 lg:w-[26rem] lg:rounded-2xl"
            >
              <div className="mx-auto mb-2 h-1.5 w-11 rounded-full bg-ivory/35" aria-hidden />
              <div className="mb-2 flex items-center justify-between">
                <div className="display text-2xl">More</div>
                <button className="btn-icon !h-9 !w-9" aria-label="Close" onClick={() => setMoreOpen(false)}>
                  <Icon name="cancel" size={16} />
                </button>
              </div>
              <div className="grid gap-2">
                {(
                  [
                    ['compass', 'Where could I go?', 'Tap stations to see their connections', () => { setPlan(true); setPlanStation(null); setDest(null); setTicket(null); setTab('map'); }, false],
                    ...(!isX ? [['eye', showClues ? 'Hide: where could Mr. X be?' : 'Where could Mr. X be?', 'Rings the stations he might be on', () => setShowClues((v) => !v), showClues] as const, ['users', showDetectives ? 'Hide other detectives' : 'Show other detectives', 'Declutter the map', () => setShowDetectives((v) => !v), false] as const] : []),
                    ['users', 'Players', 'See everyone, add friends, vote someone out', () => setPlayersOpen(true), false],
                    ['sound', speaking ? 'Narrator: on' : 'Narrator: off', speechSupported() ? 'A voice calls out every move' : 'This browser cannot speak', () => { if (!speechSupported()) return; const v = !speaking; setSpeakEnabled(v); setSpeaking(v); if (v) speak('Announcements on'); }, speaking],
                    ['camera', follow ? 'Follow the action: on' : 'Follow the action: off', 'The map zooms to each move you are watching', () => { const v = !follow; setFollow(v); if (!v) chase.stop(); try { localStorage.setItem('sy.follow', v ? '1' : '0'); } catch { /* ignore */ } }, follow],
                    ...((chase.shot || chase.cine) ? [['camera', 'Skip the camera', 'End the cinematic shot right now', () => chase.stop(), false] as const] : []),
                    ['legend', 'How to play', 'A quick reminder of the rules', () => setCoach(true), false],
                  ] as Array<readonly [IconName, string, string, () => void, boolean]>
                ).map(([icon, title, hint, fn, on]) => (
                  <button key={title} onClick={() => { fn(); if (!/^(Narrator|Follow)/.test(title)) setMoreOpen(false); }} className={`flex items-center gap-3 rounded-lg border-2 px-3 py-3 text-left ${on ? 'border-brass bg-brass/20' : 'border-line-dark bg-night-3'}`}>
                    <Icon name={icon} size={26} />
                    <span className="min-w-0">
                      <span className="block text-base font-extrabold">{title}</span>
                      <span className="block text-xs text-slate">{hint}</span>
                    </span>
                  </button>
                ))}
              </div>
              <div className="mt-4"><RoomChat view={view} meId={meId} /></div>
              <div className="mt-4"><KickVotes view={view} meId={meId} /></div>
              <div className="mt-4"><div className="eyebrow mb-1">Players</div><PlayerList view={view} meId={meId} isHost={isHost} /></div>
              {isHost && <div className="mt-4"><HostControls view={view} meId={meId} /></div>}
              <button className="btn btn-outline mt-4 w-full" onClick={() => { setMoreOpen(false); setLeaveAsk(true); }}>
                Leave the game
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {playersOpen && (
          <motion.div key="players" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 p-3 sm:items-center" onClick={() => setPlayersOpen(false)}>
            <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} className="panel max-h-[85dvh] w-full max-w-md overflow-y-auto p-4 text-left" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Players">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="display text-2xl">Players</h2>
                <button className="btn btn-primary !min-h-[40px] !px-4 text-sm" onClick={() => setPlayersOpen(false)}>Close</button>
              </div>
              <PlayerList view={view} meId={meId} isHost={isHost} />
              <p className="mt-3 text-xs text-slate">Voting someone out needs at least 3 players and a majority of the others.</p>
            </motion.div>
          </motion.div>
        )}
        {leaveAsk && (
          <motion.div key="leave" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 p-4 sm:items-center" onClick={() => setLeaveAsk(false)}>
            <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 30 }} className="panel w-full max-w-sm p-5 text-center" onClick={(e) => e.stopPropagation()}>
              <h2 className="display text-2xl">Leave the game?</h2>
              <p className="mt-2 text-sm text-slate">Go home and come back later, or leave for good. The others carry on either way.</p>
              <div className="mt-4 grid gap-2">
                <button className="btn btn-primary" disabled={leaving} onClick={() => { setLeaving(true); window.setTimeout(() => nav('/'), 350); }}>{leaving ? 'Going home…' : 'Back to home (keep my seat)'}</button>
                <button className="btn btn-outline" disabled={leaving} onClick={async () => { setLeaving(true); try { await leave(); } finally { nav('/'); } }}>{leaving ? 'Leaving…' : 'Leave the game'}</button>
                <button className="btn btn-outline" disabled={leaving} onClick={() => setLeaveAsk(false)}>Cancel</button>
                {leaving && <div className="loadbar" role="progressbar" aria-label="Leaving the game"><i /></div>}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {dblAsk && (
          <motion.div key="dbl" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[58] flex items-center justify-center bg-black/70 p-5">
            <div className="panel w-full max-w-sm p-5 text-center">
              <Icon name="double" size={40} className="mx-auto text-brass" />
              <h2 className="display mt-2 text-2xl">Play a double move?</h2>
              <p className="mt-2 text-sm text-slate">You will make two moves in a row before the detectives move. You have {view.mrxPrivate?.tickets.double ?? 0} double ticket{(view.mrxPrivate?.tickets.double ?? 0) === 1 ? '' : 's'} left.</p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button className="btn btn-outline" onClick={() => setDblAsk(false)}>
                  Not now
                </button>
                <button
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    const r = await doubleMove(game.version);
                    setBusy(false);
                    setDblAsk(false);
                    if (!r.ok) {
                      toast('error', r.error);
                      haptic('error');
                    } else haptic('confirm');
                  }}
                >
                  <Icon name="double" /> Use it
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{coach && !showDraw && !showRole && <Coach isX={isX} onClose={closeCoach} />}</AnimatePresence>
    </div>
  );
}

function groupOptions(options: MoveOption[]): Array<{ to: number; tickets: Ticket[] }> {
  const m = new Map<number, Set<Ticket>>();
  for (const o of options) {
    const s = m.get(o.to) ?? new Set<Ticket>();
    for (const t of o.tickets) s.add(t);
    m.set(o.to, s);
  }
  return [...m.entries()].map(([to, set]) => ({ to, tickets: [...set] })).sort((a, b) => a.to - b.to);
}
