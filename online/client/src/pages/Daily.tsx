import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { activeMap, applyMove, board, chooseDetectiveMove, chooseMrXMove, createGame, defaultRules, legalMoves, possibleStations, startsOn, toPublic, type EngineState, type Rules, type Ticket } from '@sy/shared';
import { Board, type BoardHandle, type TokenSpec } from '../components/Board';
import { Icon } from '../components/icons';
import { TicketCard } from '../components/ui';
import { DETECTIVE_COLORS, TICKET_HELP, TICKET_LABEL } from '../lib/format';
import { escapeStars, dayNumber, huntStars, resultFor, saveResult, seedFor, seeded, shareText, starText, streak, totalStars, type DailyMode, type DailyResult } from '../lib/daily';
import { haptic } from '../lib/haptics';
import { playTransport, sfx } from '../lib/sound';

const DAY = dayNumber();

function rulesFor(mode: DailyMode): Rules {
  const d = defaultRules();
  return {
    ...d,
    rounds: mode === 'hunt' ? 15 : 12,
    revealRounds: mode === 'hunt' ? [3, 6, 9, 12, 15] : [4, 8],
    mrxStartStations: startsOn(activeMap, 'mrx', d.mrxStartStations),
    detectiveStartStations: startsOn(activeMap, 'detective', d.detectiveStartStations),
    mrxTickets: { ...d.mrxTickets, double: 0 },
    timer: { ...d.timer, enabled: false },
  };
}

/** The daily case: the same seeded game for everyone today. Hunt the computer's Mr. X, or be Mr. X and fool its detectives. */
export default function Daily() {
  const nav = useNavigate();
  const [mode, setMode] = useState<DailyMode | null>(null);
  const [tick, setTick] = useState(0);
  if (mode) return <Case key={`${mode}${tick}`} mode={mode} onExit={() => { setMode(null); setTick((n) => n + 1); }} />;
  const card = (m: DailyMode, title: string, text: string, icon: 'detective' | 'mrx') => {
    const r = resultFor(DAY, m);
    return (
      <button type="button" className="hp-opt daily-card" onClick={() => setMode(m)}>
        <span className="flex items-center gap-3">
          <Icon name={icon} size={30} />
          <span className="min-w-0 flex-1"><b>{title}</b><small>{text}</small></span>
        </span>
        <span className="daily-state">{r ? `${starText(r.stars)} · ${m === 'hunt' ? (r.won ? `caught on round ${r.rounds}` : 'he got away') : r.won ? 'escaped' : `caught on round ${r.rounds}`}` : 'Not played today'}</span>
      </button>
    );
  };
  return (
    <div className="pop pop-page host-page">
      <div className="pop-content mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-24 pt-5">
        <button type="button" className="back-chip" onClick={() => nav('/')} aria-label="Back to home"><span aria-hidden>&#8249;</span> Home</button>
        <h1 className="display mt-6 text-4xl text-white">Daily case</h1>
        <p className="mt-2 text-[15px] leading-snug text-white/75">Case no. {DAY}. Everyone gets the same board and the same computer opponent today. Your first finished game of each kind counts.</p>
        <div className="daily-stats" aria-label="Your record">
          <span><b>{streak()}</b> day streak</span>
          <span><b>{totalStars()}</b> stars</span>
        </div>
        <section className="hp-card mt-3" aria-label="Pick today's case">
          <div className="grid gap-2">
            {card('hunt', 'Hunt', 'You and two computer detectives chase Mr. X. Catch him in 8 rounds or fewer for three stars.', 'detective')}
            {card('escape', 'Escape', 'You are Mr. X. Slip past three computer detectives for 12 rounds. Leave them guessing for the third star.', 'mrx')}
          </div>
        </section>
        <p className="mt-3 text-[13px] leading-snug text-white/60">Results are kept on this device. Boards differ by map, so your streak follows the map you have chosen.</p>
      </div>
    </div>
  );
}

function Case({ mode, onExit }: { mode: DailyMode; onExit: () => void }) {
  const boardRef = useRef<BoardHandle>(null);
  const rules = useMemo(() => rulesFor(mode), [mode]);
  const rnd = useRef(seeded(seedFor(DAY, mode, activeMap)));
  const hunt = mode === 'hunt';
  const me = hunt ? 'you' : 'x';
  const botIds = hunt ? ['b1', 'b2'] : ['b1', 'b2', 'b3'];
  const [g, setG] = useState<EngineState>(() => createGame({ rules, mrxPlayerId: 'x', detectiveIds: hunt ? ['you', ...botIds] : botIds, board, random: rnd.current, now: 0 }));
  const [dest, setDest] = useState<number | null>(null);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [result, setResult] = useState<(DailyResult & { counted: boolean }) | null>(null);
  const [copied, setCopied] = useState(false);

  const pub = useMemo(() => toPublic(g), [g]);
  const myTurn = g.phase === 'playing' && g.activePlayerId === me;
  const options = useMemo(() => (myTurn ? legalMoves(g, board, me) : []), [g, myTurn, me]);
  const myStation = hunt ? g.detectives.you.station : g.mrx.station;
  const tickets = hunt ? g.detectives.you.tickets : g.mrx.tickets;
  const destTickets = useMemo(() => [...new Set(options.filter((o) => o.to === dest).flatMap((o) => o.tickets))], [options, dest]);
  const suspects = useMemo(() => (hunt ? 0 : possibleStations(g, board).size), [g, hunt]);

  // The computer plays every seat that is not yours.
  useEffect(() => {
    if (g.phase !== 'playing' || !g.activePlayerId || g.activePlayerId === me) return;
    const pid = g.activePlayerId;
    const t = window.setTimeout(() => {
      setG((cur) => {
        if (cur.activePlayerId !== pid || cur.phase !== 'playing') return cur;
        if (pid === 'x') {
          const plan = chooseMrXMove(cur, board, rnd.current);
          if (!plan) return cur;
          const r = applyMove(cur, board, 'x', plan.move.to, plan.move.ticket);
          if (r.result.ok) playTransport('black');
          return r.state;
        }
        const c = chooseDetectiveMove(cur, board, pid, rnd.current);
        if (!c) return cur;
        const r = applyMove(cur, board, pid, c.to, c.ticket);
        if (r.result.ok) playTransport(c.ticket);
        return r.state;
      });
    }, 900);
    return () => clearTimeout(t);
  }, [g, me]);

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

  useEffect(() => {
    setTicket(destTickets.length === 1 ? destTickets[0] : null);
  }, [dest]); // eslint-disable-line react-hooks/exhaustive-deps

  // Score the game once, when it ends.
  useEffect(() => {
    if (g.phase !== 'finished' || result) return;
    const won = hunt ? g.winner === 'detectives' : g.winner === 'mrx';
    const r: DailyResult = hunt
      ? { won, rounds: won ? g.round : 0, stars: huntStars(g.round, won) }
      : { won, rounds: g.round, suspects: possibleStations(g, board).size, stars: escapeStars(won, possibleStations(g, board).size) };
    const counted = saveResult(DAY, mode, r);
    setResult({ ...r, counted });
    won ? sfx.win() : sfx.lose();
    haptic(won ? 'win' : 'lose');
  }, [g, hunt, mode, result]);

  const confirm = () => {
    if (dest === null || !ticket) return;
    const r = applyMove(g, board, me, dest, ticket);
    if (!r.result.ok) {
      haptic('error');
      return;
    }
    haptic('confirm');
    playTransport(ticket);
    setG(r.state);
    setDest(null);
    setTicket(null);
  };

  const tokens: TokenSpec[] = [];
  if (hunt) {
    (['you', ...botIds] as const).forEach((id, i) => tokens.push({ id, station: g.detectives[id].station, color: DETECTIVE_COLORS[(i + 3) % DETECTIVE_COLORS.length], label: String(i + 1), kind: 'detective', callout: id === 'you' ? 'YOU' : undefined, active: id === 'you' }));
    if (pub.mrx.lastRevealed) tokens.push({ id: 'ghost', station: pub.mrx.lastRevealed.station, color: '#0a0a0a', label: 'X', kind: 'ghost' });
  } else {
    botIds.forEach((id, i) => tokens.push({ id, station: g.detectives[id].station, color: DETECTIVE_COLORS[i % DETECTIVE_COLORS.length], label: String(i + 1), kind: 'detective' }));
    tokens.push({ id: 'x', station: g.mrx.station, color: '#f2c230', label: 'X', kind: 'mrx', callout: 'YOU', active: true });
  }
  const nextReveal = rules.revealRounds.find((r) => r >= g.round);
  const finished = g.phase === 'finished';
  const tip = finished ? 'Case closed' : !myTurn ? 'The computer is moving.' : dest === null ? (hunt ? 'Tap a glowing station to chase.' : 'Tap a glowing station to slip away. A black ticket hides how you travelled.') : destTickets.length > 1 && !ticket ? 'More than one ticket works here. Pick one.' : 'Check your move, then press Confirm.';

  const share = async () => {
    if (!result) return;
    const text = shareText(DAY, mode, result);
    try {
      if (navigator.share) await navigator.share({ text });
      else await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      /* cancelled */
    }
  };

  return (
    <div className="flex h-dvh flex-col bg-night">
      <header className="flex items-center justify-between gap-2 border-b border-line bg-night-2 px-3 py-2">
        <div className="min-w-0">
          <div className="eyebrow">Daily case {DAY} · {hunt ? 'Hunt' : 'Escape'}</div>
          <div className="truncate text-sm font-semibold">
            Round {Math.min(g.round, rules.rounds)} of {rules.rounds} · {nextReveal ? (hunt ? `Mr. X shows on round ${nextReveal}` : `You are shown on round ${nextReveal}`) : 'No more reveals'}
            {!hunt && !finished && <> · they suspect {suspects} stations</>}
          </div>
        </div>
        <button className="btn btn-outline !min-h-[44px] !px-3 text-sm" onClick={onExit}><Icon name="cancel" size={16} /> Leave</button>
      </header>
      <div className={`flex items-center gap-3 px-3 py-3 text-lg font-extrabold leading-snug ${myTurn ? 'bg-brass text-[#1a1407]' : 'border-b border-line bg-night-3'}`} role="status">
        <Icon name={myTurn ? (hunt ? 'detective' : 'mrx') : 'history'} size={28} />
        <span>{tip}</span>
      </div>
      <main className="relative min-h-0 flex-1">
        <Board ref={boardRef} touch bare tokens={tokens} options={myTurn ? options : undefined} from={myTurn ? myStation : null} selected={dest} onSelect={myTurn ? (to) => { setDest(to); boardRef.current?.ensureVisible([myStation, to], 190); } : undefined} locateStation={myStation} className="h-full w-full" display={{ names: false }} />
        <div className="pointer-events-none absolute left-2 top-2">
          <div className="panel-dark px-2.5 py-1.5 text-xs">
            Tickets: taxi <b>{tickets.taxi}</b> · bus <b>{tickets.bus}</b> · tube <b>{tickets.underground}</b>{!hunt && <> · black <b>{g.mrx.tickets.black}</b></>}
          </div>
        </div>
      </main>
      {myTurn && (
        <div className="rounded-t-2xl border-t border-line-dark bg-night-2 px-3 pb-3 pt-2">
          {dest === null ? (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {[...new Set(options.map((o) => o.to))].map((to) => (
                <button key={to} className="flex shrink-0 flex-col items-center rounded-lg border border-line-dark bg-night-3 px-4 py-2 active:bg-night-4" onClick={() => { setDest(to); boardRef.current?.ensureVisible([myStation, to], 190); }}>
                  <span className="display text-2xl leading-none">{to}</span>
                </button>
              ))}
              {options.length === 0 && <div className="text-sm text-slate">You cannot move this turn.</div>}
            </div>
          ) : (
            <>
              <div className={`grid gap-2 ${destTickets.length > 2 ? 'grid-cols-3' : destTickets.length === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {destTickets.map((t) => (
                  <div key={t}>
                    <TicketCard ticket={t} count={tickets[t]} selected={ticket === t} onClick={() => setTicket(t)} compact />
                    <div className="mt-1 text-center text-xs font-semibold text-slate">{TICKET_HELP[t].short}</div>
                  </div>
                ))}
              </div>
              {ticket && <p className="mb-1 mt-1 text-center text-sm">Go from <b>{myStation}</b> to <b>{dest}</b> by <b>{TICKET_LABEL[ticket].toLowerCase()}</b></p>}
              <button className="btn btn-primary mt-2 w-full !min-h-[56px] text-lg" disabled={!ticket} onClick={confirm}><Icon name="confirm" /> {ticket ? `Confirm: go to ${dest}` : 'Choose a ticket'}</button>
              <button className="mt-2 w-full text-center text-sm font-extrabold underline" onClick={() => { setDest(null); setTicket(null); }}>Pick another station</button>
            </>
          )}
        </div>
      )}
      {finished && result && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4">
          <div className="panel w-full max-w-sm p-6 text-center" role="dialog" aria-label="Case result">
            <div className="eyebrow">Daily case {DAY} · {hunt ? 'Hunt' : 'Escape'}</div>
            <h2 className="display mt-1 text-3xl">{result.won ? (hunt ? `Caught him on round ${result.rounds}` : 'You got away') : hunt ? 'He got away' : `Caught on round ${result.rounds}`}</h2>
            <p className="mt-2 text-3xl tracking-widest text-brass" aria-label={`${result.stars} of 3 stars`}>{starText(result.stars)}</p>
            <p className="mt-2 text-sm text-slate">
              {!result.counted ? 'Today\'s score for this case was already recorded, so this one was practice.' : hunt ? 'Three stars for 8 rounds or fewer, two for 12.' : result.won ? `The detectives still suspected ${result.suspects} stations. 30 or more earns three stars.` : 'Stay out of reach and use your black tickets to hide how you travel.'}
            </p>
            <div className="mt-5 grid gap-2">
              <button className="btn btn-primary" onClick={share}>{copied ? 'Copied' : 'Share result'}</button>
              <button className="btn btn-outline" onClick={onExit}>Back to the daily case</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
