import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import type { ClientView, MoveOption, Ticket } from '@sy/shared';
import { Board, Legend, type BoardHandle, type TokenSpec } from '../components/Board';
import { Countdown } from '../components/Timer';
import { Avatar, Icon, type IconName } from '../components/icons';
import { RulesGuide } from '../components/RulesGuide';
import { ConnectionDot, Logo, Spinner, TicketCard } from '../components/ui';
import { detectiveColor, playerName, TICKET_ICON, TICKET_LABEL } from '../lib/format';
import { sfx } from '../lib/sound';
import { useGame } from '../socket';
import { EventLog } from './TV';

type Tab = 'map' | 'tickets' | 'log';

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
  const iWon = finished && ((game.winner === 'mrx' && game.mrxPlayerId === meId) || (game.winner === 'detectives' && !!game.detectives[meId]));
  return (
    <div className="flex min-h-full flex-col px-5 py-6">
      <div className="flex items-center justify-between">
        <Logo size="sm" />
        <span className="chip">
          <ConnectionDot on={view.room.hostConnected} /> Room {view.room.code}
        </span>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <Avatar id={me.avatar} size={92} tone={me.role === 'mrx' ? 'dark' : 'light'} />
        <h1 className="display mt-5 text-3xl text-forest">{me.name}</h1>
        {finished ? (
          <>
            <p className="mt-2 text-lg text-brass">{iWon ? 'You won.' : game.winner === 'mrx' ? 'Mr. X got away.' : 'Mr. X was caught.'}</p>
            <p className="text-sm text-slate">{game.winReason}</p>
            <p className="mt-4 text-sm text-slate">Waiting for the host to start a new game.</p>
          </>
        ) : !me.approved ? (
          <p className="mt-2 text-slate">Waiting for the host to let you in.</p>
        ) : me.role ? (
          <>
            <p className="mt-2 flex items-center gap-2 text-slate">
              You will play as <Icon name={me.role === 'mrx' ? 'mrx' : 'detective'} size={16} /> <b className="text-charcoal">{me.role === 'mrx' ? 'Mr. X' : 'a detective'}</b>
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
function Dashboard({ view, meId }: { view: ClientView; meId: string }) {
  const { move, doubleMove, toast } = useGame();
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
      else if (e.type === 'game_over') (e.winner === 'mrx') === isX ? sfx.win() : sfx.lose();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.events.length]);

  useEffect(() => {
    if (myTurn && !wasMyTurn.current) {
      sfx.yourTurn();
      navigator.vibrate?.([60, 40, 60]);
      setTab('map');
      if (myStation) boardRef.current?.focus(myStation, 0.9);
    }
    wasMyTurn.current = myTurn;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myTurn]);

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

  const submit = async () => {
    if (dest === null || !ticket || busy) return;
    setBusy(true);
    const r = await move(game.version, dest, ticket);
    setBusy(false);
    if (!r.ok) toast('error', r.error);
    else sfx.move();
  };

  const tokens: TokenSpec[] = game.detectiveOrder
    .filter((id) => showDetectives || id === meId)
    .map((id, i) => ({
      id,
      station: game.detectives[id].station,
      color: detectiveColor(game.detectiveOrder, id),
      label: String(game.detectiveOrder.indexOf(id) + 1),
      kind: 'detective',
      active: id === meId,
      name: playerName(room.players, id),
      role: id === meId ? 'You' : `Detective ${game.detectiveOrder.indexOf(id) + 1}`,
      status: game.activePlayerId === id ? 'to move' : game.movedThisRound.includes(id) ? 'moved this round' : 'waiting',
    }));
  if (isX && myStation) tokens.push({ id: 'me-x', station: myStation, color: '#1b1b1b', label: 'X', kind: 'mrx', active: true });
  else if (!isX && game.mrx.lastRevealed) tokens.push({ id: 'ghost', station: game.mrx.lastRevealed.station, color: '#1b1b1b', label: 'X', kind: 'ghost' });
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
            ? ['double', 'Double move: second step']
            : revealNow
              ? ['eye', 'Your move. The station you leave will be revealed']
              : ['mrx', 'Your move. Stay hidden']
          : ['detective', 'Your move']
        : game.turn === 'mrx'
          ? ['mrx', isX ? 'Mr. X is moving' : 'Mr. X is making a hidden move']
          : ['history', `Waiting for ${activeName}`];

  return (
    <div className="flex h-dvh flex-col bg-ivory">
      <header className={`px-3 pt-2 pb-2 ${isX ? 'bg-forest-2 text-ivory' : 'bg-forest text-ivory'}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Avatar id={room.players.find((p) => p.id === meId)?.avatar ?? 'detective'} size={34} tone="brass" />
            <div>
              <div className="text-sm font-semibold leading-tight">{playerName(room.players, meId)}</div>
              <div className="text-[11px] text-ivory/70">{isX ? 'Mr. X' : `Detective ${game.detectiveOrder.indexOf(meId) + 1}`}</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="eyebrow !text-ivory/60">Station</div>
              <div className="display text-2xl leading-none">{myStation ?? '?'}</div>
            </div>
            <div className="text-right">
              <div className="eyebrow !text-ivory/60">Round</div>
              <div className="display text-2xl leading-none">
                {game.round}
                <span className="text-sm text-ivory/50">/{game.rounds}</span>
              </div>
            </div>
          </div>
        </div>
        <div className={`mt-2 flex items-center gap-2 rounded-md px-3 py-2 text-sm font-semibold ${myTurn ? 'bg-brass text-forest-2' : 'bg-ivory/10 text-ivory'}`}>
          <Icon name={status[0]} size={18} /> <span className="flex-1">{status[1]}</span>
          {game.turnDeadline !== null && <Countdown deadline={game.turnDeadline} serverTime={view.serverTime} pausedAt={game.pausedAt} warning={room.rules.timer.warningSeconds} size="sm" dark={!myTurn} />}
        </div>
      </header>

      <main className="relative min-h-0 flex-1">
        {tab === 'map' && (
          <div className="flex h-full flex-col">
            <div className="relative min-h-0 flex-1">
              <Board
                ref={boardRef}
                touch
                tokens={tokens}
                options={myTurn ? options : undefined}
                from={myTurn ? myStation : null}
                selected={dest}
                onSelect={myTurn ? (s) => setDest(s) : undefined}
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
              <div className="pointer-events-none absolute left-2 top-10 flex flex-col gap-1.5">
                {!isX && game.mrx.lastRevealed && (
                  <div className="panel px-2.5 py-1.5 text-xs">
                    Mr. X last seen at <b>{game.mrx.lastRevealed.station}</b> (round {game.mrx.lastRevealed.round})
                  </div>
                )}
                {nextReveal && (
                  <div className="panel px-2.5 py-1.5 text-xs">
                    {isX ? 'You surface' : 'Reveal'} on round <b>{nextReveal}</b>
                  </div>
                )}
              </div>
            </div>

            <AnimatePresence initial={false}>
              {myTurn && (
                <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} className="rounded-t-lg border-t border-line bg-ivory px-3 pb-2 pt-2 shadow-[0_-6px_20px_rgba(0,0,0,0.12)]">
                  <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-line-dark/40" />
                  {dest === null ? (
                    <>
                      <div className="mb-2 flex items-center justify-between">
                        <div className="eyebrow">Choose a destination</div>
                        {isX && view.canDoubleMove && (
                          <button
                            className="btn btn-brass !min-h-0 !px-3 !py-1.5 text-xs"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              const r = await doubleMove(game.version);
                              setBusy(false);
                              if (!r.ok) toast('error', r.error);
                            }}
                          >
                            <Icon name="double" size={14} /> Double move
                          </button>
                        )}
                      </div>
                      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-thin">
                        {groupOptions(options).map((g) => (
                          <button key={g.to} className="flex shrink-0 flex-col items-center gap-1 rounded-md border border-line-dark bg-white px-3 py-2 active:bg-ivory-2" onClick={() => { setDest(g.to); boardRef.current?.focus(g.to, 1.0); }}>
                            <span className="display text-2xl leading-none text-forest">{g.to}</span>
                            <span className="flex gap-1">
                              {g.tickets.map((t) => (
                                <span key={t} className="rounded-sm px-1 py-0.5 text-white" style={{ background: t === 'black' ? '#1b1b1b' : t === 'taxi' ? '#c39a39' : t === 'bus' ? '#a94b40' : '#345c87' }}>
                                  <Icon name={TICKET_ICON[t]} size={12} />
                                </span>
                              ))}
                            </span>
                          </button>
                        ))}
                        {options.length === 0 && <div className="text-sm text-slate">No legal moves. The host may skip your turn.</div>}
                      </div>
                    </>
                  ) : (
                    <div>
                      <div className="flex items-center justify-between">
                        <div className="display text-xl text-forest">
                          {myStation} <span className="text-slate">to</span> {dest}
                        </div>
                        <button className="btn btn-outline !min-h-0 !px-2.5 !py-1 text-xs" onClick={() => setDest(null)}>
                          <Icon name="cancel" size={14} /> Change
                        </button>
                      </div>
                      <div className="mt-2 grid grid-cols-3 gap-2">
                        {destTickets.map((t) => (
                          <TicketCard key={t} ticket={t} count={myTickets?.[t] ?? 0} selected={ticket === t} onClick={() => setTicket(t)} compact />
                        ))}
                      </div>
                      <div className="mt-1 text-xs text-slate">{ticket ? `${TICKET_LABEL[ticket]} ticket: ${myTickets?.[ticket] ?? 0} left, ${Math.max(0, (myTickets?.[ticket] ?? 0) - 1)} after this move.` : 'Pick which ticket to use.'}</div>
                      <button className="btn btn-primary mt-2 w-full text-base" disabled={!ticket || busy} onClick={submit}>
                        {busy ? <Spinner /> : <><Icon name="confirm" /> Confirm {ticket ? TICKET_LABEL[ticket].toLowerCase() : ''} to {dest}</>}
                      </button>
                      {isX && ticket === 'black' && <p className="mt-1 text-center text-[11px] text-slate">Detectives will only see a black ticket.</p>}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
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
                <li key={id} className={`flex items-center gap-2 rounded-md border px-3 py-2 text-sm ${id === meId ? 'border-brass bg-brass/10' : 'border-line bg-white/50'}`}>
                  <span className="h-3.5 w-3.5 rounded-full" style={{ background: detectiveColor(game.detectiveOrder, id) }} />
                  <span className="font-semibold">{i + 1}. {playerName(room.players, id)}</span>
                  <span className="ml-auto text-slate">station {game.detectives[id].station}</span>
                </li>
              ))}
            </ul>
            <div className="mt-6">
              <Legend />
            </div>
            <h2 className="eyebrow mt-6">Rule pointers</h2>
            <div className="mt-2">
              <RulesGuide rules={room.rules} compact />
            </div>
          </div>
        )}

        {tab === 'log' && (
          <div className="h-full overflow-y-auto p-4 scrollbar-thin">
            <EventLog events={game.events} players={room.players} limit={80} />
          </div>
        )}
      </main>

      <nav className="safe-bottom grid grid-cols-3 border-t border-line bg-ivory pt-1">
        {(
          [
            ['map', 'map', 'Map'],
            ['tickets', 'ticket', 'Tickets'],
            ['log', 'history', 'Log'],
          ] as Array<[Tab, IconName, string]>
        ).map(([t, icon, label]) => (
          <button key={t} onClick={() => setTab(t)} className={`flex flex-col items-center gap-0.5 py-1.5 text-[11px] font-semibold ${tab === t ? 'text-forest' : 'text-slate'}`} aria-pressed={tab === t}>
            <Icon name={icon} size={20} />
            {label}
          </button>
        ))}
      </nav>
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
