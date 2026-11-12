import { useEffect, useMemo, useRef, useState } from 'react';
import { buildRecap, type GameRecord, type PlayerPublic, type PublicGameState, type Recap as RecapData, type Ticket } from '@sy/shared';
import { Board, type BoardHandle, type TokenSpec } from './Board';
import { Avatar, Icon, type IconName } from './icons';
import { burst, burstCentre } from './Magic';
import { detectiveColor, playerName, TICKET_COLOR, TICKET_ICON, TICKET_LABEL } from '../lib/format';
import { playTransport } from '../lib/sound';
import { fun } from '../lib/fun';
import { recapText, renderShareCard } from '../lib/shareCard';

type TabId = 'replay' | 'stats' | 'awards' | 'share' | 'history';
const TABS: Array<[TabId, IconName, string]> = [
  ['replay', 'play', 'Replay'],
  ['stats', 'users', 'Stats'],
  ['awards', 'badge', 'Awards'],
  ['share', 'camera', 'Share'],
  ['history', 'history', 'History'],
];

interface Frame {
  mrx: number;
  dets: Record<string, number>;
  trail: number[];
}

function buildFrames(r: RecapData): Frame[] {
  const dets = { ...r.starts.detectives };
  let mrx = r.starts.mrx;
  const trail = [mrx];
  const out: Frame[] = [{ mrx, dets: { ...dets }, trail: [...trail] }];
  for (const s of r.steps) {
    if (s.kind === 'mrx') {
      mrx = s.to;
      trail.push(mrx);
    } else dets[s.playerId] = s.to;
    out.push({ mrx, dets: { ...dets }, trail: [...trail] });
  }
  return out;
}

export function Recap({ game, players, records, roomName, code, compact = false, onClose, actions }: { game: PublicGameState; players: PlayerPublic[]; records: GameRecord[]; roomName: string; code: string; compact?: boolean; onClose?: () => void; actions?: React.ReactNode }) {
  const nameOf = (id: string) => playerName(players, id);
  const recap = useMemo(() => buildRecap(game, nameOf), [game, players]); // eslint-disable-line react-hooks/exhaustive-deps
  const frames = useMemo(() => buildFrames(recap), [recap]);
  const [tab, setTab] = useState<TabId>('replay');
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [follow, setFollow] = useState(!compact);
  const boardRef = useRef<BoardHandle>(null);
  const last = frames.length - 1;

  useEffect(() => {
    if (!playing) return;
    if (i >= last) {
      setPlaying(false);
      fun.fanfare();
      burstCentre(70);
      return;
    }
    const t = window.setTimeout(() => {
      const step = recap.steps[i];
      setI(i + 1);
      if (step) playTransport(step.kind === 'mrx' && !step.revealed ? 'black' : step.ticket);
    }, 1150 / speed);
    return () => clearTimeout(t);
  }, [playing, i, last, speed, recap.steps]);

  const frame = frames[i];
  const step = i > 0 ? recap.steps[i - 1] : null;
  useEffect(() => {
    if (follow && step) boardRef.current?.focus(step.to, compact ? 0.55 : 0.7);
    else if (follow && !step) boardRef.current?.fit();
  }, [i, follow]); // eslint-disable-line react-hooks/exhaustive-deps

  const tokens: TokenSpec[] = [
    ...game.detectiveOrder.map<TokenSpec>((id, n) => ({ id, station: frame.dets[id], color: detectiveColor(game.detectiveOrder, id), label: String(n + 1), kind: 'detective', name: nameOf(id), role: `Detective ${n + 1}` })),
    { id: 'mrx', station: frame.mrx, color: '#1b1b1b', label: 'X', kind: 'mrx', name: nameOf(game.mrxPlayerId), role: 'Mr. X' },
  ];

  const roundOf = step?.round ?? 0;
  const mrxName = nameOf(game.mrxPlayerId);

  return (
    <div className={`flex min-h-0 flex-1 gap-5 ${compact ? 'flex-col' : 'lg:flex-row flex-col'}`}>
      <div className={`flex min-h-0 flex-col gap-3 ${compact ? 'h-[40vh] shrink-0' : 'lg:w-[58%] min-h-[50vh] lg:min-h-0'}`}>
        <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl border border-line-dark">
          <Board ref={boardRef} tokens={tokens} trail={frame.trail} highlight={step?.to ?? null} touch={compact} className="h-full w-full" />
          <div className="pointer-events-none absolute left-3 top-3 max-w-[85%]">
            <div className="panel-dark px-3 py-2">
              <div className="eyebrow">{i === 0 ? 'Starting positions' : i >= last ? 'Final position' : `Round ${roundOf}`}</div>
              <div className="flex items-center gap-2 text-sm font-semibold text-ivory">
                {step ? (
                  <>
                    <Icon name={TICKET_ICON[step.ticket]} size={16} style={{ color: TICKET_COLOR[step.ticket] }} />
                    <span className="truncate">
                      {step.kind === 'mrx' ? mrxName : nameOf(step.playerId)} {step.from} to {step.to}
                      {step.kind === 'mrx' && step.revealed ? ' (revealed)' : ''}
                    </span>
                  </>
                ) : (
                  <span>Everyone at their starting station</span>
                )}
              </div>
            </div>
          </div>
        </div>
        <div className="panel-dark flex items-center gap-2 px-3 py-2">
          <button className="btn-icon" aria-label="Back to start" onClick={() => { setPlaying(false); setI(0); }}>
            <Icon name="restart" size={18} />
          </button>
          <button className="btn-icon" aria-label="Previous move" onClick={() => { setPlaying(false); setI(Math.max(0, i - 1)); }}>
            <Icon name="undo" size={18} />
          </button>
          <button className="btn btn-primary !px-4" onClick={() => { if (i >= last) setI(0); setPlaying((p) => !p); }}>
            <Icon name={playing ? 'pause' : 'play'} size={18} /> {playing ? 'Pause' : i >= last ? 'Replay' : 'Play'}
          </button>
          <button className="btn-icon" aria-label="Next move" onClick={() => { setPlaying(false); setI(Math.min(last, i + 1)); }}>
            <Icon name="skip" size={18} />
          </button>
          <input type="range" min={0} max={last} value={i} onChange={(e) => { setPlaying(false); setI(Number(e.target.value)); }} className="mx-1 h-1.5 min-w-0 flex-1 accent-[#ecd299]" aria-label="Replay position" />
          <button className="chip !px-2 text-xs" onClick={() => setSpeed((s) => (s >= 4 ? 1 : s * 2))} aria-label="Replay speed">
            {speed}x
          </button>
          <button className="chip !px-2 text-xs" aria-pressed={follow} onClick={() => { setFollow((f) => !f); if (follow) boardRef.current?.fit(); }}>
            Follow
          </button>
        </div>
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex gap-1 overflow-x-auto rounded-lg border border-line-dark bg-night-2 p-1" role="tablist">
          {TABS.map(([id, icon, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-2 text-sm font-semibold ${tab === id ? 'bg-brass text-[#1a1407]' : 'text-ivory/80 hover:bg-night-3'}`}>
              <Icon name={icon} size={16} /> {label}
            </button>
          ))}
        </div>
        <div className="scrollbar-thin mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
          {tab === 'replay' && <ReplayList recap={recap} i={i} onJump={(n) => { setPlaying(false); setI(n); }} nameOf={nameOf} mrxName={mrxName} />}
          {tab === 'stats' && <StatsTab recap={recap} game={game} players={players} />}
          {tab === 'awards' && <AwardsTab recap={recap} players={players} game={game} />}
          {tab === 'share' && <ShareTab recap={recap} game={game} roomName={roomName} code={code} />}
          {tab === 'history' && <HistoryTab records={records} currentId={String(game.startedAt)} />}
        </div>
        {(actions || onClose) && (
          <div className="mt-3 flex flex-wrap gap-2">
            {actions}
            {onClose && (
              <button className="btn btn-outline" onClick={onClose}>
                Close
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function ReplayList({ recap, i, onJump, nameOf, mrxName }: { recap: RecapData; i: number; onJump: (n: number) => void; nameOf: (id: string) => string; mrxName: string }) {
  const rounds = new Map<number, number[]>();
  recap.steps.forEach((s, n) => rounds.set(s.round, [...(rounds.get(s.round) ?? []), n]));
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [i]);
  return (
    <ol className="flex flex-col gap-2">
      {[...rounds.entries()].map(([round, idxs]) => (
        <li key={round} className="panel-dark p-2">
          <div className="eyebrow mb-1">Round {round}</div>
          <div className="flex flex-col gap-1">
            {idxs.map((n) => {
              const s = recap.steps[n];
              const active = n + 1 === i;
              return (
                <button key={n} ref={active ? ref : undefined} onClick={() => onJump(n + 1)} className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm ${active ? 'bg-brass/20 ring-1 ring-brass/60' : n + 1 < i ? 'opacity-70' : ''} hover:bg-night-3`}>
                  <span className="flex h-6 w-6 items-center justify-center rounded" style={{ background: TICKET_COLOR[s.ticket], color: '#111' }}>
                    <Icon name={TICKET_ICON[s.ticket as Ticket]} size={14} />
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    <b>{s.kind === 'mrx' ? mrxName : nameOf(s.playerId)}</b> {s.from} to {s.to}
                  </span>
                  {s.revealed && <span className="chip !py-0 text-[10px]">revealed</span>}
                </button>
              );
            })}
          </div>
        </li>
      ))}
    </ol>
  );
}

function TicketCounts({ tickets }: { tickets: Partial<Record<Ticket, number>> }) {
  const entries = (Object.entries(tickets) as Array<[Ticket, number]>).filter(([, n]) => n > 0);
  if (!entries.length) return <span className="text-xs text-slate">No moves</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {entries.map(([t, n]) => (
        <span key={t} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold text-[#111]" style={{ background: TICKET_COLOR[t] }}>
          <Icon name={TICKET_ICON[t]} size={12} /> {TICKET_LABEL[t]} {n}
        </span>
      ))}
    </div>
  );
}

function StatsTab({ recap, game, players }: { recap: RecapData; game: PublicGameState; players: PlayerPublic[] }) {
  const t = recap.totals;
  const tiles: Array<[string, string]> = [
    ['Rounds', String(t.rounds)],
    ['Reveals', String(t.revealsSeen)],
    ['Longest hidden', `${t.hiddenStreak}`],
    ['Ferries', String(t.ferryCrossings)],
    ['Double moves', String(t.doubleMoves)],
    ['Minutes', String(Math.max(1, Math.round(t.durationMs / 60000)))],
  ];
  const maxD = Math.max(4, ...recap.pressure.map((p) => p.dist));
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2">
        {tiles.map(([l, v]) => (
          <div key={l} className="panel-dark p-2.5">
            <div className="eyebrow">{l}</div>
            <div className="display text-2xl text-brass-2">{v}</div>
          </div>
        ))}
      </div>
      <div className="panel-dark p-3">
        <div className="eyebrow">Pressure on Mr. X</div>
        <p className="text-xs text-slate">Gap between the closest detective and Mr. X at the end of each round. Taller bars mean he was closer to being caught.</p>
        <div className="mt-2 flex h-24 items-end gap-[3px]" role="img" aria-label="Pressure chart">
          {recap.pressure.map((p) => {
            const h = ((maxD + 1 - p.dist) / (maxD + 1)) * 100;
            return <div key={p.round} title={`Round ${p.round}: ${p.dist} steps`} className="flex-1 rounded-t-sm" style={{ height: `${Math.max(6, h)}%`, background: p.dist <= 1 ? '#ff5547' : p.dist <= 2 ? '#ffcc33' : '#1be7d6', opacity: 0.9 }} />;
          })}
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-slate">
          <span>Round {recap.pressure[0]?.round ?? 1}</span>
          <span>Round {recap.pressure.at(-1)?.round ?? ''}</span>
        </div>
      </div>
      {recap.stats.map((s) => {
        const p = players.find((x) => x.id === s.id);
        return (
          <div key={s.id} className="panel-dark flex items-start gap-3 p-3">
            <Avatar id={p?.avatar ?? 'hat'} size={38} tone={s.role === 'mrx' ? 'dark' : 'brass'} />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate font-semibold text-ivory" style={s.role === 'detective' ? { color: detectiveColor(game.detectiveOrder, s.id) } : undefined}>{s.name}</span>
                <span className="eyebrow">{s.role === 'mrx' ? 'Mr. X' : 'Detective'}</span>
              </div>
              <div className="mt-1 text-xs text-slate">
                {s.moves} moves · {s.stationsVisited} stations
                {s.avgDistance !== null && ` · ${s.avgDistance.toFixed(1)} steps from Mr. X on average`}
              </div>
              <div className="mt-2">
                <TicketCounts tickets={s.tickets} />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

const AWARD_ICON: Record<string, IconName> = { catcher: 'badge', bloodhound: 'magnifier', closecall: 'eye', ghost: 'mask', roamer: 'compass', tube: 'underground', bus: 'bus', ferry: 'ferry', double: 'double' };

function AwardsTab({ recap, players, game }: { recap: RecapData; players: PlayerPublic[]; game: PublicGameState }) {
  if (!recap.awards.length) return <p className="text-sm text-slate">No awards this time.</p>;
  return (
    <div className="grid gap-2">
      {recap.awards.map((a, n) => {
        const p = players.find((x) => x.id === a.playerId);
        return (
          <div key={a.id} className="panel-dark flex items-center gap-3 p-3" style={{ animation: `award-in .5s ${n * 0.08}s both` }}>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-brass/50 bg-brass/10 text-brass-2">
              <Icon name={AWARD_ICON[a.id] ?? 'badge'} size={24} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="display magic-text text-xl">{a.title}</div>
              <div className="flex items-center gap-1.5 text-sm font-semibold text-ivory">
                {p && <Avatar id={p.avatar} size={18} tone={p.id === game.mrxPlayerId ? 'dark' : 'brass'} />} {a.who}
              </div>
              <div className="text-xs text-slate">{a.detail}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ShareTab({ recap, game, roomName, code }: { recap: RecapData; game: PublicGameState; roomName: string; code: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    let alive = true;
    let u: string | null = null;
    renderShareCard(recap, game, { roomName, code })
      .then((b) => {
        if (!alive) return;
        u = URL.createObjectURL(b);
        setBlob(b);
        setUrl(u);
      })
      .catch(() => setMsg('Could not draw the card'));
    return () => {
      alive = false;
      if (u) URL.revokeObjectURL(u);
    };
  }, [recap, game, roomName, code]);

  const file = blob ? new File([blob], `scotland-yard-${code}.png`, { type: 'image/png' }) : null;
  const canShare = !!file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(''), 2200);
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-hidden rounded-xl border border-brass/40 bg-night-2">{url ? <img src={url} alt="Shareable result card" className="w-full" /> : <div className="flex aspect-[4/5] items-center justify-center text-sm text-slate">Drawing the card...</div>}</div>
      <div className="flex flex-wrap gap-2">
        <a className={`btn btn-primary ${blob ? '' : 'pointer-events-none opacity-50'}`} href={url ?? undefined} download={`scotland-yard-${code}.png`} onClick={(e) => burst(e.clientX, e.clientY, 24)}>
          <Icon name="camera" /> Save image
        </a>
        {canShare && (
          <button className="btn btn-outline" onClick={() => void navigator.share({ files: [file!], text: recap.headline }).catch(() => {})}>
            <Icon name="phone" /> Share
          </button>
        )}
        <button
          className="btn btn-outline"
          onClick={() => {
            const text = recapText(recap, game, code);
            void navigator.clipboard?.writeText(text).then(() => flash('Summary copied'), () => flash('Copy is not available here'));
          }}
        >
          <Icon name="edit" /> Copy summary
        </button>
      </div>
      {msg && <p className="text-sm text-ferry">{msg}</p>}
    </div>
  );
}

function HistoryTab({ records, currentId }: { records: GameRecord[]; currentId: string }) {
  const board = useMemo(() => {
    const m = new Map<string, { games: number; wins: number; asX: number; xWins: number }>();
    const bump = (n: string, win: boolean, x: boolean) => {
      const e = m.get(n) ?? { games: 0, wins: 0, asX: 0, xWins: 0 };
      e.games += 1;
      if (win) e.wins += 1;
      if (x) {
        e.asX += 1;
        if (win) e.xWins += 1;
      }
      m.set(n, e);
    };
    for (const r of records) {
      bump(r.mrx, r.winner === 'mrx', true);
      for (const d of r.detectives) bump(d, r.winner === 'detectives', false);
    }
    return [...m.entries()].sort((a, b) => b[1].wins - a[1].wins || a[1].games - b[1].games);
  }, [records]);
  if (!records.length) return <p className="text-sm text-slate">Finished games in this room will be listed here.</p>;
  return (
    <div className="flex flex-col gap-3">
      <div className="panel-dark p-3">
        <div className="eyebrow">Room scoreboard</div>
        <table className="mt-2 w-full text-sm">
          <thead className="text-left text-xs text-slate">
            <tr><th className="py-1">Player</th><th>Wins</th><th>Games</th><th>As Mr. X</th></tr>
          </thead>
          <tbody>
            {board.map(([name, s], n) => (
              <tr key={name} className="border-t border-line-dark">
                <td className="py-1.5 font-semibold text-ivory">{name}{n === 0 && s.wins > 0 && board.length > 1 ? <span className="chip ml-2 !py-0 text-[10px]">leader</span> : null}</td>
                <td className="text-brass-2">{s.wins}</td>
                <td>{s.games}</td>
                <td>{s.asX ? `${s.xWins}/${s.asX}` : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="eyebrow">Past games</div>
      <ol className="flex flex-col gap-2">
        {[...records].reverse().map((r) => (
          <li key={r.id} className={`panel-dark p-3 ${r.id === currentId ? 'ring-1 ring-brass/60' : ''}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="font-semibold text-ivory">{r.headline}</div>
              <span className="chip shrink-0 text-[10px]">{r.winner === 'mrx' ? 'Mr. X won' : 'Detectives won'}</span>
            </div>
            <div className="mt-1 text-xs text-slate">
              {new Date(r.finishedAt).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {r.rounds} rounds · {Math.max(1, Math.round(r.durationMs / 60000))} min · Mr. X {r.mrx}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
