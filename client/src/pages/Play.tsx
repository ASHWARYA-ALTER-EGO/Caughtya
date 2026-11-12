import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { StartDraw } from '../components/StartDraw';
import { Recap } from '../components/Recap';
import { Coach } from '../components/Coach';
import { PlanPanel } from '../components/PlanPanel';
import { TeamChat, useTeamPings } from '../components/TeamChat';
import { ReactionTray } from '../components/Reactions';
import { ComfortButton } from '../components/Comfort';
import { fun } from '../lib/fun';
import type { ClientView, MoveOption, Ticket, TicketSet } from '@sy/shared';
import { Board, Legend, type BoardHandle, type TokenSpec } from '../components/Board';
import { Avatar, Icon, type IconName } from '../components/icons';
import { RulesGuide } from '../components/RulesGuide';
import { ClockRing, turnTotal } from '../components/Timer';
import { ConnectionDot, Logo, Spinner, TicketCard } from '../components/ui';
import { detectiveColor, playerName, TICKET_COLOR, TICKET_HELP, TICKET_ICON, TICKET_LABEL, TRANSPORT_COLOR } from '../lib/format';
import { playTransport, sfx, transportSfx } from '../lib/sound';
import { useGame } from '../socket';
import { EventLog } from './TV';

type Tab = 'map' | 'tickets' | 'team' | 'log';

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
  if (!game || game.phase === 'finished' || !(game.mrxPlayerId === me.id || game.detectives[me.id])) {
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
      <div className="flex items-center justify-between">
        <Logo size="sm" />
        <span className="chip">
          <ConnectionDot on={view.room.hostConnected} /> Room {view.room.code}
        </span>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <Avatar id={me.avatar} size={92} tone={me.role === 'mrx' ? 'dark' : 'brass'} />
        <h1 className="display mt-5 text-3xl">{me.name}</h1>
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
          <p className="mt-2 text-slate">Waiting for the host to let you in.</p>
        ) : me.role ? (
          <>
            <p className="mt-2 flex items-center gap-2 text-slate">
              You will play as <Icon name={me.role === 'mrx' ? 'mrx' : 'detective'} size={16} /> <b className="text-ivory">{me.role === 'mrx' ? 'Mr. X' : 'a detective'}</b>
            </p>
            <p className="mt-4 text-sm text-slate">Look at the TV. The game starts when the host is ready.</p>
          </>
        ) : (
          <p className="mt-2 text-slate">You are in. The host will give you a role.</p>
        )}
        <div className="mt-8 text-xs text-slate">
          {view.room.players.length} in the room · {view.room.players.filter((p) => p.role === 'detective' && p.approved).length} detectives
        </div>
      </div>
      {!finished && (
        <details className="panel mb-3 p-3">
          <summary className="eyebrow cursor-pointer">While you wait: how to play</summary>
          <div className="mt-3">
            <RulesGuide rules={view.room.rules} compact />
          </div>
        </details>
      )}
      <button className="btn btn-outline safe-bottom" onClick={async () => { await leave(); nav('/'); }}>
        Leave room
      </button>
    </div>
  );
}

// ----------------------------------------------------------------------------------------------
// DASHBOARD
// ----------------------------------------------------------------------------------------------
const TICKET_TEXT: Record<Ticket, string> = { taxi: '#1a1407', bus: '#ffffff', underground: '#ffffff', black: '#eee9d7', double: '#1a1407' };
const TICKET_BG: Record<Ticket, string> = { taxi: TICKET_COLOR.taxi, bus: '#e0402f', underground: '#2f72dd', black: '#0a0a0a', double: TICKET_COLOR.double };

function TicketStrip({ tickets, isX }: { tickets: TicketSet; isX: boolean }) {
  const list: Ticket[] = isX ? ['taxi', 'bus', 'underground', 'black', 'double'] : ['taxi', 'bus', 'underground'];
  return (
    <div className="flex items-stretch gap-1.5 border-b border-line bg-night-2 px-3 py-2">
      {list.map((t) => (
        <div key={t} className="flex min-w-0 flex-1 items-center gap-1.5 rounded-lg border bg-night-3 px-2 py-1" style={{ borderColor: `${TICKET_COLOR[t]}66` }}>
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded" style={{ background: TICKET_BG[t], color: TICKET_TEXT[t] }}>
            <Icon name={TICKET_ICON[t]} size={14} />
          </span>
          <span className="display text-xl leading-none">{tickets[t]}</span>
          <span className="hidden truncate text-[10px] uppercase tracking-wide text-slate min-[400px]:inline">{t === 'underground' ? 'tube' : t === 'double' ? '2x' : t}</span>
        </div>
      ))}
    </div>
  );
}

function Stepper({ step }: { step: 1 | 2 | 3 }) {
  const items: Array<[number, string]> = [
    [1, 'Destination'],
    [2, 'Ticket'],
    [3, 'Confirm'],
  ];
  return (
    <ol className="mb-2 flex items-center gap-1.5" aria-label="Move steps">
      {items.map(([n, label]) => (
        <li key={n} className="flex flex-1 items-center gap-1.5" aria-current={step === n ? 'step' : undefined}>
          <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${step === n ? 'bg-brass text-[#1a1407]' : step > n ? 'bg-ferry text-[#06100b]' : 'bg-night-4 text-slate'}`}>
            {step > n ? <Icon name="check" size={12} strokeWidth={3} /> : n}
          </span>
          <span className={`text-[11px] font-semibold uppercase tracking-wide ${step === n ? 'text-ivory' : 'text-slate'}`}>{label}</span>
          {n < 3 && <span className="h-px flex-1 bg-line-dark" />}
        </li>
      ))}
    </ol>
  );
}

function Dashboard({ view, meId }: { view: ClientView; meId: string }) {
  const { move, doubleMove, toast, team, say } = useGame();
  const room = view.room;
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
  const wasMyTurn = useRef(false);
  const seenEvents = useRef(game.events.length);
  const [reveal, setReveal] = useState<number | null>(null);
  const [showDetectives, setShowDetectives] = useState(true);
  const [plan, setPlan] = useState(false);
  const [planStation, setPlanStation] = useState<number | null>(null);
  const [reactOpen, setReactOpen] = useState(false);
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

  useEffect(() => {
    const fresh = game.events.slice(seenEvents.current);
    seenEvents.current = game.events.length;
    for (const e of fresh) {
      if (e.type === 'mrx_revealed' && !isX) {
        sfx.reveal();
        navigator.vibrate?.([120, 60, 120]);
        setReveal(e.station);
        setTimeout(() => setReveal(null), 6000);
      } else if (e.type === 'mrx_moved' && !e.revealed && !isX) sfx.hidden();
      else if (e.type === 'detective_moved' || e.type === 'mrx_moved') playTransport(e.ticket);
      else if (e.type === 'game_over') (e.winner === 'mrx') === isX ? sfx.win() : sfx.lose();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.events.length]);

  useEffect(() => {
    if (myTurn && !wasMyTurn.current) {
      sfx.yourTurn();
      navigator.vibrate?.([60, 40, 60]);
      setTab('map');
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
    setDest(to);
    if (myStation) boardRef.current?.fitStations([myStation, to], 190);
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
    const t = setTimeout(frameOptions, 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameKey]);
  const step: 1 | 2 | 3 = dest === null ? 1 : ticket === null ? 2 : 3;
  const chosen: MoveOption | undefined = destOptions.find((o) => ticket && o.tickets.includes(ticket));

  const submit = async () => {
    if (dest === null || !ticket || busy) return;
    setBusy(true);
    const r = await move(game.version, dest, ticket);
    setBusy(false);
    if (!r.ok) toast('error', r.error);
    else if (chosen?.transport === 'ferry') transportSfx.ferry();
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
          ? ['mrx', isX ? 'Mr. X is moving' : 'Mr. X is making a hidden move']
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
  const showDraw = !drawn && myStation !== null && game.phase === 'playing' && game.round === 1 && game.mrx.log.length === 0 && game.movedThisRound.length === 0;
  const finishDraw = () => {
    setDrawn(true);
    fun.magic();
    try {
      localStorage.setItem(drawKey, '1');
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="flex h-dvh flex-col bg-night">
      <AnimatePresence>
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
      <header className="border-b border-line bg-night-2 px-3 pb-2 pt-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Avatar id={myAvatar} size={36} tone={isX ? 'dark' : 'brass'} />
            <div>
              <div className="text-sm font-semibold leading-tight">{playerName(room.players, meId)}</div>
              <div className="text-[11px] text-slate">{isX ? 'Mr. X, the fugitive' : `Detective ${game.detectiveOrder.indexOf(meId) + 1}`}</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <ComfortButton />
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
        <div className={`mt-2 flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ${myTurn ? 'bg-brass text-[#1a1407]' : 'border border-line-dark bg-night-3 text-ivory'}`}>
          <Icon name={status[0]} size={18} /> <span className="flex-1">{status[1]}</span>
          {game.turnDeadline !== null && <ClockRing deadline={game.turnDeadline} serverTime={view.serverTime} pausedAt={game.pausedAt} warning={room.rules.timer.warningSeconds} total={turnTotal(room.rules.timer, game.turn, game.mrx.doubleMoveInProgress, false)} label={myTurn ? 'your clock' : 'turn clock'} size={myTurn ? 60 : 46} sound={myTurn} />}
        </div>
      </header>

      {myTickets && tab === 'map' && <TicketStrip tickets={myTickets} isX={isX} />}

      <main className="relative min-h-0 flex-1">
        {tab === 'map' && (
          <div className="flex h-full flex-col">
            <div className="relative min-h-0 flex-1">
              <Board
                ref={boardRef}
                touch
                tokens={tokens}
                options={!plan && myTurn ? options : undefined}
                from={!plan && myTurn ? myStation : null}
                selected={plan ? planStation : dest}
                explore={plan}
                pings={pings}
                onSelect={plan ? (s) => setPlanStation((c) => (c === s ? null : s)) : myTurn ? chooseDestination : undefined}
                locateStation={myStation}
                highlight={reveal}
                trail={trail}
                className="h-full w-full"
                display={{ names: true }}
                extraControls={
                  !isX ? (
                    <button className="btn-icon !h-12 !w-12" aria-pressed={showDetectives} onClick={() => setShowDetectives((v) => !v)} aria-label={showDetectives ? 'Hide other detectives' : 'Show all detectives'} title={showDetectives ? 'Hide detectives' : 'Show detectives'}>
                      <Icon name="users" />
                    </button>
                  ) : undefined
                }
              />
              <div className="absolute bottom-2 left-2 z-10 flex gap-2">
                <button className={`btn !min-h-[44px] !px-3 text-sm ${plan ? 'btn-primary' : 'btn-outline !bg-night-2/95'}`} aria-pressed={plan} onClick={() => { setPlan((p) => !p); setPlanStation(null); setDest(null); setTicket(null); }}>
                  <Icon name="compass" size={18} /> {plan ? 'Planning' : 'Plan ahead'}
                </button>
                <button className="btn btn-outline !min-h-[44px] !bg-night-2/95 !px-3 text-sm" onClick={() => setReactOpen((o) => !o)} aria-pressed={reactOpen}>
                  <Icon name="badge" size={18} /> React
                </button>
              </div>
              <AnimatePresence>{reactOpen && <ReactionTray isX={isX} onClose={() => setReactOpen(false)} />}</AnimatePresence>
              <div className="pointer-events-none absolute left-2 top-10 flex flex-col gap-1.5">
                {!isX && game.mrx.lastRevealed && <div className="panel-dark px-2.5 py-1.5 text-xs">Mr. X last seen at <b>{game.mrx.lastRevealed.station}</b> (round {game.mrx.lastRevealed.round})</div>}
                {nextReveal && <div className="panel-dark px-2.5 py-1.5 text-xs">{isX ? 'You surface' : 'Reveal'} on round <b>{nextReveal}</b></div>}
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
                onClose={() => { setPlan(false); setPlanStation(null); }}
              />
            ) : myTurn ? (
              <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="rounded-t-2xl border-t border-line-dark bg-night-2 px-3 pb-2 pt-2 shadow-[0_-12px_30px_-12px_rgba(0,0,0,0.8)]">
                <Stepper step={step} />

                {step === 1 && (
                  <>
                    <p className="mb-2 text-sm text-ivory">
                      <b>Step 1.</b> Tap a glowing station on the map, or pick one below. <span className="text-slate">Nothing is sent yet.</span>
                    </p>
                    <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-thin">
                      {groupOptions(options).map((g) => (
                        <button key={g.to} className="flex shrink-0 flex-col items-center gap-1.5 rounded-lg border border-line-dark bg-night-3 px-3 py-2 active:bg-night-4" onClick={() => chooseDestination(g.to)}>
                          <span className="display text-2xl leading-none">{g.to}</span>
                          <span className="flex gap-1">
                            {g.tickets.map((t) => (
                              <span key={t} className="rounded-sm px-1 py-0.5" style={{ background: TICKET_BG[t], color: TICKET_TEXT[t] }}>
                                <Icon name={TICKET_ICON[t]} size={12} />
                              </span>
                            ))}
                          </span>
                        </button>
                      ))}
                      {options.length === 0 && <div className="text-sm text-slate">No legal moves. The host may skip your turn.</div>}
                    </div>
                    {isX && view.canDoubleMove && (
                      <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-brass/40 bg-brass/10 px-3 py-2">
                        <span className="text-xs text-ivory">Double move: make two moves in a row before the detectives respond.</span>
                        <button
                          className="btn btn-brass !min-h-0 shrink-0 !px-3 !py-1.5 text-xs"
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
                  </>
                )}

                {step === 2 && dest !== null && (
                  <>
                    <p className="mb-2 text-sm">
                      <b>Step 2.</b> Station <b>{dest}</b> can be reached more than one way. Choose the ticket to spend.
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {destTickets.map((t) => (
                        <div key={t}>
                          <TicketCard ticket={t} count={myTickets?.[t] ?? 0} selected={ticket === t} onClick={() => setTicket(t)} compact />
                          <div className="mt-1 text-center text-[10px] font-semibold text-slate">{TICKET_HELP[t].short}</div>
                        </div>
                      ))}
                    </div>
                    <button className="btn btn-outline mt-2 w-full" onClick={cancel}>
                      <Icon name="cancel" size={16} /> Choose a different station
                    </button>
                  </>
                )}

                {step === 3 && dest !== null && ticket && (
                  <>
                    <p className="mb-2 text-sm">
                      <b>Step 3.</b> Check your move, then press <b>Confirm</b>. Your pin moves only after you confirm.
                    </p>
                    <div className="rounded-xl border border-line-dark bg-night-3 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-center">
                          <div className="eyebrow">From</div>
                          <div className="display text-3xl leading-none">{myStation}</div>
                        </div>
                        <div className="flex flex-1 items-center gap-1 px-1">
                          <span className="h-0.5 flex-1" style={{ background: chosen ? TRANSPORT_COLOR[chosen.transport] : '#d4b36f' }} />
                          <span className="flex h-8 w-8 items-center justify-center rounded-full" style={{ background: TICKET_BG[ticket], color: TICKET_TEXT[ticket] }}>
                            <Icon name={TICKET_ICON[ticket]} size={18} />
                          </span>
                          <span className="h-0.5 flex-1" style={{ background: chosen ? TRANSPORT_COLOR[chosen.transport] : '#d4b36f' }} />
                        </div>
                        <div className="text-center">
                          <div className="eyebrow">To</div>
                          <div className="display text-3xl leading-none text-brass-2">{dest}</div>
                        </div>
                      </div>
                      <div className="mt-2 flex items-center justify-between border-t border-line pt-2 text-sm">
                        <span>
                          {TICKET_LABEL[ticket]}
                          {isX && ticket === 'black' && chosen ? <span className="text-slate"> (rides the {chosen.transport}, hidden)</span> : null}
                        </span>
                        <span className="text-slate">
                          uses 1 · {myTickets?.[ticket] ?? 0} <span className="text-brass-2">to</span> {Math.max(0, (myTickets?.[ticket] ?? 0) - 1)} left
                        </span>
                      </div>
                    </div>
                    <button className="btn btn-primary mt-2 w-full !min-h-[52px] text-base" disabled={busy} onClick={submit}>
                      {busy ? <><Spinner /> Sending move</> : <><Icon name="confirm" /> Confirm: go to station {dest}</>}
                    </button>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button className="btn btn-outline" onClick={() => (destTickets.length > 1 ? setTicket(null) : cancel())} disabled={busy}>
                        Back
                      </button>
                      <button className="btn btn-danger" onClick={cancel} disabled={busy}>
                        Cancel move
                      </button>
                    </div>
                    {isX && ticket === 'black' && <p className="mt-2 text-center text-[11px] text-slate">Detectives will only see a black ticket.</p>}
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

        {tab === 'tickets' && myTickets && (
          <div className="h-full overflow-y-auto p-4 scrollbar-thin">
            <h2 className="eyebrow">Your tickets</h2>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {(['taxi', 'bus', 'underground'] as Ticket[]).map((t) => (
                <TicketCard key={t} ticket={t} count={myTickets[t]} />
              ))}
              {isX && (
                <>
                  <TicketCard ticket="black" count={myTickets.black} />
                  <TicketCard ticket="double" count={myTickets.double} />
                </>
              )}
            </div>
            <h2 className="eyebrow mt-6">What each ticket does</h2>
            <ul className="mt-2 space-y-2">
              {(isX ? (['taxi', 'bus', 'underground', 'black', 'double'] as Ticket[]) : (['taxi', 'bus', 'underground'] as Ticket[])).map((t) => (
                <li key={t} className="flex gap-3 rounded-lg border border-line-dark bg-night-3 p-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded" style={{ background: TICKET_BG[t], color: TICKET_TEXT[t] }}>
                    <Icon name={TICKET_ICON[t]} size={20} />
                  </span>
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
      </main>

      <nav className={`safe-bottom grid border-t border-line bg-night-2 pt-1 ${isX ? 'grid-cols-4' : 'grid-cols-5'}`}>
        {(
          [
            ['map', 'map', 'Map'],
            ['tickets', 'ticket', 'Tickets'],
            ...(!isX ? [['team', 'users', 'Team']] : []),
            ['log', 'history', 'Log'],
          ] as Array<[Tab, IconName, string]>
        ).map(([t, icon, label]) => (
          <button key={t} onClick={() => { setTab(t); if (t === 'team') setTeamSeen(team.length); }} className={`relative flex flex-col items-center gap-0.5 py-1.5 text-[11px] font-semibold ${tab === t ? 'text-brass-2' : 'text-slate'}`} aria-pressed={tab === t}>
            <Icon name={icon} size={20} />
            {label}
            {t === 'team' && tab !== 'team' && team.length > teamSeen && <span className="absolute right-[28%] top-1 h-2.5 w-2.5 rounded-full bg-bus" aria-label="New team messages" />}
          </button>
        ))}
        <button onClick={() => setCoach(true)} className="flex flex-col items-center gap-0.5 py-1.5 text-[11px] font-semibold text-slate">
          <Icon name="legend" size={20} />
          Help
        </button>
      </nav>
      <AnimatePresence>{coach && !showDraw && <Coach isX={isX} onClose={closeCoach} />}</AnimatePresence>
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
