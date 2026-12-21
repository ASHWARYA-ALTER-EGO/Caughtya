import { useEffect, useMemo, useRef, useState } from 'react';
import { buildRecap, type GameRecord, type PlayerPublic, type PublicGameState, type Recap as RecapData, type Ticket } from '@sy/shared';
import { Board, type BoardHandle, type TokenSpec } from './Board';
import { Avatar, Icon, type IconName } from './icons';
import { burst, burstCentre } from './Magic';
import { detectiveColor, playerName, TICKET_COLOR, TICKET_ICON, TICKET_LABEL } from '../lib/format';
import { fun } from '../lib/fun';
import { recapText, renderShareCard, type Viewer } from '../lib/shareCard';
import { SeasonBoard } from './Season';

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

export function Recap({ game, players, records, roomName, code, meId, compact = false, onClose, actions }: { meId?: string; game: PublicGameState; players: PlayerPublic[]; records: GameRecord[]; roomName: string; code: string; compact?: boolean; onClose?: () => void; actions?: React.ReactNode }) {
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
      setI(i + 1);
    }, 1150 / speed);
    return () => clearTimeout(t);
  }, [playing, i, last, speed, recap.steps]);

  const [full, setFull] = useState(false);
  const frame = frames[i];
  const step = i > 0 ? recap.steps[i - 1] : null;
  useEffect(() => {
    // Wait a beat so the map has its final size (after a full-screen toggle or first paint), then follow the move.
    const t = window.setTimeout(() => {
      if (follow && step) boardRef.current?.focus(step.to, full ? 1.0 : compact ? 0.55 : 0.7);
      else if (!step || !follow) boardRef.current?.fit();
    }, 60);
    return () => clearTimeout(t);
  }, [i, follow, full]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [full]);

  const tokens: TokenSpec[] = [
    ...game.detectiveOrder.map<TokenSpec>((id, n) => ({ id, station: frame.dets[id], color: detectiveColor(game.detectiveOrder, id), label: String(n + 1), kind: 'detective', name: nameOf(id), role: `Detective ${n + 1}` })),
    { id: 'mrx', station: frame.mrx, color: '#1b1b1b', label: 'X', kind: 'mrx', name: nameOf(game.mrxPlayerId), role: 'Mr. X' },
  ];

  const roundOf = step?.round ?? 0;
  const mrxName = nameOf(game.mrxPlayerId);

  return (
    <div className={`flex min-h-0 flex-1 gap-5 ${compact ? 'flex-col' : 'lg:flex-row flex-col'}`}>
      <div className={`flex min-h-0 flex-col gap-3 ${full ? 'fixed inset-0 z-[70] bg-night p-3' : compact ? 'h-[40vh] shrink-0' : 'lg:w-[58%] min-h-[50vh] lg:min-h-0'}`}>
        <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl border border-line-dark">
          <Board ref={boardRef} tokens={tokens} trail={frame.trail} highlight={step?.to ?? null} touch={compact} cover className="h-full w-full" />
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
            <Icon name={playing ? 'pause' : 'play'} size={18} /> <span className={compact ? 'sr-only' : ''}>{playing ? 'Pause' : i >= last ? 'Replay' : 'Play'}</span>
          </button>
          <button className="btn-icon" aria-label="Next move" onClick={() => { setPlaying(false); setI(Math.min(last, i + 1)); }}>
            <Icon name="skip" size={18} />
          </button>
          <input type="range" min={0} max={last} value={i} onChange={(e) => { setPlaying(false); setI(Number(e.target.value)); }} className="mx-1 h-1.5 min-w-0 flex-1 accent-[#ecd299]" aria-label="Replay position" />
          <button className="chip !px-2 text-xs" onClick={() => setSpeed((s) => (s >= 4 ? 1 : s * 2))} aria-label={`${speed}x, change replay speed`}>
            {speed}x
          </button>
          <button className="chip !px-2 text-xs" aria-pressed={follow} onClick={() => setFollow((f) => !f)}>
            Follow
          </button>
          <button className="btn-icon" aria-label={full ? 'Exit full screen' : 'Full-screen map'} title={full ? 'Exit full screen (Esc)' : 'Full-screen map'} onClick={() => setFull((f) => !f)}>
            <Icon name="fullscreen" size={18} />
          </button>
        </div>
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {(
          <div className={`rc-hero ${compact ? 'is-compact' : ''} ${game.winner === 'mrx' ? 'is-x' : 'is-det'}`}>
            <span className="rc-hero-kicker">{game.winner === 'mrx' ? 'Mr. X got away' : 'Mr. X is caught'}</span>
            <h2 className="rc-hero-title">{game.winner === 'mrx' ? `${mrxName} vanishes into the night` : `The detectives close the net`}</h2>
            {!compact && <p className="rc-hero-sub">{recap.headline}</p>}
            <div className="rc-hero-meta">
              <span><b>{recap.totals.rounds}</b> rounds</span>
              <span><b>{Math.max(1, Math.round(recap.totals.durationMs / 60000))}</b> min</span>
              <span><b>{recap.totals.revealsSeen}</b> reveals</span>
            </div>
          </div>
        )}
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
          {tab === 'share' && <ShareTab recap={recap} game={game} roomName={roomName} code={code} viewer={meId ? { name: playerName(players, meId), role: game.mrxPlayerId === meId ? 'mrx' : game.detectives[meId] ? 'detective' : null, won: game.winner === 'mrx' ? game.mrxPlayerId === meId : !!game.detectives[meId] } : undefined} />}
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
    <ol className="flex flex-col">
      {[...rounds.entries()].map(([round, idxs]) => (
        <li key={round} className="rc-round">
          <div className="rc-round-label">Round {round}</div>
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
                  {s.revealed && <span className="chip !py-0 text-xs">revealed</span>}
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
    <div className="flex flex-col gap-6">
      <div className="rc-tiles">
        {tiles.map(([l, v]) => (
          <div key={l} className="rc-tile">
            <div className="rc-tile-v">{v}</div>
            <div className="rc-tile-l">{l}</div>
          </div>
        ))}
      </div>
      <div className="rc-block">
        <div className="rc-block-title">Pressure on Mr. X</div>
        <p className="text-xs text-slate">Gap between the closest detective and Mr. X at the end of each round. Taller bars mean he was closer to being caught.</p>
        <div className="mt-2 flex h-24 items-end gap-[3px]" role="img" aria-label="Pressure chart">
          {recap.pressure.map((p) => {
            const h = ((maxD + 1 - p.dist) / (maxD + 1)) * 100;
            return <div key={p.round} title={`Round ${p.round}: ${p.dist} steps`} className="flex-1 rounded-t-sm" style={{ height: `${Math.max(6, h)}%`, background: p.dist <= 1 ? '#ff5547' : p.dist <= 2 ? '#ffcc33' : '#1be7d6', opacity: 0.9 }} />;
          })}
        </div>
        <div className="mt-1 flex justify-between text-xs text-slate">
          <span>Round {recap.pressure[0]?.round ?? 1}</span>
          <span>Round {recap.pressure.at(-1)?.round ?? ''}</span>
        </div>
      </div>
      {recap.stats.map((s) => {
        const p = players.find((x) => x.id === s.id);
        return (
          <div key={s.id} className="rc-player">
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
  const [first, ...rest] = recap.awards;
  const who = (a: (typeof recap.awards)[number]) => players.find((x) => x.id === a.playerId);
  const FirstIcon = AWARD_ICON[first.id] ?? 'badge';
  const fp = who(first);
  return (
    <div className="flex flex-col gap-6">
      <div className="rc-feature" style={{ animation: 'award-in .5s both' }}>
        <span className="rc-feature-medal"><Icon name={FirstIcon} size={34} /></span>
        <div className="min-w-0">
          <div className="rc-block-title">Player of the game</div>
          <div className="display magic-text text-3xl leading-none">{first.title}</div>
          <div className="mt-2 flex items-center gap-2 text-base font-semibold text-ivory">
            {fp && <Avatar id={fp.avatar} size={24} tone={fp.id === game.mrxPlayerId ? 'dark' : 'brass'} />} {first.who}
          </div>
          <div className="mt-1 text-sm text-slate">{first.detail}</div>
        </div>
      </div>
      {rest.length > 0 && (
        <div>
          <div className="rc-block-title">More awards</div>
          <ul className="rc-awards">
            {rest.map((a, n) => {
              const p = who(a);
              return (
                <li key={a.id} className="rc-award" style={{ animation: `award-in .5s ${0.1 + n * 0.07}s both` }}>
                  <span className="rc-award-ico"><Icon name={AWARD_ICON[a.id] ?? 'badge'} size={20} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-ivory">{a.title}</div>
                    <div className="truncate text-sm text-slate">{a.detail}</div>
                  </div>
                  <span className="rc-award-who">
                    {p && <Avatar id={p.avatar} size={20} tone={p.id === game.mrxPlayerId ? 'dark' : 'brass'} />} {a.who}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function ShareTab({ recap, game, roomName, code, viewer }: { recap: RecapData; game: PublicGameState; roomName: string; code: string; viewer?: Viewer }) {
  const [url, setUrl] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    let alive = true;
    let u: string | null = null;
    renderShareCard(recap, game, { roomName, code, viewer })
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

  const file = blob ? new File([blob], `caughtya-${code}.png`, { type: 'image/png' }) : null;
  const canShare = !!file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(''), 2200);
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-hidden rounded-xl border border-brass/40 bg-night-2">{url ? <img src={url} alt="Shareable result card" className="w-full" /> : <div className="flex aspect-[4/5] items-center justify-center text-sm text-slate">Drawing the card...</div>}</div>
      <div className="flex flex-wrap gap-2">
        <a className={`btn btn-primary ${blob ? '' : 'pointer-events-none opacity-50'}`} href={url ?? undefined} download={`caughtya-${code}.png`} onClick={(e) => burst(e.clientX, e.clientY, 24)}>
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
  if (!records.length) return <p className="text-sm text-slate">Finished games in this room will be listed here.</p>;
  return (
    <div className="flex flex-col gap-3">
      <SeasonBoard records={records} seasonGames={0} title="Room scoreboard" />
      <div className="eyebrow">Past games</div>
      <ol className="flex flex-col gap-2">
        {[...records].reverse().map((r) => (
          <li key={r.id} className={`panel-dark p-3 ${r.id === currentId ? 'ring-1 ring-brass/60' : ''}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="font-semibold text-ivory">{r.headline}</div>
              <span className="chip shrink-0 text-xs">{r.winner === 'mrx' ? 'Mr. X won' : 'Detectives won'}</span>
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
