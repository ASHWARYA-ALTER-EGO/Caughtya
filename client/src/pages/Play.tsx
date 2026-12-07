import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { StartDraw } from '../components/StartDraw';
import { Recap } from '../components/Recap';
import { PhoneEnd } from '../components/PhoneEnd';
import { Coach } from '../components/Coach';
import { PlanPanel } from '../components/PlanPanel';
import { TeamChat, useTeamPings } from '../components/TeamChat';
import { ReactionTray } from '../components/Reactions';
import { ComfortButton } from '../components/Comfort';
import { Stamp } from '../components/Stamp';
import { RoleReveal } from '../components/RoleReveal';
import { MrXHelper, threatsTo } from '../components/MrXHelper';
import { haptic } from '../lib/haptics';
import { board, possibleFromPublic, stationOn, TWISTS } from '@sy/shared';
import { fun } from '../lib/fun';
import type { ClientView, MoveOption, Ticket } from '@sy/shared';
import { Board, Legend, type BoardHandle, type TokenSpec } from '../components/Board';
import { Avatar, Icon, type IconName } from '../components/icons';
import { RulesGuide } from '../components/RulesGuide';
import { ClockRing, turnTotal, useCountdown } from '../components/Timer';
import { speakNow, speechSupported } from '../lib/speech';
import { TicketTrail } from '../components/TicketTrail';
import { Footprints } from '../components/Flare';
import { HatIcon } from '../components/Hat';
import { ConnectionDot, Logo, Spinner, TicketCard } from '../components/ui';
import { detectiveColor, playerName, TICKET_HELP, TICKET_ICON, TICKET_LABEL } from '../lib/format';
import { playTransport, sfx, transportSfx } from '../lib/sound';
import { useGame } from '../socket';
import { useKeepAwake } from '../lib/wake';
import { EventLog } from './TV';
import { emitAuthed } from '../socket';
import { MainPhone } from '../components/MainPhone';
import { DecoyPicker, Screensaver, SelfieButton, SquadName, TwistBadge, TwistFlash, useAutoPhoto } from '../components/Extras';

type Tab = 'map' | 'tickets' | 'team' | 'log' | 'trail';

export default function Play() {
  useKeepAwake();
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
  // One device only: the TV plays every turn, so the phone rests.
  // Game over: every phone shows the result and the highlight reel, even in one-device mode.
  if (game?.phase === 'finished') return <PhoneEnd view={view} meId={me.id} />;
  if (view.room.oneDevice) return view.room.mainDevice === me.id ? <MainPhone view={view} me={me} /> : <Screensaver me={me} where={view.room.players.find((p) => p.id === view.room.mainDevice)?.name} />;
  if (!game || !(game.mrxPlayerId === me.id || game.detectives[me.id])) {
    return <WaitingRoom view={view} meId={me.id} leave={leave} />;
  }
  return <Dashboard view={view} meId={me.id} />;
}

function Center({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-full flex-col items-center justify-center p-6 text-center">{children}</div>;
}

function WaitingRoom({ view, meId, leave }: { view: ClientView; meId: string; leave: () => Promise<void> }) {
  const nav = useNavigate();
  const me = view.room.players.find((p) => p.id === meId)!;
  const game = view.room.game;
  const finished = game?.phase === 'finished';
  const [recapOpen, setRecapOpen] = useState(false);
  useAutoPhoto(me);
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
        <Recap game={game} players={view.room.players} records={view.room.records} roomName={view.room.name} code={view.room.code} compact />
      </div>
    );
  }
  return (
    <div className="flex min-h-full flex-col px-5 py-6">
      <Footprints />
      <div className="relative z-[1] flex items-center justify-between">
        <Logo size="sm" />
        <span className="chip">
          <ConnectionDot on={view.room.hostConnected} /> Room {view.room.code}
        </span>
      </div>
      <div className="relative z-[1] flex flex-1 flex-col items-center justify-center text-center">
        <div className="sy-radar grid place-items-center">
          <motion.span initial={{ scale: 0.4, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }} className="relative">
            <Avatar id={me.avatar} photo={me.photo} size={92} tone={me.role === 'mrx' ? 'dark' : 'brass'} />
            {me.color && <span className="absolute -bottom-3 -right-4 rotate-12"><HatIcon color={me.color} size={44} /></span>}
          </motion.span>
        </div>
        <h1 className="display mt-6 text-3xl">{me.name}</h1>
        {finished ? (
          <>
            <p className="mt-2 text-lg text-brass">{iWon ? 'You won.' : game.winner === 'mrx' ? 'Mr. X got away.' : 'Mr. X was caught.'}</p>
            <p className="text-sm text-slate">{game.winReason}</p>
            <button className="btn btn-primary mt-5" onClick={() => setRecapOpen(true)}>
              <Icon name="play" /> Replay, stats and awards
            </button>
            <p className="mt-4 text-sm text-slate">Waiting for the host to start a new game.</p>
          </>
        ) : !me.approved ? (
          <p className="sy-dots mt-2 text-lg font-bold">Waiting for the host to let you in</p>
        ) : me.role ? (
          <>
            <p className="mt-2 flex items-center gap-2 text-slate">
              You will play as <Icon name={me.role === 'mrx' ? 'mrx' : 'detective'} size={16} /> <b className="text-ivory">{me.role === 'mrx' ? 'Mr. X' : 'a detective'}</b>
            </p>
            <p className="sy-dots mt-4 text-base font-bold">Look at the TV. Starting soon</p>
            <SelfieButton me={me} />
            {me.role === 'detective' && <SquadName view={view} />}
          </>
        ) : (
          <>
            <p className="mt-2 text-slate">You are in. The host will give you a role.</p>
            <SelfieButton me={me} />
          </>
        )}
        <div className="mt-7 flex max-w-full flex-wrap justify-center gap-2" aria-label="Who is here">
          <AnimatePresence>
            {view.room.players.map((p, i) => (
              <motion.span key={p.id} layout initial={{ opacity: 0, scale: 0.5, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.5 }} transition={{ type: 'spring', stiffness: 400, damping: 22, delay: i * 0.04 }} className={`flex items-center gap-1.5 border-2 border-[#11100f] bg-[#fff9ed] px-2.5 py-1 text-sm font-bold shadow-[2px_2px_0_#11100f] ${p.id === meId ? '!bg-[#ffe500]' : ''}`}>
                {p.color ? <HatIcon color={p.color} size={20} /> : <Icon name="detective" size={16} />}
                {p.name}
              </motion.span>
            ))}
          </AnimatePresence>
        </div>
        <div className="mt-2 text-xs font-semibold text-slate">{view.room.players.length} in the room · {view.room.players.filter((p) => p.role === 'detective' && p.approved).length} detectives</div>
      </div>
      {!finished && me.approved && (
        <ol className="mb-3 grid gap-2 border-[3px] border-line bg-night-2 p-3 text-left text-base font-bold" aria-label="How a turn works">
          <li className="flex gap-3"><span className="display text-2xl text-brass">1</span><span>Wait until your phone buzzes and turns yellow: <b>Your turn</b>.</span></li>
          <li className="flex gap-3"><span className="display text-2xl text-brass">2</span><span>Tap a big number at the bottom to choose where to go.</span></li>
          <li className="flex gap-3"><span className="display text-2xl text-brass">3</span><span>Press the yellow <b>Confirm</b> button. That is your whole turn.</span></li>
          <li className="text-sm font-semibold text-slate">Detectives work together to catch Mr. X, who hides. You have 45 seconds per turn.</li>
        </ol>
      )}
      {!finished && (
        <details className="panel mb-3 p-3">
          <summary className="eyebrow cursor-pointer">While you wait: how to play</summary>
          <div className="mt-3">
            <RulesGuide rules={view.room.rules} compact />
          </div>
        </details>
      )}
      <button className="btn btn-outline safe-bottom" onClick={async () => { if (!window.confirm('Leave this room? You can join again with the same name.')) return; await leave(); nav('/'); }}>
        Leave room
      </button>
    </div>
  );
}

// ----------------------------------------------------------------------------------------------
// DASHBOARD
// ----------------------------------------------------------------------------------------------

function Dashboard({ view, meId }: { view: ClientView; meId: string }) {
  const { move, doubleMove, toast, team, say, marks, mark, ready } = useGame();
  const room = view.room;
  const game = room.game!;
  const isX = game.mrxPlayerId === meId;
  const myTurn = game.phase === 'playing' && game.activePlayerId === meId;
  const myStation = isX ? view.mrxPrivate?.station ?? null : game.detectives[meId].station;
  const myTickets = isX ? view.mrxPrivate?.tickets : game.detectives[meId].tickets;
  const options = view.legalMoves ?? [];
  const boardRef = useRef<BoardHandle>(null);
  const [tab, setTab] = useState<Tab>('map');
  useAutoPhoto(room.players.find((p) => p.id === meId));
  const photoOf = (id: string) => room.players.find((p) => p.id === id)?.photo;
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
  const [turnFlash, setTurnFlash] = useState(false);
  const secondsLeft = useCountdown(game.turnDeadline, view.serverTime, game.pausedAt);
  const hurry = myTurn && secondsLeft !== null && secondsLeft <= Math.max(10, room.rules.timer.warningSeconds) && game.phase === 'playing';
  const wasMyTurn = useRef(false);
  const seenEvents = useRef(game.events.length);
  const [reveal, setReveal] = useState<number | null>(null);
  const [showDetectives, setShowDetectives] = useState(true);
  const [plan, setPlan] = useState(false);
  const [planStation, setPlanStation] = useState<number | null>(null);
  const [reactOpen, setReactOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [teamSeen, setTeamSeen] = useState(0);
  // Messages that arrive while the chat is open count as read.
  useEffect(() => {
    if (tab === 'team') setTeamSeen(team.length);
  }, [tab, team.length]);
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
        toast('info', e.ticket === 'black' ? 'Mr. X moved with a secret ticket.' : `Mr. X moved by ${TICKET_LABEL[e.ticket].toLowerCase()}.`);
      }
      else if (e.type === 'detective_moved' || e.type === 'mrx_moved') {
        playTransport(e.ticket, e.type === 'detective_moved' ? e.playerId === meId : isX);
        haptic('move');
      }
      else if (e.type === 'game_over') {
        const win = (e.winner === 'mrx') === isX;
        if (win) sfx.win();
        else sfx.lose();
        haptic(win ? 'win' : 'lose');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.events.length]);

  useEffect(() => {
    if (myTurn && !wasMyTurn.current) {
      sfx.yourTurn();
      haptic('turn');
      setTab('map');
      // A full-screen flash nobody can miss, then it gets out of the way.
      setTurnFlash(true);
      window.setTimeout(() => setTurnFlash(false), 1800);
    }
    if (!myTurn) setTurnFlash(false);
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
  const droppedTicket = useRef<Ticket | null>(null);
  useEffect(() => {
    const dropped = droppedTicket.current;
    droppedTicket.current = null;
    setTicket(dropped && destTickets.includes(dropped) ? dropped : destTickets.length === 1 ? destTickets[0] : null);
  }, [destTickets]);

  const chooseDestination = (to: number) => {
    droppedTicket.current = null;
    haptic('select');
    setDest(to);
    // Bring the ticket buttons into view: the panel may have been scrolled down the destination list.
    setTimeout(() => document.querySelectorAll('.sheet-scroll, .sheet-body').forEach((el) => el.scrollTo({ top: 0, behavior: 'smooth' })), 30);
  };
  const cancel = () => {
    setDest(null);
    setTicket(null);
  };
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
  // A reminder every 20 seconds while it is still your turn: chime and a strong buzz, in case the phone was put down.
  useEffect(() => {
    if (!myTurn || dest !== null) return setNudge(false);
    const t = setInterval(() => {
      setNudge(true);
      sfx.yourTurn();
      haptic('turn');
    }, 20000);
    return () => clearInterval(t);
  }, [myTurn, dest, game.version]);

  const submit = async (pick?: Ticket) => {
    const tk = pick ?? ticket;
    if (dest === null || !tk || busy) return;
    setTicket(tk);
    setBusy(true);
    const r = await move(game.version, dest, tk);
    setBusy(false);
    if (!r.ok) {
      toast('error', r.error);
      haptic('error');
      fun.error();
    } else {
      haptic('confirm');
      if (chosen?.transport === 'ferry') transportSfx.ferry();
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
      photo: photoOf(id),
      status: game.activePlayerId === id ? 'to move' : game.movedThisRound.includes(id) ? 'moved this round' : 'waiting',
    }));
  if (isX && myStation) tokens.push({ id: 'me-x', station: myStation, color: '#0a0a0a', label: 'X', kind: 'mrx', active: true, callout: 'YOU', name: 'You (Mr. X)' });
  else if (!isX && game.mrx.lastRevealed) tokens.push({ id: 'ghost', station: game.mrx.lastRevealed.station, color: '#0a0a0a', label: 'X', kind: 'ghost', name: playerName(room.players, game.mrxPlayerId), role: `Mr. X, last revealed round ${game.mrx.lastRevealed.round}` });
  if (!isX && game.mrx.sighting) tokens.push({ id: 'sighting', station: game.mrx.sighting.station, color: '#0a0a0a', label: '?', kind: 'ghost', callout: 'WITNESS?', name: 'A witness report', role: `Round ${game.mrx.sighting.round}: true, or a trick?` });
  const trail = game.mrx.log.filter((e) => e.revealed && typeof e.from === 'number').map((e) => e.from!);
  const activeName = game.activePlayerId ? playerName(room.players, game.activePlayerId) : '';
  const nextReveal = isX ? view.mrxPrivate?.nextReveal : game.revealRounds.filter((r) => r >= game.round)[0];
  const revealNow = isX && game.revealRounds.includes(game.round);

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
          ? ['mrx', isX ? 'Mr. X is moving' : 'Mr. X is moving in secret. Please wait.']
          : ['history', `Waiting for ${activeName}`];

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
  const [hudOpen, setHudOpen] = useState(false);
  const [level, setLevel] = useState<'peek' | 'open' | 'full'>('open');
  // Two or more ways to travel: open the panel tall so every Go button is in reach.
  useEffect(() => {
    if (dest !== null && destTickets.length > 1) setLevel((l) => (l === 'full' ? l : 'full'));
  }, [dest, destTickets.length]);
  const sheetRef = useRef<HTMLElement>(null);
  const sheetHeadRef = useRef<HTMLDivElement>(null);
  const vh = useViewportHeight();
  const headH = useElementHeight(sheetHeadRef);
  // Fixed shares of the screen: case card 20%, map 50%, drawer 30%. Folding the drawer gives its space to the map.
  const hudH = Math.round(vh * 0.2);
  const sheetH = level === 'full' ? Math.round(vh * 0.62) : level === 'open' ? Math.round(vh * 0.3) : headH + 6;
  // My turn always brings the drawer back up so the choices are in reach.
  useEffect(() => {
    if (myTurn || plan) setLevel((l) => (l === 'peek' ? 'open' : l));
  }, [myTurn, plan]);
  const finishDraw = () => {
    setDrawn(true);
    fun.magic();
    try {
      localStorage.setItem(drawKey, '1');
    } catch {
      /* ignore */
    }
  };

  const myColor = isX ? '#11100f' : detectiveColor(game.detectiveOrder, meId);
  const sheetSummary = plan
    ? 'Exploring: tap any station'
    : myTurn
      ? dest === null
        ? `Your turn! Tap where to go (${new Set(options.map((o) => o.to)).size})`
        : `Going to ${dest}: tap Go`
      : game.phase === 'paused'
        ? 'Paused by the host'
        : `Waiting for ${game.turn === 'mrx' && !isX ? 'Mr. X' : activeName || 'the next player'}`;
  const bump = (dir: 1 | -1) => {
    haptic('select');
    const order: Array<typeof level> = ['peek', 'open', 'full'];
    setLevel((l) => order[Math.max(0, Math.min(2, order.indexOf(l) + dir))]);
  };

  return (
    <div className="play-root flex h-dvh flex-col overflow-hidden bg-night">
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
      <AnimatePresence>
        {turnFlash && (
          <motion.button key="turnflash" type="button" onClick={() => setTurnFlash(false)} initial={{ opacity: 0, scale: 1.15 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.25 }} className="fixed inset-0 z-[88] flex flex-col items-center justify-center bg-[#ffd600] text-center text-[#11100f]" aria-live="assertive">
            <Icon name={isX ? "mrx" : "detective"} size={64} />
            <div className="display mt-3 text-7xl leading-none">Your turn!</div>
            <div className="mt-4 px-8 text-xl font-bold">Tap a number to choose where to go.</div>
          </motion.button>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showRole && <RoleReveal key="role" isX={isX} detectiveNumber={game.detectiveOrder.indexOf(meId) + 1} color={detectiveColor(game.detectiveOrder, meId)} rounds={game.rounds} onDone={finishRole} />}
        {showDraw && myStation !== null && (
          <StartDraw
            title={isX ? 'Your secret hideout' : 'Your starting station'}
            subtitle={isX ? 'Drawn only for you' : 'Picked at random'}
            privateNote={isX ? 'Only you can see this. Do not show your screen.' : undefined}
            items={[{ id: meId, label: playerName(room.players, meId), avatar: myAvatar, color: isX ? '#1b1b1b' : detectiveColor(game.detectiveOrder, meId), station: myStation }]}
            onDone={finishDraw}
          />
        )}
      </AnimatePresence>
      <TwistFlash twist={game.twist} />
      <div className="play-map relative min-h-0 flex-1">
        <Board
          zone={game.zone}
          ref={boardRef}
          touch
          bare
          insets={{ top: 0, bottom: 0 }}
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
            <>
              <button className="btn-bare" onClick={() => { haptic('zoom'); boardRef.current?.fit(); }} aria-label="Show the whole map">
                <Icon name="fit" size={24} />Whole
              </button>
              <button className="btn-bare" aria-pressed={plan} onClick={() => { setPlan((p) => !p); setPlanStation(null); setDest(null); setTicket(null); setTab('map'); }} aria-label="Station explorer">
                <Icon name="compass" size={24} />Explore
              </button>
              {!isX && (
                <button className="btn-bare" aria-pressed={showClues} onClick={() => setShowClues((v) => !v)} aria-label="Where could Mr. X be?">
                  <Icon name="eye" size={24} />Hint
                </button>
              )}
            </>
          }
        />
        <AnimatePresence>{reactOpen && <ReactionTray isX={isX} onClose={() => setReactOpen(false)} />}</AnimatePresence>
      </div>

      {/* Floating case card: who I am, whose turn it is, the clock. Tap to unfold the details. */}
      <div className="play-hud relative z-20 order-first shrink-0 px-2 pb-1.5 pt-[max(6px,env(safe-area-inset-top))]" style={{ height: hudH }}>
        <motion.div
          className={`hud-card h-full ${hurry ? 'hud-hurry' : myTurn ? 'hud-turn' : ''}`}
          style={{ ['--me' as string]: myColor }}
          role="status"
          aria-live="polite"
        >
          <div className="flex items-center gap-2.5">
            <span className="hud-avatar">
              <Avatar id={myAvatar} photo={photoOf(meId)} size={30} tone={isX ? 'dark' : 'brass'} />
              <b>{isX ? 'X' : game.detectiveOrder.indexOf(meId) + 1}</b>
            </span>
            <button type="button" className="min-w-0 flex-1 text-left" onClick={() => { haptic('select'); setHudOpen((o) => !o); }} aria-expanded={hudOpen} aria-label={hudOpen ? 'Hide game details' : 'Show game details'}>
              <span className="hud-status block">{hurry ? `Hurry! ${secondsLeft} second${secondsLeft === 1 ? '' : 's'} left` : status[1]}</span>
              <span className="hud-sub flex items-center gap-1 truncate">{playerName(room.players, meId)} · {isX ? 'Mr. X' : `Detective ${game.detectiveOrder.indexOf(meId) + 1}`}<span className="hud-details">{hudOpen ? 'Less' : 'More'}<motion.span initial={false} animate={{ rotate: hudOpen ? -90 : 90 }} className="inline-flex"><Icon name="expand" size={12} /></motion.span></span></span>
            </button>
            {speechSupported() && (
              <button
                type="button"
                className="hud-round-btn"
                aria-label="Read this out loud"
                onClick={() => {
                  const where = myTurn && dest === null && options.length ? ` You can go to ${[...new Set(options.map((o) => o.to))].join(', ')}. Tap a number, then press Confirm.` : dest !== null ? ` You chose station ${dest}. Press the yellow Confirm button.` : '';
                  speakNow(`${hurry ? `Hurry, ${secondsLeft} seconds left.` : status[1]}.${where} You are at station ${myStation ?? 'unknown'}.`);
                }}
              >
                <Icon name="sound" size={20} />
              </button>
            )}
            {game.turnDeadline !== null && <ClockRing deadline={game.turnDeadline} serverTime={view.serverTime} pausedAt={game.pausedAt} warning={room.rules.timer.warningSeconds} total={turnTotal(room.rules.timer, game.turn, game.mrx.doubleMoveInProgress, false)} label={myTurn ? 'your clock' : 'turn clock'} size={myTurn ? 50 : 42} sound={myTurn} />}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="hud-chip hud-chip-me"><Icon name="locate" size={14} />{isX ? 'Secret ' : 'Station '}<b>{myStation ?? '?'}</b></span>
            <span className="hud-chip">Round <b>{game.round}</b>/{game.rounds}</span>
            {nextReveal ? <span className="hud-chip"><Icon name="eye" size={14} />{isX ? 'You show on' : 'X seen on'} <b>{nextReveal}</b></span> : null}
            {isX && threats.length > 0 && <span className="hud-chip hud-chip-danger">Danger! {threats.length} can reach you</span>}
            {game.twist && <span className="hud-chip hud-chip-twist">Twist: <b>{TWISTS[game.twist.kind].title}</b></span>}
            {!isX && game.mrx.sighting && <span className="hud-chip">Witness: <b>{game.mrx.sighting.station}</b>?</span>}
          </div>
        </motion.div>
          <AnimatePresence initial={false}>
            {hudOpen && (
              <motion.div key="hud-more" initial={{ opacity: 0, y: -12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10, scale: 0.97 }} transition={{ type: 'spring', stiffness: 420, damping: 32 }} className="hud-drop" style={{ ['--me' as string]: myColor }}>
                <div className="hud-track" aria-label="Rounds">
                  {Array.from({ length: game.rounds }, (_, i) => i + 1).map((r) => (
                    <span key={r} className={`${game.revealRounds.includes(r) ? 'is-reveal' : ''} ${r < game.round ? 'is-past' : ''} ${r === game.round ? 'is-now' : ''}`} title={`Round ${r}`} />
                  ))}
                </div>
                <div className="mt-1 flex justify-between text-[11px] font-bold uppercase tracking-wide text-slate"><span>Round 1</span><span>Eye = Mr. X shows himself</span><span>{game.rounds}</span></div>
                {game.twist && <div className="mt-2"><TwistBadge kind={game.twist.kind} /></div>}
                {!isX && game.mrx.sighting && <p className="mt-2 text-sm">A witness says Mr. X was seen at <b>{game.mrx.sighting.station}</b> on round {game.mrx.sighting.round}. It could be true, or one of his tricks.</p>}
                {isX && view.mrxPrivate?.decoy && <p className="mt-2 text-sm">Your decoy: station <b>{view.mrxPrivate.decoy.station}</b> (round {view.mrxPrivate.decoy.round}).</p>}
                {!isX && game.mrx.lastRevealed && <p className="mt-2 text-sm">Mr. X was last seen at <b>{game.mrx.lastRevealed.station}</b> on round {game.mrx.lastRevealed.round}.</p>}
                {game.mrx.log.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-sm">
                    <span className="font-bold">{isX ? 'You used' : 'Mr. X used'}:</span>
                    {game.mrx.log.slice(-6).map((e, i) => <Stamp key={i} kind={e.ticket} size={20} />)}
                  </div>
                )}
                {!isX && showClues && possibleSet && <p className="mt-2 text-sm">Amber rings: Mr. X could be on any of <b>{possibleSet.size}</b> stations.</p>}
                <div className="mt-3 flex items-center gap-2">
                  <ComfortButton onHelp={() => setCoach(true)} />
                  <span className="text-sm text-slate">Text size, sound and help</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
      </div>

      {/* The sheet: slides up like a map app's drawer. Drag the handle, or tap a tab. */}
      <motion.section ref={sheetRef} initial={false} animate={{ height: sheetH }} transition={{ type: 'spring', stiffness: 320, damping: 36, mass: 0.9 }} className={`play-sheet sheet-${level}`} style={{ ['--me' as string]: myColor }} aria-label="Game panel">
        <div ref={sheetHeadRef}>
        <motion.div className="sheet-grip" onPanEnd={(_, info) => { if (info.offset.y < -28) bump(1); else if (info.offset.y > 28) bump(-1); }} onTap={() => { haptic('select'); setLevel((l) => (l === 'peek' ? 'open' : 'peek')); }}>
          <span className="sheet-handle" aria-hidden />
          <div className="sheet-summary">
            <span className={`sheet-dot ${myTurn ? 'is-live' : ''}`} aria-hidden />
            <span className="truncate">{sheetSummary}</span>
            <span className="sheet-fold" aria-hidden>{level === 'peek' ? 'Show' : 'Hide'}<motion.span initial={false} animate={{ rotate: level === 'peek' ? -90 : 90 }} transition={{ type: 'spring', stiffness: 400, damping: 26 }} className="inline-flex"><Icon name="expand" size={14} /></motion.span></span>
          </div>
        </motion.div>
        <nav className="sheet-tabs" aria-label="Game menu">
          {(
            [
              ['map', 'Moves', 'map', false, 0],
              ['tickets', 'Tickets', 'ticket', false, 0],
              ...(isX ? [['trail', 'My moves', 'mrx', threats.length > 0, 0]] : [['team', 'Team', 'users', false, Math.max(0, team.length - teamSeen)]]),
            ] as Array<[Tab, string, IconName, boolean, number]>
          ).map(([id, label, icon, danger, unread]) => (
            <button
              key={id}
              aria-current={tab === id}
              onClick={() => {
                haptic('select');
                setMoreOpen(false);
                setTab(id);
                if (id === 'team') setTeamSeen(team.length);
                setLevel((l) => (id === 'team' ? 'full' : l === 'peek' ? 'open' : l));
              }}
              className="sheet-tab"
            >
              {tab === id && <motion.span layoutId="sheet-tab-bg" className="sheet-tab-bg" transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}
              <span className="relative inline-flex items-center gap-1.5"><Icon name={icon} size={19} />{label}</span>
              {(danger || unread > 0) && <span className="sheet-badge">{unread > 0 ? unread : '!'}</span>}
            </button>
          ))}
          <button aria-expanded={moreOpen} onClick={() => { haptic('select'); setMoreOpen((o) => !o); }} className="sheet-tab">
            <span className="relative inline-flex items-center gap-1.5"><Icon name="settings" size={19} />More</span>
          </button>
        </nav>
        </div>
        <AnimatePresence initial={false} mode="wait">
          {level !== 'peek' && (
            <motion.div key={tab} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }} className="sheet-body">
              {tab === 'map' ? (
                <div className="sheet-scroll">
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
                    <div className="px-3 pb-2 pt-1">
                      {dest === null ? (
                        <>
                          {nudge && <p className="play-ask mb-2 text-base font-extrabold">Take your time. Tap a number below.</p>}
                          <div className="grid grid-cols-4 gap-2 pb-1">
                            {groupOptions(options).map((g, gi) => (
                              <motion.button initial={{ opacity: 0, y: 14, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 24, delay: gi * 0.045 }} whileTap={{ scale: 0.93 }} key={g.to} className={`play-opt flex min-h-[70px] w-full flex-col items-center gap-1.5 rounded-lg border-2 bg-night-3 px-4 py-2 active:bg-night-4 ${unsafe.has(g.to) ? 'border-bus' : 'border-line-dark'}`} onClick={() => chooseDestination(g.to)}>
                                <span className="display text-3xl leading-none">{g.to}</span>
                                {unsafe.has(g.to) && <span className="text-xs font-extrabold uppercase text-bus">Danger</span>}
                                <span className="flex gap-1">
                                  {g.tickets.map((t) => (
                                    <Stamp key={t} kind={t} size={20} />
                                  ))}
                                </span>
                                {g.cost !== undefined && g.cost !== 1 && <span className="text-[11px] font-extrabold uppercase text-brass-2">{g.cost === 0 ? 'Free' : `Costs ${g.cost}`}</span>}
                              </motion.button>
                            ))}
                            {options.length === 0 && <div className="text-sm text-slate">No legal moves. The host may skip your turn.</div>}
                          </div>
                          {isX && (
                            <div className="mt-2 grid grid-cols-2 gap-2">
                              <div className="flex items-center gap-2 rounded-lg border-2 border-line-dark bg-night-3 px-3 py-2">
                                <Stamp kind="black" size={26} />
                                <span className="leading-tight">
                                  <span className="block text-sm font-extrabold">Black x{myTickets?.black ?? 0}</span>
                                  <span className="block text-[13px] text-slate">Hides which vehicle</span>
                                </span>
                              </div>
                              <button
                                type="button"
                                disabled={busy || !view.canDoubleMove}
                                aria-label="Use a double move ticket"
                                className={`flex items-center gap-2 rounded-lg border-2 px-3 py-2 text-left transition-colors ${view.canDoubleMove ? 'border-brass bg-brass/15 active:bg-brass/30' : 'border-line-dark bg-night-3 opacity-60'}`}
                                onClick={async () => {
                                  haptic('confirm');
                                  setBusy(true);
                                  const r = await doubleMove(game.version);
                                  setBusy(false);
                                  if (!r.ok) toast('error', r.error);
                                }}
                              >
                                <span className="flex h-[26px] w-[37px] shrink-0 items-center justify-center rounded border-2 border-brass bg-night text-sm font-black text-brass-2">2x</span>
                                <span className="leading-tight">
                                  <span className="block text-sm font-extrabold">Double move x{myTickets?.double ?? 0}</span>
                                  <span className="block text-[13px] text-slate">{view.canDoubleMove ? 'Tap: two moves in a row' : game.mrx.doubleMoveInProgress ? 'In use now' : 'Not available'}</span>
                                </span>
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
                        </>
                      ) : (
                        <>
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <div className="flex items-baseline gap-2">
                              <span className="text-sm font-bold uppercase text-slate">{destTickets.length > 1 ? 'Choose how to get to' : 'Going to'}</span>
                              <span className="display text-2xl leading-none text-brass-2">{dest}</span>
                            </div>
                            <button className="text-sm font-extrabold underline" onClick={cancel} disabled={busy || pending}>
                              Pick another
                            </button>
                          </div>
                          <div className="grid gap-2">
                            {destTickets.map((t) => {
                              const left = myTickets?.[t] ?? 0;
                              return (
                                <motion.button
                                  key={t}
                                  type="button"
                                  whileTap={{ scale: 0.97 }}
                                  disabled={busy}
                                  className={`go-btn ${busy && ticket === t ? 'is-busy' : ''}`}
                                  onClick={() => { haptic('confirm'); void submit(t); }}
                                >
                                  <Stamp kind={t} size={40} />
                                  <span className="min-w-0 flex-1 text-left leading-tight">
                                    <span className="block text-xl font-black">{busy && ticket === t ? 'Sending…' : `Go by ${TICKET_LABEL[t].toLowerCase()}`}</span>
                                    <span className="block text-sm font-semibold opacity-75">{TICKET_HELP[t].short} · {left === Infinity ? 'unlimited' : `${left} left`}</span>
                                  </span>
                                  {busy && ticket === t ? <Spinner /> : <Icon name="confirm" size={26} />}
                                </motion.button>
                              );
                            })}
                          </div>
                          {isX && ticket === 'black' && <p className="mt-2 text-center text-xs text-slate">Detectives will only see a black ticket.</p>}
                        </>
                      )}
                    </div>
                  ) : (
                    game.phase !== 'finished' && (
                      <div className="px-4 pb-3 pt-1 text-center text-base text-slate">
                        {game.phase === 'paused' ? 'Paused by the host.' : <>Waiting for <b className="text-ivory">{game.turn === 'mrx' && !isX ? 'Mr. X' : activeName || 'the next player'}</b>. Your move options will glow on the map when it is your turn.</>}
                      </div>
                    )
                  )}
      
                </div>
              ) : (
                <div className="sheet-page">
        {tab === 'tickets' && myTickets && (
          <div className="h-full overflow-y-auto p-4 scrollbar-thin">
            <h2 className="eyebrow">Your tickets</h2>
            <div className="mt-3 grid grid-cols-3 gap-2">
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
            <h2 className="eyebrow mt-6">What each ticket does</h2>
            <ul className="mt-2 space-y-2">
              {(isX ? (['taxi', 'bus', 'underground', 'black', 'double'] as Ticket[]) : (['taxi', 'bus', 'underground'] as Ticket[])).map((t) => (
                <li key={t} className="flex gap-3 rounded-lg border border-line-dark bg-night-3 p-3">
                  <Stamp kind={t} size={36} />
                  <div className="text-sm">
                    <div className="font-bold">{TICKET_LABEL[t]} <span className="font-medium text-slate">· {TICKET_HELP[t].short}</span></div>
                    <div className="text-slate">{TICKET_HELP[t].long}</div>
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
            onLook={(s) => { setTab('map'); setPlan(true); setPlanStation(s); setTimeout(() => boardRef.current?.focus(s, 0.8), 150); }}
          />
        )}

        {tab === 'log' && (
          <div className="h-full overflow-y-auto p-4 scrollbar-thin">
            <EventLog events={game.events} players={room.players} limit={80} dark />
          </div>
        )}

                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.section>

      <AnimatePresence>
        {moreOpen && (
          <>
            <motion.div key="more-bg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-40 bg-black/60" onClick={() => setMoreOpen(false)} />
            <motion.div key="more" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }} className="panel-dark fixed inset-x-0 bottom-0 z-50 max-h-[80dvh] overflow-y-auto rounded-t-2xl p-3 pb-6">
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
                    ['history', 'What happened so far', 'Every move, in order', () => setTab('log'), false],
                    ['badge', 'Cheer or groan', 'Shows on the TV for everyone', () => setReactOpen(true), false],
                    ['legend', 'How to play', 'A quick reminder of the rules', () => setCoach(true), false],
                  ] as Array<readonly [IconName, string, string, () => void, boolean]>
                ).map(([icon, title, hint, fn, on]) => (
                  <button key={title} onClick={() => { fn(); setMoreOpen(false); }} className={`flex items-center gap-3 rounded-lg border-2 px-3 py-3 text-left ${on ? 'border-brass bg-brass/20' : 'border-line-dark bg-night-3'}`}>
                    <Icon name={icon} size={26} />
                    <span className="min-w-0">
                      <span className="block text-base font-extrabold">{title}</span>
                      <span className="block text-xs text-slate">{hint}</span>
                    </span>
                  </button>
                ))}
              </div>
            </motion.div>
          </>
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
      <AnimatePresence>{coach && !showDraw && !showRole && !myTurn && <Coach isX={isX} onClose={closeCoach} />}</AnimatePresence>
    </div>
  );
}

function groupOptions(options: MoveOption[]): Array<{ to: number; tickets: Ticket[]; cost?: number }> {
  const m = new Map<number, Set<Ticket>>();
  const cost = new Map<number, number>();
  for (const o of options) {
    const s = m.get(o.to) ?? new Set<Ticket>();
    for (const t of o.tickets) s.add(t);
    m.set(o.to, s);
    if (o.cost !== undefined && o.cost !== 1) cost.set(o.to, o.cost);
  }
  return [...m.entries()].map(([to, set]) => ({ to, tickets: [...set], ...(cost.has(to) ? { cost: cost.get(to) } : {}) })).sort((a, b) => a.to - b.to);
}

/** The visible height of the phone screen, following rotation and the browser bars sliding in and out. */
function useViewportHeight() {
  const [h, setH] = useState(() => (typeof window === 'undefined' ? 800 : window.innerHeight));
  useEffect(() => {
    const on = () => setH(window.visualViewport?.height ?? window.innerHeight);
    window.addEventListener('resize', on);
    window.visualViewport?.addEventListener('resize', on);
    return () => {
      window.removeEventListener('resize', on);
      window.visualViewport?.removeEventListener('resize', on);
    };
  }, []);
  return Math.round(h);
}

function useElementHeight(ref: React.RefObject<HTMLElement | null>) {
  const [h, setH] = useState(110);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setH(Math.round(el.getBoundingClientRect().height)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return h;
}
