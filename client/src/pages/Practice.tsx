import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { activeMap, applyDoubleMove, applyMove, board, chooseDetectiveMove, chooseMrXMove, createGame, defaultRules, legalMoves, stationOn, toPublic, type EngineState, type Rules, type Ticket } from '@sy/shared';
import { Board, type BoardHandle, type TokenSpec } from '../components/Board';
import { AnimatePresence } from 'framer-motion';
import { Icon, type IconName } from '../components/icons';
import { Stamp } from '../components/Stamp';
import { TicketCard } from '../components/ui';
import { DETECTIVE_COLORS, TICKET_HELP, TICKET_ICON, TICKET_LABEL } from '../lib/format';
import { fun } from '../lib/fun';
import { haptic } from '../lib/haptics';
import { playTransport, sfx } from '../lib/sound';

const NAMES: Record<string, string> = { you: 'You', b1: 'Watson', b2: 'Lestrade', x: 'Moriarty' };
const COLORS: Record<string, string> = { you: DETECTIVE_COLORS[3], b1: DETECTIVE_COLORS[0], b2: DETECTIVE_COLORS[1] };

function practiceRules(): Rules {
  const d = defaultRules();
  const m = (l: number[]) => l.map((id) => stationOn(activeMap, id));
  return {
    ...d,
    rounds: 10,
    revealRounds: [3, 6, 9],
    mrxStartStations: m(d.mrxStartStations),
    detectiveStartStations: m(d.detectiveStartStations),
    mrxTickets: { ...d.mrxTickets, double: 1 },
    timer: { ...d.timer, enabled: false },
  };
}

const SLIDES: Array<{ art: string; title: string; body: string }> = [
  { art: 'mrx', title: 'Catch Mr. X', body: 'One player is a fugitive hiding in London. Everyone else is a detective hunting him.' },
  { art: 'detective', title: 'You are a detective', body: 'Your pin says YOU. Glowing stations are everywhere you can go this turn.' },
  { art: 'stamps', title: 'Pick a ticket', body: 'Taxi for short hops, bus for medium, underground for long jumps. Each trip spends one ticket.' },
  { art: 'eye', title: 'He leaves clues', body: 'You never see where Mr. X is. You see the ticket he used, and now and then the station he just left.' },
  { art: 'check', title: 'Win together', body: 'Land on his station to catch him. If he survives every round, he escapes. Ready to try?' },
];

/**
 * A short practice game that runs entirely in the browser: you are a detective, the computer plays the other two
 * detectives and Mr. X. Friendly tips explain each step. It can be skipped at any time.
 */
export default function Practice() {
  const nav = useNavigate();
  const boardRef = useRef<BoardHandle>(null);
  const rules = useMemo(practiceRules, []);
  const newGame = () => createGame({ rules, mrxPlayerId: 'x', detectiveIds: ['you', 'b1', 'b2'], board });
  const [g, setG] = useState<EngineState>(newGame);
  const [dest, setDest] = useState<number | null>(null);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [intro, setIntro] = useState(true);
  const [slide, setSlide] = useState(0);
  const [exitAsk, setExitAsk] = useState(false);
  const [made, setMade] = useState(0);
  const lastReveal = useRef(0);

  const pub = useMemo(() => toPublic(g), [g]);
  const myTurn = g.phase === 'playing' && g.activePlayerId === 'you';
  const options = useMemo(() => (myTurn ? legalMoves(g, board, 'you') : []), [g, myTurn]);
  const myStation = g.detectives.you.station;
  const tickets = g.detectives.you.tickets;
  const destOptions = options.filter((o) => o.to === dest);
  const destTickets = useMemo(() => [...new Set(destOptions.flatMap((o) => o.tickets))], [destOptions]);

  // The computer takes its turns, with a short pause so you can follow.
  useEffect(() => {
    if (g.phase !== 'playing' || !g.activePlayerId || g.activePlayerId === 'you') return;
    const pid = g.activePlayerId;
    const t = window.setTimeout(() => {
      setG((cur) => {
        if (cur.activePlayerId !== pid || cur.phase !== 'playing') return cur;
        if (pid === 'x') {
          const plan = chooseMrXMove(cur, board);
          if (!plan) return cur;
          if (plan.wantDouble) return applyDoubleMove(cur, 'x').state;
          const r = applyMove(cur, board, 'x', plan.move.to, plan.move.ticket);
          if (r.result.ok) playTransport('black');
          return r.state;
        }
        const c = chooseDetectiveMove(cur, board, pid);
        if (!c) return cur;
        const r = applyMove(cur, board, pid, c.to, c.ticket);
        if (r.result.ok) playTransport(c.ticket);
        return r.state;
      });
    }, 1100);
    return () => clearTimeout(t);
  }, [g]);

  // Your turn: a nudge, a sound, and the map framed on your choices.
  useEffect(() => {
    if (!myTurn) return;
    setDest(null);
    setTicket(null);
    sfx.yourTurn();
    haptic('turn');
    const t = window.setTimeout(() => {
      const ids = [myStation, ...options.map((o) => o.to)];
      if (ids.length > 1) boardRef.current?.fitStations(ids, 110);
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myTurn, g.round]);

  // When Mr. X is shown, say so.
  useEffect(() => {
    const last = pub.mrx.lastRevealed;
    if (last && last.round !== lastReveal.current) {
      lastReveal.current = last.round;
      sfx.reveal();
      haptic('reveal');
    }
  }, [pub.mrx.lastRevealed]);

  useEffect(() => {
    if (g.phase !== 'finished') return;
    const won = g.winner === 'detectives';
    won ? sfx.win() : sfx.lose();
    haptic(won ? 'win' : 'lose');
  }, [g.phase, g.winner]);

  useEffect(() => {
    if (destTickets.length === 1) setTicket(destTickets[0]);
    else setTicket(null);
  }, [dest]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (to: number) => {
    setDest(to);
    boardRef.current?.ensureVisible([myStation, to], 190);
  };
  const confirm = () => {
    if (dest === null || !ticket) return;
    const r = applyMove(g, board, 'you', dest, ticket);
    if (!r.result.ok) {
      fun.error();
      haptic('error');
      return;
    }
    haptic('confirm');
    playTransport(ticket);
    setG(r.state);
    setMade((n) => n + 1);
    setDest(null);
    setTicket(null);
    setTimeout(() => boardRef.current?.centerOn(dest), 350);
  };

  const tokens: TokenSpec[] = (['you', 'b1', 'b2'] as const).map((id, i) => ({
    id,
    station: g.detectives[id].station,
    color: COLORS[id],
    label: String(i + 1),
    kind: 'detective' as const,
    name: NAMES[id],
    callout: id === 'you' ? 'YOU' : undefined,
    active: id === 'you',
  }));
  if (pub.mrx.lastRevealed) tokens.push({ id: 'ghost', station: pub.mrx.lastRevealed.station, color: '#0a0a0a', label: 'X', kind: 'ghost', name: NAMES.x });
  const trail = pub.mrx.log.filter((e) => e.revealed && typeof e.from === 'number').map((e) => e.from!);
  const nextReveal = rules.revealRounds.find((r) => r >= g.round);

  const tip =
    g.phase === 'finished'
      ? ''
      : !myTurn
        ? g.turn === 'mrx'
          ? 'Mr. X is moving in secret. You never see where he goes.'
          : 'The other detectives are moving.'
        : dest === null
          ? g.round === 1
            ? 'You are the pin marked YOU. Glowing stations are where you can go. Tap one.'
            : 'Tap a glowing station to choose where to go.'
          : destTickets.length > 1 && ticket === null
            ? 'More than one ticket works here. Pick one.'
            : 'Check your move, then press Confirm. Nothing moves until you do.';

  return (
    <div className="flex h-dvh flex-col bg-night">
      <header className="flex items-center justify-between gap-2 border-b border-line bg-night-2 px-3 py-2">
        <div className="min-w-0">
          <div className="eyebrow">Practice game</div>
          <div className="truncate text-sm font-semibold">
            Round {g.round} of {rules.rounds} · {nextReveal ? `Mr. X shows himself on round ${nextReveal}` : 'No more reveals'}
          </div>
        </div>
        <div className="flex gap-2">
          <button className="btn btn-outline !min-h-[44px] !px-3 text-sm" onClick={() => { setSlide(0); setIntro(true); }}>
            <Icon name="legend" size={16} /> Rules
          </button>
          <button className="btn btn-danger !min-h-[44px] !px-3 text-sm" onClick={() => setExitAsk(true)} aria-label="Exit tutorial">
            <Icon name="cancel" size={16} /> Exit
          </button>
        </div>
      </header>

      <div className="flex items-center gap-1.5 border-b border-line bg-night-2 px-3 py-1.5" aria-label="Lessons">
        {(
          [
            ['Move', made >= 1],
            ['Pick a ticket', made >= 2],
            ['See a reveal', !!pub.mrx.lastRevealed],
            ['Catch Mr. X', g.phase === 'finished' && g.winner === 'detectives'],
          ] as Array<[string, boolean]>
        ).map(([l, done]) => (
          <span key={l} className={`flex flex-1 items-center justify-center gap-1 border-2 border-ivory/70 px-1 py-1 text-[11px] font-black uppercase ${done ? 'bg-brass text-[#1a1407]' : 'text-ivory/80'}`}>
            {done && <Icon name="check" size={12} strokeWidth={3} />} {l}
          </span>
        ))}
      </div>
      <div className={`flex items-center gap-3 px-3 py-3 text-lg font-extrabold leading-snug ${myTurn ? 'bg-brass text-[#1a1407]' : 'border-b border-line bg-night-3'}`}>
        <Icon name={myTurn ? 'detective' : 'history'} size={28} />
        <span>{g.phase === 'finished' ? 'Game over' : tip}</span>
      </div>

      <main className="relative min-h-0 flex-1">
        <Board
          ref={boardRef}
          touch
          bare
          tokens={tokens}
          options={myTurn ? options : undefined}
          from={myTurn ? myStation : null}
          selected={dest}
          onSelect={myTurn ? choose : undefined}
          locateStation={myStation}
          trail={trail}
          className="h-full w-full"
          display={{ names: true }}
        />
        <div className="pointer-events-none absolute left-2 top-2 flex flex-col gap-1.5">
          <div className="panel-dark px-2.5 py-1.5 text-xs">
            Tickets: taxi <b>{tickets.taxi}</b> · bus <b>{tickets.bus}</b> · tube <b>{tickets.underground}</b>
          </div>
          {pub.mrx.lastRevealed && (
            <div className="panel-dark px-2.5 py-1.5 text-xs">
              Mr. X last seen at <b>{pub.mrx.lastRevealed.station}</b> (round {pub.mrx.lastRevealed.round})
            </div>
          )}
        </div>
      </main>

      {myTurn && (
        <div className="rounded-t-2xl border-t border-line-dark bg-night-2 px-3 pb-3 pt-2">
          {dest === null ? (
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-thin">
              {[...new Map(options.map((o) => [o.to, o])).values()].map((o) => (
                <button key={o.to} className="flex shrink-0 flex-col items-center gap-1.5 rounded-lg border border-line-dark bg-night-3 px-3 py-2 active:bg-night-4" onClick={() => choose(o.to)}>
                  <span className="display text-2xl leading-none">{o.to}</span>
                  <span className="flex gap-1">
                    {[...new Set(options.filter((x) => x.to === o.to).flatMap((x) => x.tickets))].map((t) => (
                      <Icon key={t} name={TICKET_ICON[t]} size={13} />
                    ))}
                  </span>
                </button>
              ))}
              {options.length === 0 && <div className="text-sm text-slate">You cannot move this turn.</div>}
            </div>
          ) : (
            <>
              {destTickets.length >= 1 && (
                <div className={`grid gap-2 ${destTickets.length > 2 ? 'grid-cols-3' : destTickets.length === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  {destTickets.map((t) => (
                    <div key={t}>
                      <TicketCard ticket={t} count={tickets[t]} selected={ticket === t} onClick={() => setTicket(t)} compact />
                      <div className="mt-1 text-center text-[10px] font-semibold text-slate">{TICKET_HELP[t].short}</div>
                    </div>
                  ))}
                </div>
              )}
              {ticket && (
                <p className="mb-1 mt-1 text-center text-sm">
                  Go from <b>{myStation}</b> to <b>{dest}</b> by <b>{TICKET_LABEL[ticket].toLowerCase()}</b>
                </p>
              )}
              <button className="btn btn-primary mt-2 w-full !min-h-[56px] text-lg" disabled={!ticket} onClick={confirm}>
                <Icon name="confirm" /> {ticket ? `Confirm: go to ${dest}` : 'Choose a ticket'}
              </button>
              <button className="mt-2 w-full text-center text-sm font-extrabold underline" onClick={() => (setDest(null), setTicket(null))}>
                Pick another station
              </button>
            </>
          )}
        </div>
      )}

      <AnimatePresence>
        {intro && (
          <motion.div key="intro" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[60] flex flex-col bg-night">
            <div className="flex items-center justify-between px-4 pt-4">
              <span className="eyebrow">How to play · {slide + 1} of {SLIDES.length}</span>
              <button className="btn btn-outline !min-h-[44px] !px-3 text-sm" onClick={() => nav('/')}>
                <Icon name="cancel" size={16} /> Exit
              </button>
            </div>
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 text-center">
              <AnimatePresence mode="wait">
                <motion.div key={slide} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.25 }} className="flex max-w-sm flex-col items-center">
                  <div className="flex h-36 w-36 items-center justify-center rounded-full border-[4px] border-ivory bg-brass text-[#1a1407] shadow-[6px_6px_0_rgba(0,0,0,0.5)]">
                    {SLIDES[slide].art === 'stamps' ? (
                      <div className="flex flex-col items-center gap-1">
                        <Stamp kind="taxi" size={34} />
                        <div className="flex gap-1"><Stamp kind="bus" size={34} /><Stamp kind="underground" size={34} /></div>
                      </div>
                    ) : (
                      <Icon name={SLIDES[slide].art as IconName} size={72} />
                    )}
                  </div>
                  <h2 className="display mt-6 text-4xl leading-tight">{SLIDES[slide].title}</h2>
                  <p className="mt-3 text-xl font-semibold leading-snug">{SLIDES[slide].body}</p>
                </motion.div>
              </AnimatePresence>
            </div>
            <div className="px-4 pb-6">
              <div className="mb-4 flex justify-center gap-2" aria-hidden>
                {SLIDES.map((_, i) => (
                  <span key={i} className={`h-3 border-2 border-ivory ${i === slide ? 'w-8 bg-brass' : 'w-3'}`} />
                ))}
              </div>
              <div className="flex gap-3">
                {slide > 0 && (
                  <button className="btn btn-outline !min-h-[56px] text-base" onClick={() => setSlide((n) => n - 1)}>
                    Back
                  </button>
                )}
                {slide < SLIDES.length - 1 ? (
                  <button className="btn btn-primary !min-h-[56px] flex-1 text-lg" onClick={() => setSlide((n) => n + 1)}>
                    Next
                  </button>
                ) : (
                  <button className="btn btn-primary !min-h-[56px] flex-1 text-lg" onClick={() => setIntro(false)}>
                    <Icon name="play" /> Start practising
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {exitAsk && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-5">
          <div className="panel w-full max-w-sm p-5 text-center">
            <h2 className="display text-2xl">Leave the tutorial?</h2>
            <p className="mt-2 text-sm text-slate">You can come back any time from the start screen.</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button className="btn btn-outline" onClick={() => setExitAsk(false)}>Keep going</button>
              <button className="btn btn-danger" onClick={() => nav('/')}>Exit</button>
            </div>
          </div>
        </div>
      )}

      {g.phase === 'finished' && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4">
          <div className="panel w-full max-w-sm p-6 text-center">
            <div className="eyebrow">Practice game over</div>
            <h2 className="display mt-1 text-3xl">{g.winner === 'detectives' ? 'You caught Mr. X!' : 'Mr. X got away'}</h2>
            <p className="mt-2 text-sm text-slate">{g.winReason}</p>
            <p className="mt-3 text-sm">{g.winner === 'detectives' ? 'Well done. You are ready for a real game.' : 'Tip: after a reveal, work out where he could have gone by the ticket he used.'}</p>
            <div className="mt-5 grid gap-2">
              <button
                className="btn btn-primary"
                onClick={() => {
                  setG(newGame());
                  setDest(null);
                  setTicket(null);
                  lastReveal.current = 0;
                }}
              >
                <Icon name="restart" /> Play another practice game
              </button>
              <button className="btn btn-outline" onClick={() => nav('/')}>
                Back to the start
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
}
