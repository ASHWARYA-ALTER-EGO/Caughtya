import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HomeLink } from '../components/ui';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import { board as activeBoard, BOT_LEVELS, MAP_OPTIONS, nextMrx, TWISTS, type MoveOption } from '@sy/shared';
import { Champion, SeasonBoard } from '../components/Season';
import type { ClientView, GameEvent, PlayerPublic, Role, Rules, Ticket, TimerRules, Transport } from '@sy/shared';
import { Board, DEFAULT_DISPLAY, Legend, StationLegend, type BoardHandle, type DisplaySettings, type TokenSpec } from '../components/Board';
import { ClockRing, turnTotal } from '../components/Timer';
import { TicketTrail } from '../components/TicketTrail';
import { StartDraw, type DrawItem } from '../components/StartDraw';
import { fun } from '../lib/fun';
import { Avatar, Icon, type IconName } from '../components/icons';
import { JoinHints, RulesGuide } from '../components/RulesGuide';
import { ConnectionDot, Logo, Section, Spinner, TicketPills } from '../components/ui';
import { Wheel } from '../components/Wheel';
const Recap = lazy(() => import('../components/Recap').then((m) => ({ default: m.Recap })));
import { setSpeakEnabled, speak, speakEnabled, speechSupported } from '../lib/speech';
import { nearMiss, RevealBanner } from '../components/CutScene';
const Finale = lazy(() => import('../components/CutScene').then((m) => ({ default: m.Finale })));
import { ReactionLayer } from '../components/Reactions';
import { HatIcon } from '../components/Hat';
import { ComfortButton, ComfortSettings } from '../components/Comfort';
import { ChaseOverlay, useChaseCamera } from '../components/ChaseCamera';
import { describeEvent, detectiveColor, playerName, publicJoinUrl, TICKET_ICON, TICKET_LABEL, timeAgo, TRANSPORT_COLOR } from '../lib/format';
import { playTransport, setSoundEnabled, sfx, soundEnabled } from '../lib/sound';
import { useGame } from '../socket';
import { useKeepAwake } from '../lib/wake';
import { usePref } from '../lib/prefs';
import london from '../assets/london.jpg';
import wanted from '../assets/wanted.jpg';
import '../styles/lobby.css';
import { NarratorPicker, OneDevicePanel, playChant, SeatBadge, SeatPanel, squadLabel, useNarrator, VarietyPanel } from '../components/TvExtras';
import { TwistFlash } from '../components/Extras';
const Reel = lazy(() => import('../components/Reel').then((m) => ({ default: m.Reel })));

type Act = (a: Parameters<ReturnType<typeof useGame>['hostAction']>[0]) => Promise<boolean>;

export default function TV({ spectator = false }: { spectator?: boolean }) {
  const { code } = useParams();
  const nav = useNavigate();
  const { view, connected, session, setSession, authState, hostAction, toast, fx } = useGame();
  const isHost = !spectator && session?.kind === 'host' && session.code === code;

  useEffect(() => {
    if (spectator && code && (!session || session.code !== code || session.kind !== 'spectator')) {
      if (session?.kind === 'host' && session.code === code) return;
      setSession({ kind: 'spectator', code });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spectator, code]);

  if (!spectator && (!session || session.kind !== 'host' || session.code !== code)) {
    return (
      <Center>
        <p className="text-slate">This screen is not the host of room {code}.</p>
        <div className="mt-4 flex gap-2">
          <Link to="/host" className="btn btn-primary">
            Host a new game
          </Link>
          <Link to={`/watch/${code}`} className="btn btn-outline">
            Watch this room
          </Link>
        </div>
      </Center>
    );
  }
  if (!view || view.room.code !== code) {
    return (
      <Center>
        <Spinner />
        <p className="mt-3 text-sm text-slate">{!connected ? 'Connecting' : authState === 'failed' ? 'The room could not be restored.' : 'Loading room'}</p>
        {authState === 'failed' && (
          <button className="btn btn-outline mt-4" onClick={() => { setSession(null); nav('/'); }}>
            Back to start
          </button>
        )}
      </Center>
    );
  }

  const act: Act = async (a) => {
    const r = await hostAction(a);
    if (!r.ok) toast('error', r.error);
    return r.ok;
  };

  const game = view.room.game;
  if (!game || game.phase === 'finished') {
    return (
      <div className="min-h-full">
        {game?.phase === 'finished' && <GameOver view={view} isHost={isHost} act={act} />}
        <div className="pop comfort-dock fixed right-3 top-3 z-30">
          <ComfortButton />
        </div>
        <Lobby view={view} isHost={isHost} act={act} />
        <ReactionLayer fx={fx} />
      </div>
    );
  }
  return (
    <>
      <LiveBoard view={view} isHost={isHost} act={act} />
      <ReactionLayer fx={fx} />
    </>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-full flex-col items-center justify-center p-6 text-center">{children}</div>;
}

// ----------------------------------------------------------------------------------------------
// LOBBY
// ----------------------------------------------------------------------------------------------
function Lobby({ view, isHost, act }: { view: ClientView; isHost: boolean; act: Act }) {
  const { room } = view;
  const joinUrl = publicJoinUrl(room.joinUrl);
  const mrx = room.players.find((p) => p.role === 'mrx' && p.approved);
  const detectives = room.players.filter((p) => p.role === 'detective' && p.approved);
  const pending = room.players.filter((p) => !p.approved);
  const approved = room.players.filter((p) => p.approved);
  const [showRules, setShowRules] = useState(false);
  const [showWheel, setShowWheel] = useState(false);
  const prevCount = useRef(room.players.length);
  useEffect(() => {
    if (room.players.length > prevCount.current) sfx.join();
    prevCount.current = room.players.length;
  }, [room.players.length]);

  return (
    <div className="lb">
      <header className="lb-top">
        <HomeLink className="lb-brand">
          Scotland <span>Yard</span>
        </HomeLink>
        <div className="lb-status">
          <ConnectionDot on={room.hostConnected} /> {isHost ? 'Hosting' : 'Watching'} {room.name}
        </div>
      </header>
      <div className="lb-grid">
      <div className="lb-col">
        <section className="lb-join">
          <img className="lb-skyline" src={london} alt="" aria-hidden="true" />
          <div className="lb-join-body">
            <div className="lb-qr">
              <QRCodeSVG value={joinUrl} size={210} bgColor="#ffffff" fgColor="#11100f" level="M" />
              <div>Scan to join</div>
            </div>
            <div className="lb-codebox">
              <span className="lb-tag">Room code</span>
              <div className="lb-code" aria-label={`Room code ${room.code}`}>
                {room.code.split('').map((c, i) => (
                  <span key={i}>{c}</span>
                ))}
              </div>
              <div className="lb-open">Scan the code or open</div>
              <div className="lb-url">{joinUrl.replace(/^https?:\/\//, '')}</div>
            </div>
          </div>
          <div className="lb-hints lb-embed">
            <JoinHints dark />
          </div>
        </section>
        <section className="lb-card lb-guide lb-embed">
          <h2>Rule pointers</h2>
          <RulesGuide rules={room.rules} compact />
        </section>
      </div>

      <div className="flex flex-col gap-5">
        <section className="lb-card lb-players">
          <div className="lb-head">
            <h2>{`Players (${room.players.length})`}</h2>
            {isHost && (
              <button className="lb-btn lb-small" onClick={() => setShowRules((s) => !s)}>
                <Icon name="settings" size={16} /> Rules
              </button>
            )}
          </div>
          {room.players.length === 0 && (
            <div className="lb-empty">
              <Icon name="users" size={46} />
              <b>Waiting for phones to join</b>
            </div>
          )}
          <ul className="lb-list">
            {room.players.map((p) => (
              <PlayerRow key={p.id} p={p} isHost={isHost} act={act} order={detectives.map((d) => d.id)} />
            ))}
          </ul>
          {pending.length > 0 && isHost && (
            <button className="lb-btn lb-wide" onClick={async () => { for (const p of pending) await act({ type: 'approve', playerId: p.id }); }}>
              <Icon name="check" /> Approve all waiting ({pending.length})
            </button>
          )}
        </section>

        <motion.div className="lb-embed" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 22, delay: 0.15 }}>
          <VarietyPanel view={view} act={act} isHost={isHost} />
        </motion.div>
        {isHost && (
          <motion.div className="lb-embed" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 22, delay: 0.25 }}>
            <OneDevicePanel view={view} act={act} isHost={isHost} />
          </motion.div>
        )}

        {room.seasonGames > 0 && room.records.length > 0 && (
          <div className="lb-embed">
            <SeasonBoard records={room.records} seasonGames={room.seasonGames} />
          </div>
        )}

        <div className="lb-embed lb-slot">
          <AnimatePresence>{showRules && isHost && <RulesPanel rules={room.rules} act={act} onClose={() => setShowRules(false)} />}</AnimatePresence>
        </div>
        <div className="lb-embed lb-slot">
          <AnimatePresence>
            {showWheel && (
              <Wheel
                players={approved}
                onClose={() => setShowWheel(false)}
                onResult={async (id) => {
                  await act({ type: 'assignRole', playerId: id, role: 'mrx' });
                  for (const p of approved) if (p.id !== id) await act({ type: 'assignRole', playerId: p.id, role: 'detective' });
                }}
              />
            )}
          </AnimatePresence>
        </div>

        {isHost && (
          <div className="lb-card lb-controls">
            <img className="lb-wanted" src={wanted} alt="" aria-hidden="true" />
            <div className="lb-roles">
              <span>
                <Icon name="mrx" size={16} /> {mrx ? <><b>{mrx.name}</b> is Mr. X</> : 'No Mr. X assigned yet'}
              </span>
              <span>
                <Icon name="detective" size={16} /> {detectives.length} detective{detectives.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="lb-go">
              {approved.length > 1 && (
                <button className="lb-btn lb-yellow" onClick={() => setShowWheel(true)}>
                  <Icon name="wheel" /> Spin the wheel for Mr. X
                </button>
              )}
              <button className="lb-start" disabled={!mrx || detectives.length < 1} onClick={() => act({ type: 'start' })}>
                <Icon name="play" size={36} strokeWidth={2.4} /> Start the game
              </button>
            </div>
            <div className="lb-bots">
              <button className="lb-btn lb-yellow lb-span" onClick={() => act({ type: 'fillBots' })}>
                <Icon name="users" /> Fill the table with computer players
              </button>
            </div>
            <details className="lb-more">
              <summary className="lb-btn lb-wide">Change settings (map, game night, computer players)</summary>
              <div className="lb-more-body">
            <div>
              <div className="lb-label">Map</div>
              <div className="lb-maps" role="radiogroup" aria-label="Map">
                {MAP_OPTIONS.map((m) => (
                  <button key={m.id} role="radio" aria-checked={room.mapId === m.id} disabled={!isHost} onClick={() => act({ type: 'setMap', mapId: m.id })} className="lb-map">
                    <img src={m.id === 'illustrated' ? '/pop/prev-illustrated.png' : '/pop/prev-classic.png'} alt="" draggable={false} />
                    {room.mapId === m.id && (
                      <span className="lb-tick">
                        <Icon name="check" size={18} strokeWidth={3} />
                      </span>
                    )}
                    <span className="lb-map-text">
                      <b>{m.label}</b>
                      <small>{m.hint}</small>
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="lb-label">Game night</div>
              <div className="lb-seg lb-four" role="radiogroup" aria-label="Season length">
                {[
                  [0, 'Single'],
                  [3, '3 games'],
                  [5, '5 games'],
                  [8, '8 games'],
                ].map(([n, label]) => (
                  <button key={n} role="radio" aria-checked={room.seasonGames === n} onClick={() => act({ type: 'setSeason', games: n as number })} className="lb-btn">
                    {label}
                  </button>
                ))}
              </div>
              {room.records.length > 0 && (
                <button className="lb-btn lb-wide lb-small" onClick={() => act({ type: 'newSeason' })}>
                  <Icon name="restart" size={14} /> Start a new season (clear the points)
                </button>
              )}
            </div>
            <div>
              <div className="lb-label">Computer players: difficulty</div>
              <div className="lb-seg lb-three" role="radiogroup" aria-label="Computer difficulty">
                {BOT_LEVELS.map((l) => (
                  <button key={l.id} role="radio" aria-checked={room.botLevel === l.id} disabled={!isHost} onClick={() => act({ type: 'setBotLevel', level: l.id })} className="lb-btn" title={l.hint}>
                    {l.label}
                  </button>
                ))}
              </div>
              <p className="lb-note">{BOT_LEVELS.find((l) => l.id === room.botLevel)?.hint}</p>
            </div>
            <div className="lb-bots">
              <button className="lb-btn" onClick={() => act({ type: 'addBot', role: 'detective' })}>
                <Icon name="detective" /> Add detective bot
              </button>
              <button className="lb-btn" disabled={!!mrx} onClick={() => act({ type: 'addBot', role: 'mrx' })}>
                <Icon name="mrx" /> Add Mr. X bot
              </button>
            </div>
              </div>
            </details>
            {detectives.length > 0 && detectives.length < 3 && <p className="lb-note">With fewer than 3 detectives, give them more tickets in the rules so they can keep up.</p>}
          </div>
        )}
      </div>
      </div>
    </div>
  );
}

function PlayerRow({ p, isHost, act, order }: { p: PlayerPublic; isHost: boolean; act: Act; order: string[] }) {
  return (
    <motion.li layout initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} className="lb-player">
      <span className="lb-avatar">
        <Avatar id={p.avatar} photo={p.photo} size={40} tone={p.role === 'mrx' ? 'dark' : 'light'} />
        {p.role === 'detective' && (
          <span className="lb-hat">
            <HatIcon color={detectiveColor(order, p.id)} size={24} />
          </span>
        )}
      </span>
      <div className="lb-who">
        <div className="lb-name">
          <span>{p.name}</span>
          {p.bot && <span className="lb-bot">Bot</span>}
          <SeatBadge p={p} />
          <ConnectionDot on={p.connected} />
        </div>
        <div className="lb-role">{!p.approved ? 'Waiting for approval' : p.role === 'mrx' ? 'Mr. X' : p.role === 'detective' ? 'Detective' : 'No role yet'}</div>
      </div>
      {isHost && (
        <div className="lb-actions">
          {!p.approved && (
            <button className="lb-btn lb-yellow lb-small" onClick={() => act({ type: 'approve', playerId: p.id })}>
              Approve
            </button>
          )}
          {p.approved && (
            <select className="lb-select" value={p.role ?? ''} onChange={(e) => act({ type: 'assignRole', playerId: p.id, role: (e.target.value || null) as Role | null })}>
              <option value="">Role</option>
              <option value="detective">Detective</option>
              <option value="mrx">Mr. X</option>
            </select>
          )}
          <button className="lb-kick" onClick={() => act({ type: 'kick', playerId: p.id })} aria-label="Remove player">
            <Icon name="cancel" size={16} />
          </button>
        </div>
      )}
    </motion.li>
  );
}

function RulesPanel({ rules, act, onClose }: { rules: Rules; act: Act; onClose: () => void }) {
  const [draft, setDraft] = useState<Rules>(rules);
  useEffect(() => setDraft(rules), [rules]);
  const num = (v: string) => Math.max(0, Math.min(99, Number(v) || 0));
  const save = async () => {
    const ok = await act({ type: 'updateRules', rules: draft });
    if (ok) onClose();
  };
  const presets: Array<[string, Partial<Rules>]> = [
    ['Official (24 rounds)', { rounds: 24, revealRounds: [3, 8, 13, 18, 24], detectiveTickets: { taxi: 10, bus: 8, underground: 4, black: 0, double: 0 }, mrxTickets: { taxi: 4, bus: 3, underground: 3, black: 5, double: 2 } }],
    ['Classic (22 rounds)', { rounds: 22, revealRounds: [3, 8, 13, 18] }],
    ['Quick (12 rounds)', { rounds: 12, revealRounds: [2, 5, 8, 12] }],
  ];
  const Check = ({ k, label }: { k: keyof Rules; label: string }) => (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={Boolean(draft[k])} onChange={(e) => setDraft({ ...draft, [k]: e.target.checked })} /> {label}
    </label>
  );
  return (
    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="panel overflow-hidden">
      <div className="p-5">
        <div className="flex flex-wrap gap-2">
          {presets.map(([label, p]) => (
            <button key={label} className="chip hover:bg-night-4" onClick={() => setDraft({ ...draft, ...p })}>
              {label}
            </button>
          ))}
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="text-sm">
            <span className="text-slate">Rounds</span>
            <input className="input mt-1" type="number" min={1} max={60} value={draft.rounds} onChange={(e) => setDraft({ ...draft, rounds: Number(e.target.value) })} />
          </label>
          <label className="text-sm">
            <span className="text-slate">Reveal rounds (comma separated)</span>
            <input className="input mt-1" value={draft.revealRounds.join(', ')} onChange={(e) => setDraft({ ...draft, revealRounds: e.target.value.split(/[,\s]+/).map(Number).filter((n) => Number.isInteger(n) && n > 0) })} />
          </label>
          <div className="text-sm">
            <div className="text-slate">Detective tickets</div>
            <div className="mt-1 grid grid-cols-3 gap-2">
              {(['taxi', 'bus', 'underground'] as Ticket[]).map((t) => (
                <label key={t} className="text-xs">
                  <span className="flex items-center gap-1"><Icon name={TICKET_ICON[t]} size={14} /> {TICKET_LABEL[t]}</span>
                  <input className="input mt-1 !px-2" type="number" value={draft.detectiveTickets[t]} onChange={(e) => setDraft({ ...draft, detectiveTickets: { ...draft.detectiveTickets, [t]: num(e.target.value) } })} />
                </label>
              ))}
            </div>
          </div>
          <div className="text-sm">
            <div className="text-slate">Mr. X tickets</div>
            <div className="mt-1 grid grid-cols-5 gap-1.5">
              {(['taxi', 'bus', 'underground', 'black', 'double'] as Ticket[]).map((t) => (
                <label key={t} className="text-xs">
                  <Icon name={TICKET_ICON[t]} size={14} />
                  <input className="input mt-1 !px-1.5 text-center" type="number" value={draft.mrxTickets[t]} onChange={(e) => setDraft({ ...draft, mrxTickets: { ...draft.mrxTickets, [t]: num(e.target.value) } })} />
                </label>
              ))}
            </div>
          </div>
          <Check k="blackTicketsPerDetective" label="Mr. X gets one black ticket per detective (classic)" />
          <Check k="detectiveTicketsToMrX" label="Used detective tickets go to Mr. X" />
          <Check k="showDetectiveTickets" label="Show detective tickets on the TV" />
          <Check k="mrxCannotEnterDetectiveStation" label="Mr. X may not stop on a detective" />
          <Check k="showMrXTicketType" label="Show which ticket Mr. X used" />
        </div>
        <p className="mt-3 text-xs text-slate">The turn timer lives in the Timer section of the game sidebar and can be changed during play.</p>
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn btn-outline" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={save}>
            <Icon name="confirm" /> Save rules
          </button>
        </div>
      </div>
    </motion.div>
  );
}

// ----------------------------------------------------------------------------------------------
// LIVE BOARD
// ----------------------------------------------------------------------------------------------
type Tab = 'status' | 'players' | 'log' | 'display' | 'timer' | 'host';

const DISPLAY_KEY = 'sy.display.v1';
function loadDisplay(): DisplaySettings {
  try {
    const raw = sessionStorage.getItem(DISPLAY_KEY);
    if (raw) return { ...DEFAULT_DISPLAY, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return DEFAULT_DISPLAY;
}

function LiveBoard({ view, isHost, act }: { view: ClientView; isHost: boolean; act: Act }) {
  const { room } = view;
  const game = room.game!;
  const { toast } = useGame();
  // The laptop/TV must not dim or sleep mid-game.
  useKeepAwake();
  const boardRef = useRef<BoardHandle>(null);
  const routeGlow = usePref('sy.routes')[0] === 'on';
  const [sound, setSound] = useState(soundEnabled());
  const [speaking, setSpeaking] = useState(speakEnabled());
  const [open, setOpen] = useState<Tab | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [cineOn, setCineOn] = useState(() => {
    try {
      return localStorage.getItem('sy.cine') !== '0';
    } catch {
      return true;
    }
  });
  const cineRef = useRef(cineOn);
  cineRef.current = cineOn;
  const [fs, setFs] = useState(!!document.fullscreenElement);
  const [reveal, setReveal] = useState<{ station: number; round: number; since: Ticket[] } | null>(null);
  const [near, setNear] = useState<{ name: string; steps: number } | null>(null);
  const [disp, setDispState] = useState<DisplaySettings>(loadDisplay);
  const [explore, setExplore] = useState(false);
  const [exploreStation, setExploreStation] = useState<number | null>(null);
  const [seatOpts, setSeatOpts] = useState<{ from: number; options: MoveOption[] } | null>(null);
  useNarrator(view);
  const lastEventCount = useRef(game.events.length);
  const drawKey = `sy.draw.${room.code}.${game.startedAt}`;
  const [drawn, setDrawn] = useState(() => {
    try {
      return localStorage.getItem(drawKey) === '1';
    } catch {
      return false;
    }
  });
  const showDraw = !drawn && game.phase === 'playing' && game.round === 1 && game.mrx.log.length === 0 && game.movedThisRound.length === 0;
  const finishDraw = () => {
    setDrawn(true);
    setTimeout(() => boardRef.current?.fit(), 300);
    setTimeout(() => boardRef.current?.fit(), 1500);
    try {
      localStorage.setItem(drawKey, '1');
    } catch {
      /* ignore */
    }
  };
  const setDisp = (patch: Partial<DisplaySettings>) =>
    setDispState((d) => {
      const next = { ...d, ...patch, transports: { ...d.transports, ...(patch.transports ?? {}) } };
      try {
        sessionStorage.setItem(DISPLAY_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });

  useEffect(() => {
    const onFs = () => {
      setFs(!!document.fullscreenElement);
      if (!document.fullscreenElement) setFocusMode(false);
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    if (game.events.length < lastEventCount.current) lastEventCount.current = game.events.length;
    const fresh = game.events.slice(lastEventCount.current);
    lastEventCount.current = game.events.length;
    for (const e of fresh) {
      if (e.type === 'mrx_revealed') {
        // The tickets he used since the previous sighting: the clue detectives reason with (his stations stay secret).
        const prev = [...game.mrx.log].filter((l) => l.revealed && l.round < e.round).pop()?.round ?? 0;
        setReveal({ station: e.station, round: e.round, since: game.mrx.log.filter((l) => l.round > prev && l.round < e.round).map((l) => l.ticket) });
        setNear(nearMiss(game, room.players, e.station));
        sfx.reveal();
        if (!cineRef.current) setTimeout(() => boardRef.current?.focus(e.station, 0.75), 450);
        setTimeout(() => {
          setReveal(null);
          if (!cineRef.current) boardRef.current?.fit();
        }, 7000);
      } else if (e.type === 'mrx_moved' && !e.revealed) (game.revealRounds.includes(e.round + 1) ? sfx.sonar() : sfx.hidden());
      else if (e.type === 'timer_grace') {
        fun.warn();
        toast('info', `Time is up. ${room.players.find((p) => p.id === e.playerId)?.name ?? 'The player'} gets ${e.seconds} more seconds.`);
      }
      else if (e.type === 'paused') fun.bloop();
      else if (e.type === 'resumed') fun.magic();
      else if (e.type === 'detective_moved' || e.type === 'mrx_moved') playTransport(e.ticket);
    }
  }, [game.events]);

  const enterMapFocus = () => {
    setFocusMode(true);
    if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.()?.catch(() => {});
  };
  const exitMapFocus = () => {
    setFocusMode(false);
    if (document.fullscreenElement) void document.exitFullscreen();
  };
  const toggleFullscreen = () => (focusMode || document.fullscreenElement ? exitMapFocus() : enterMapFocus());

  useEffect(() => {
    if (!focusMode) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && exitMapFocus();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusMode]);

  const chase = useChaseCamera({ boardRef, game, players: room.players, enabled: cineOn, blocked: explore || focusMode || showDraw || game.phase !== 'playing' });
  // Press Escape three times quickly to switch the cinematic camera on or off.
  const [cineNote, setCineNote] = useState('');
  const escTimes = useRef<number[]>([]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const now = Date.now();
      escTimes.current = [...escTimes.current.filter((t) => now - t < 1500), now];
      if (escTimes.current.length < 3) return;
      escTimes.current = [];
      const v = !cineRef.current;
      setCineOn(v);
      try {
        localStorage.setItem('sy.cine', v ? '1' : '0');
      } catch {
        /* ignore */
      }
      if (!v) chaseStopRef.current();
      setCineNote(v ? 'Cinematic camera ON' : 'Cinematic camera OFF');
      window.setTimeout(() => setCineNote(''), 2200);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const chaseStopRef = useRef<() => void>(() => {});
  chaseStopRef.current = chase.stop;

  // How close is the nearest detective to where Mr. X was last seen? (walking steps, no ferries)
  const gap = useMemo(() => {
    const last = game.mrx.lastRevealed?.station;
    if (typeof last !== 'number') return null;
    const dist = new Map<number, number>([[last, 0]]);
    const q = [last];
    for (let i = 0; i < q.length; i++) {
      for (const n of activeBoard.neighbours(q[i])) {
        if (n.transport === 'ferry' || dist.has(n.to)) continue;
        dist.set(n.to, dist.get(q[i])! + 1);
        q.push(n.to);
      }
    }
    const ds = game.detectiveOrder.map((id) => dist.get(game.detectives[id].station)).filter((d): d is number => typeof d === 'number');
    return ds.length ? Math.min(...ds) : null;
  }, [game.version]);
  // A gentle glow when a turn is taking long. No hard timer for casual players.
  const [slow, setSlow] = useState(false);
  // The turn box can fold down to one line so it covers less of the map (remembered on this TV).
  const [hudOpen, setHudOpen] = useState(() => {
    try {
      return localStorage.getItem('sy.hud') !== '0';
    } catch {
      return true;
    }
  });
  const toggleHud = () =>
    setHudOpen((v) => {
      try {
        localStorage.setItem('sy.hud', v ? '0' : '1');
      } catch {
        /* ignore */
      }
      return !v;
    });
  useEffect(() => {
    setSlow(false);
    if (game.phase !== 'playing') return;
    const t = setTimeout(() => setSlow(true), 30000);
    return () => clearTimeout(t);
  }, [game.version, game.phase]);

  // Frame the whole map once the screen has settled, so the TV never opens on an empty patch.
  useEffect(() => {
    const t1 = setTimeout(() => boardRef.current?.fit(), 700);
    const t2 = setTimeout(() => boardRef.current?.fit(), 2500);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tokens: TokenSpec[] = game.detectiveOrder.map((id, i) => ({
    id,
    station: game.detectives[id].station,
    color: detectiveColor(game.detectiveOrder, id),
    label: String(i + 1),
    kind: 'detective',
    active: game.activePlayerId === id,
    name: playerName(room.players, id),
    role: `Detective ${i + 1}`,
    status: game.activePlayerId === id ? 'to move' : game.movedThisRound.includes(id) ? 'moved this round' : 'waiting',
    photo: room.players.find((p) => p.id === id)?.photo,
  }));
  if (game.mrx.sighting) tokens.push({ id: 'sighting', station: game.mrx.sighting.station, color: '#1b1b1b', label: '?', kind: 'ghost', callout: 'WITNESS?', name: 'Witness report', role: `Round ${game.mrx.sighting.round}: true, or a trick?` });
  if (game.mrx.lastRevealed) tokens.push({ id: 'mrx', station: game.mrx.lastRevealed.station, color: '#1b1b1b', label: 'X', kind: 'ghost', name: playerName(room.players, game.mrxPlayerId), role: `Mr. X, last revealed round ${game.mrx.lastRevealed.round}` });
  const trail = game.mrx.log.filter((e) => e.revealed && typeof e.from === 'number').map((e) => e.from!);
  const active = game.activePlayerId ? room.players.find((p) => p.id === game.activePlayerId) : null;
  const nextReveal = game.revealRounds.filter((r) => r >= game.round)[0];
  const railItems: Array<[Tab, IconName, string]> = [
    ['status', 'eye', 'Info'],
    ['players', 'users', 'Players'],
    ['log', 'history', 'Moves'],
    ['display', 'map', 'Display'],
  ];
  if (isHost) railItems.push(['timer', 'history', 'Timer'], ['host', 'settings', 'Host']);

  return (
    <div className="tv-calm flex h-dvh flex-col bg-forest-2 text-ivory">
      <RevealBanner reveal={reveal} near={near} />
      <TwistFlash twist={game.twist} />
      {view.seat && game.phase === 'playing' && !showDraw && <SeatPanel key={`${view.seat.playerId}:${game.turn}`} view={view} act={act} onOptions={setSeatOpts} />}
      {game.phase === 'paused' && (
        <div className="pointer-events-none fixed inset-x-0 top-24 z-40 flex justify-center px-4">
          <div className="panel-dark pointer-events-auto border-2 !border-brass px-6 py-4 text-center">
            <div className="display text-2xl">Game paused</div>
            <p className="mt-1 max-w-sm text-sm text-slate">{isHost ? 'Everyone is back? Press resume and the turn clock starts fresh.' : 'Waiting for the host to resume.'}</p>
            {isHost && (
              <button className="btn btn-primary mt-3" onClick={() => act({ type: 'resume' })}>
                <Icon name="play" /> Resume the game
              </button>
            )}
          </div>
        </div>
      )}
      <AnimatePresence>
        {showDraw && (
          <StartDraw
            title="Drawing starting positions"
            subtitle="Picked at random"
            privateNote="Mr. X's station is drawn privately on his own phone."
            items={[
              ...game.detectiveOrder.map<DrawItem>((id) => ({ id, label: playerName(room.players, id), avatar: room.players.find((p) => p.id === id)?.avatar, color: detectiveColor(game.detectiveOrder, id), station: game.detectives[id].station })),
              { id: 'mrx', label: `${playerName(room.players, game.mrxPlayerId)} (Mr. X)`, avatar: 'mask', color: '#1b1b1b', station: 0, secret: true },
            ]}
            onDone={finishDraw}
          />
        )}
      </AnimatePresence>
      {!focusMode && (
        <header className="tv-head relative z-20 flex h-[64px] items-center gap-4 px-5">
          <Logo size="sm" tone="dark" />
          <div className="hidden whitespace-nowrap rounded-full border-2 border-ivory/40 px-3 py-1 text-xs font-bold uppercase tracking-widest md:block">{room.name}</div>
          <RoundStrip game={game} />
          <QuickSettings>
            <TbToggle on={sound} icon="sound" label="Sound" hint="Game sounds" onClick={() => { setSound((s) => { setSoundEnabled(!s); return !s; }); }} />
            <TbToggle on={cineOn} icon="camera" label="Camera" hint="Cinematic camera follows the moves" onClick={() => { const v = !cineOn; setCineOn(v); try { localStorage.setItem('sy.cine', v ? '1' : '0'); } catch { /* ignore */ } if (!v) chase.stop(); }} />
            {isHost && <TbToggle on={room.oneDevice} icon="tv" label="1 device" hint="One device only: every turn on one screen, phones rest" onClick={() => void act({ type: 'setOneDevice', on: !room.oneDevice })} />}
            {speechSupported() && <TbToggle on={speaking} icon="speak" label="Voice" hint="Spoken announcements" onClick={() => { setSpeakEnabled(!speaking); setSpeaking(!speaking); if (!speaking) speak('Announcements on'); }} />}
            <button type="button" className="tb-pill" onClick={enterMapFocus} aria-label="Full-screen map" title="Show only the map">
              <Icon name="fullscreen" size={18} /><span className="tb-label">Map only</span>
            </button>
          </QuickSettings>
        </header>
      )}

      <div className="flex min-h-0 flex-1">
        <div className={`min-w-0 flex-1 ${chase.cine ? 'fixed inset-0 z-30 bg-black' : 'relative'}`}>
          <Board
            ref={boardRef}
            tokens={tokens}
            trail={trail}
            zone={game.zone}
            options={seatOpts?.options}
            from={seatOpts?.from ?? null}
            highlight={chase.shot?.station ?? reveal?.station ?? null}
            moveDuration={cineOn ? 1 : 0.6}
            display={{ ...disp, names: true }}
            explore={explore}
            selected={explore ? exploreStation : null}
            onSelect={explore ? (s) => setExploreStation((cur) => (cur === s ? null : s)) : undefined}
            cover
            className="h-full w-full"
            extraControls={
              <button className="btn-icon" onClick={toggleFullscreen} aria-label={fs ? 'Exit full screen' : 'Full screen'} title="Full screen">
                <Icon name={fs ? 'exitFullscreen' : 'fullscreen'} />
              </button>
            }
          />
          {cineNote && (
            <div className="pointer-events-none absolute left-1/2 top-4 z-[60] -translate-x-1/2 border-[3px] border-[#11100f] bg-[#ffd600] px-5 py-2 text-lg font-black uppercase text-[#11100f] shadow-[5px_5px_0_#11100f]">{cineNote}</div>
          )}
          <ChaseOverlay shot={chase.shot} cine={chase.cine} wipe={chase.wipe} onSkip={chase.stop} />
          {!chase.cine && routeGlow && (
            <div className="tv-key" aria-label="Route colours">
              {([['taxi', 'Taxi'], ['bus', 'Bus'], ['underground', 'Underground'], ['ferry', 'Ferry']] as Array<[Transport, string]>).map(([t, l]) => (
                <span key={t} className={`tv-key-item is-${t}`}>
                  <i style={{ ['--c' as string]: TRANSPORT_COLOR[t] }} />
                  {l}
                </span>
              ))}
            </div>
          )}
          <div className={`pointer-events-none absolute left-16 top-3 flex max-w-[62%] flex-col items-start gap-2.5 ${chase.cine ? 'opacity-0' : ''}`}>
            {!hudOpen ? (
              <button type="button" onClick={toggleHud} aria-expanded={false} aria-label="Show turn details" className={`panel-dark pointer-events-auto flex items-center gap-3 px-4 py-2 text-left ${slow ? 'turn-pulse !border-brass' : ''}`}>
                {game.phase === 'paused' ? (
                  <span className="display flex items-center gap-2 text-2xl text-brass-2"><Icon name="pause" /> Paused</span>
                ) : game.turn === 'mrx' ? (
                  <span className="display flex items-center gap-2 text-2xl leading-none"><Icon name="mrx" size={24} className="text-brass" /> Mr. X moves</span>
                ) : (
                  <span className="display flex items-center gap-2 text-2xl leading-none">
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-ivory text-sm font-black text-white" style={{ background: active ? detectiveColor(game.detectiveOrder, active.id) : '#888', textShadow: '0 0 3px #000' }}>{active ? game.detectiveOrder.indexOf(active.id) + 1 : ''}</span>
                    <span className="max-w-[12rem] truncate">{active?.name ?? ''}</span>
                  </span>
                )}
                <span className="text-sm font-bold text-ivory/70">Round {game.round}/{game.rounds}</span>
                {game.turnDeadline !== null && <ClockRing deadline={game.turnDeadline} serverTime={view.serverTime} pausedAt={game.pausedAt} warning={room.rules.timer.warningSeconds} total={turnTotal(room.rules.timer, game.turn, game.mrx.doubleMoveInProgress, false)} label="turn clock" size={56} sound />}
                <Icon name="expand" size={18} className="text-ivory/80" />
              </button>
            ) : (
            <div className={`panel-dark relative flex items-center gap-5 py-3 pl-5 pr-12 ${slow ? 'turn-pulse !border-brass' : ''}`}>
              <button type="button" onClick={toggleHud} aria-expanded={true} aria-label="Hide turn details" title="Fold away" className="pointer-events-auto absolute right-2 top-2 flex h-9 w-9 items-center justify-center border border-ivory/30 text-ivory/80 hover:text-ivory">
                <Icon name="collapse" size={18} />
              </button>
              <div className="min-w-0">
                {game.phase === 'paused' ? (
                  <div className="display flex items-center gap-2 text-3xl text-brass-2"><Icon name="pause" /> Paused</div>
                ) : game.turn === 'mrx' ? (
                  <>
                    <div className="eyebrow !text-sm">Round {game.round} of {game.rounds}</div>
                    <div className="display flex items-center gap-3 text-4xl leading-none">
                      <Icon name="mrx" size={34} className="text-brass" /> Mr. X moves{game.mrx.doubleMoveInProgress ? ', twice' : ''}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="eyebrow !text-sm">Round {game.round} of {game.rounds} · detectives</div>
                    <div className="display flex items-center gap-3 text-4xl leading-none">
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-ivory text-lg font-black text-white" style={{ background: active ? detectiveColor(game.detectiveOrder, active.id) : '#888', textShadow: '0 0 3px #000' }}>{active ? game.detectiveOrder.indexOf(active.id) + 1 : ''}</span>
                      <span className="truncate">{active?.name ?? ''}</span>
                    </div>
                  </>
                )}
                {nextReveal && game.phase !== 'paused' && <div className="mt-1.5 text-sm font-semibold text-ivory/70 lg:hidden">Mr. X shows himself on round {nextReveal}</div>}
                {game.twist && <div className="tv-twist mt-2"><b>Twist:</b> {TWISTS[game.twist.kind].title}. {TWISTS[game.twist.kind].text}</div>}
                {game.mrx.sighting && <div className="mt-1.5 text-sm font-bold text-brass-2">Witness: Mr. X seen at {game.mrx.sighting.station}? True, or a trick?</div>}
                {game.mrx.log.length > 0 && (
                  <div className="mt-2 flex items-center gap-2 border-t border-ivory/15 pt-2">
                    <span className="text-xs font-bold uppercase tracking-widest text-ivory/70">Mr. X used</span>
                    <TicketTrail log={game.mrx.log} max={8} className="max-w-[16rem] flex-wrap" />
                  </div>
                )}
                {gap !== null && game.phase === 'playing' && (
                  <div className="mt-1.5 flex items-center gap-2">
                    <span className="display text-3xl leading-none text-brass-2">{gap}</span>
                    <span className="text-sm font-bold leading-tight">{gap === 0 ? 'A detective is where Mr. X was last seen' : `step${gap === 1 ? '' : 's'} between the nearest detective and where Mr. X was last seen`}</span>
                  </div>
                )}
              </div>
              {game.turnDeadline !== null && <ClockRing deadline={game.turnDeadline} serverTime={view.serverTime} pausedAt={game.pausedAt} warning={room.rules.timer.warningSeconds} total={turnTotal(room.rules.timer, game.turn, game.mrx.doubleMoveInProgress, false)} label="turn clock" size={76} sound />}
            </div>
            )}
            {explore && (
              <div className="panel border-2 !border-brass px-4 py-2 text-sm text-charcoal">
                <b>Station explorer.</b> {exploreStation ? `Showing every connection from station ${exploreStation}.` : 'Tap any station to show its taxi, bus, underground and ferry links.'}
              </div>
            )}
          </div>
          {!chase.cine && !focusMode && <PlayerStrip game={game} room={room} />}
          {isHost && game.phase === 'playing' && !chase.cine && !focusMode && (
            <div className="tv-hostbar absolute bottom-3 right-3 z-20 flex">
              <button className="tv-hostbtn" onClick={() => act({ type: 'skipTurn' })} title="Skip this turn">
                <Icon name="skip" size={18} /> {game.turn === 'mrx' ? "Play Mr. X's move" : `Skip ${active?.name ?? 'turn'}`}
              </button>
              <button className="tv-hostbtn" onClick={() => act({ type: 'pause' })} title="Pause the game">
                <Icon name="pause" size={18} /> Pause
              </button>
            </div>
          )}
          {focusMode && (
            <button className="btn btn-outline absolute bottom-3 left-3 !bg-forest/90 !text-ivory" onClick={exitMapFocus}>
              <Icon name="exitFullscreen" /> Exit full-screen map
            </button>
          )}
        </div>

        {!focusMode && <aside className={`sidebar flex shrink-0 overflow-hidden border-l border-forest-3 bg-forest ${open ? 'w-[420px]' : 'w-[4.2rem]'}`}>
          <nav className="flex w-[4.2rem] shrink-0 flex-col items-center gap-1 border-r border-forest-3 py-2">
            <button className="btn-icon !h-10 !w-10 !border-forest-3 !bg-forest-3 !text-ivory" onClick={() => setOpen(open ? null : 'status')} aria-label={open ? 'Collapse sidebar' : 'Expand sidebar'} title={open ? 'Collapse' : 'Expand'}>
              <Icon name={open ? 'expand' : 'collapse'} size={18} />
            </button>
            <div className="my-1 h-px w-8 bg-forest-3" />
            {railItems.map(([tab, icon, label]) => (
              <button key={tab} className="flex h-[3.4rem] w-[3.1rem] flex-col items-center justify-center gap-0.5 rounded-md border-2 border-transparent text-ivory/80 hover:bg-forest-3 aria-pressed:border-brass aria-pressed:bg-forest-3 aria-pressed:text-ivory" aria-pressed={open === tab} onClick={() => setOpen(open === tab ? null : tab)} aria-label={label} title={label}>
                <Icon name={icon} size={20} />
                <span className="text-[12px] font-extrabold uppercase leading-none">{label}</span>
              </button>
            ))}
          </nav>
          {open && (
            <div className="flex min-h-0 w-[348px] flex-col gap-3 overflow-y-auto p-3 scrollbar-thin">
              {open === 'status' && (
                <>
                  <Section dark title="Mr. X travel log">
                    <TravelLog game={game} />
                    <div className="mt-2 flex items-center justify-between text-xs text-ivory/70">
                      <span>Next reveal: {nextReveal ? `round ${nextReveal}` : 'none'}</span>
                      {game.mrx.lastRevealed && <span>Last seen: station {game.mrx.lastRevealed.station}</span>}
                    </div>
                  </Section>
                  <Section dark title="Reveal history">
                    {trail.length === 0 ? (
                      <div className="text-sm text-ivory/60">No reveals yet.</div>
                    ) : (
                      <ol className="grid gap-1 text-sm">
                        {game.mrx.log.filter((e) => e.revealed).map((e) => (
                          <li key={e.round} className="flex justify-between border-b border-forest-3 py-1">
                            <span>Round {e.round}</span>
                            <span className="font-semibold">left station {e.from}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </Section>
                  <Section dark title="Transport">
                    <Legend dark />
                  </Section>
                </>
              )}
              {open === 'players' && (
                <Section dark title="Detectives">
                  <ul className="grid gap-2">
                    {game.detectiveOrder.map((id, i) => {
                      const d = game.detectives[id];
                      const p = room.players.find((x) => x.id === id);
                      const isActive = game.activePlayerId === id;
                      return (
                        <li key={id} className={`flex items-center gap-3 rounded border px-3 py-2 ${isActive ? 'border-brass bg-brass/10' : 'border-forest-3'}`}>
                          <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-ivory font-bold text-ivory" style={{ background: detectiveColor(game.detectiveOrder, id) }}>
                            {i + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 text-sm font-semibold">
                              <span className="truncate">{p?.name ?? '?'}</span>
                              <ConnectionDot on={!!p?.connected} />
                              {d.stuck && <span className="chip !bg-bus/30 !text-ivory text-xs">stuck</span>}
                            </div>
                            <div className="text-xs text-ivory/60">Station {d.station}</div>
                            {d.tickets && (
                              <div className="mt-1">
                                <TicketPills tickets={d.tickets} dark />
                              </div>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="mt-3 flex items-center gap-2 text-xs text-ivory/70">
                    <Icon name="mrx" size={14} className="text-brass" /> {playerName(room.players, game.mrxPlayerId)} <ConnectionDot on={!!room.players.find((p) => p.id === game.mrxPlayerId)?.connected} />
                  </div>
                </Section>
              )}
              {open === 'log' && (
                <Section dark title="Movement log" className="min-h-0 flex-1">
                  <EventLog events={game.events} players={room.players} dark />
                </Section>
              )}
              {open === 'display' && (
                <DisplayPanel disp={disp} setDisp={setDisp} explore={explore} setExplore={(v) => { setExplore(v); setExploreStation(null); }} />
              )}
              {open === 'timer' && isHost && room.rules.timer && <TimerPanel timer={room.rules.timer} act={act} />}
              {open === 'host' && isHost && <HostControls view={view} act={act} onFit={() => boardRef.current?.fit()} />}
            </div>
          )}
        </aside>}
      </div>
    </div>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center justify-between rounded border border-forest-3 px-3 py-2 text-sm hover:bg-forest-3">
      <span>{label}</span>
      <span className={`relative inline-block h-5 w-9 rounded-full transition ${on ? 'bg-brass' : 'bg-ivory/20'}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-ivory transition ${on ? 'left-[18px]' : 'left-0.5'}`} />
      </span>
    </button>
  );
}

function RouteGlowToggle() {
  const [v, set] = usePref('sy.routes');
  return <Toggle label="Glowing route lines (bus, taxi, underground)" on={v === 'on'} onChange={(on) => set(on ? 'on' : 'off')} />;
}

function DisplayPanel({ disp, setDisp, explore, setExplore }: { disp: DisplaySettings; setDisp: (p: Partial<DisplaySettings>) => void; explore: boolean; setExplore: (v: boolean) => void }) {
  const transports: Array<[Transport, string]> = [
    ['taxi', 'Taxi routes'],
    ['bus', 'Bus routes'],
    ['underground', 'Underground routes'],
    ['ferry', 'Ferry route'],
  ];
  return (
    <>
      <Section dark title="Narrator">
        <NarratorPicker dark />
      </Section>
      <Section dark title="Demonstrate for the table">
        <Toggle label="Station explorer (tap any station)" on={explore} onChange={setExplore} />
        <p className="mt-2 text-xs text-ivory/60">Tap any station to show everyone the taxi, bus, underground and ferry links from it. Players can do the same on their own phones with Plan ahead, so everyone can plan their own routes.</p>
      </Section>
      <Section dark title="Transport visibility">
        <div className="grid gap-1.5">
          {transports.map(([t, l]) => (
            <Toggle key={t} label={l} on={disp.transports[t]} onChange={(v) => setDisp({ transports: { ...disp.transports, [t]: v } })} />
          ))}
        </div>
      </Section>
      <Section dark title="Map display">
        <div className="grid gap-1.5">
          <RouteGlowToggle />
          <Toggle label="Night map (dims the board so routes glow)" on={disp.nightMap} onChange={(v) => setDisp({ nightMap: v })} />
                    <Toggle label="Major station markers" on={disp.hubs} onChange={(v) => setDisp({ hubs: v })} />
          <Toggle label="Player names on map" on={disp.names} onChange={(v) => setDisp({ names: v })} />
        </div>
      </Section>
      <Section dark title="Station categories">
        <StationLegend dark />
      </Section>
    </>
  );
}

function TimerPanel({ timer, act }: { timer: TimerRules; act: Act }) {
  const [draft, setDraft] = useState<TimerRules>(timer);
  useEffect(() => setDraft(timer), [timer]);
  const presets = [30, 45, 60, 90, 120];
  const Num = ({ k, label }: { k: keyof TimerRules; label: string }) => (
    <label className="text-sm">
      <span className="text-ivory/70">{label}</span>
      <input className="input mt-1 !bg-forest-2 !text-ivory" type="number" min={0} max={3600} value={Number(draft[k])} onChange={(e) => setDraft({ ...draft, [k]: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} />
    </label>
  );
  return (
    <Section dark title="Turn timer settings">
      <div className="grid gap-3">
        <Toggle label="Timer enabled" on={draft.enabled} onChange={(v) => setDraft({ ...draft, enabled: v })} />
        <div>
          <div className="text-xs text-ivory/60">Presets (seconds per detective turn)</div>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {presets.map((p) => (
              <button key={p} className={`chip ${draft.detectiveSeconds === p ? '!bg-brass !text-forest-2' : '!bg-forest-3 !text-ivory'}`} onClick={() => setDraft({ ...draft, detectiveSeconds: p, mrxSeconds: p, doubleMoveSeconds: p })}>
                {p}s
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Num k="detectiveSeconds" label="Detective turn (s)" />
          <Num k="mrxSeconds" label="Mr. X turn (s)" />
          <Num k="doubleMoveSeconds" label="Double move (s)" />
          <Num k="warningSeconds" label="Warning at (s)" />
        </div>
        <label className="text-sm">
          <span className="text-ivory/70">When time runs out</span>
          <select className="input mt-1 !bg-forest-2 !text-ivory" value={draft.onExpire} onChange={(e) => setDraft({ ...draft, onExpire: e.target.value as TimerRules['onExpire'] })}>
            <option value="pause">Pause and let the host decide</option>
            <option value="grace">Grant one grace period, then pause</option>
            <option value="end_turn">End the detective's turn (Mr. X is never skipped)</option>
          </select>
        </label>
        {draft.onExpire === 'grace' && <Num k="graceSeconds" label="Grace period (s)" />}
        <button className="btn btn-brass" onClick={() => act({ type: 'updateTimer', timer: draft })}>
          <Icon name="confirm" /> Apply timer
        </button>
        <p className="text-xs text-ivory/60">The server keeps the clock: it pauses with the game, resets on each turn and survives reconnects. Applying restarts the current turn's clock.</p>
      </div>
    </Section>
  );
}

function RoundStrip({ game }: { game: NonNullable<ClientView['room']['game']> }) {
  const total = game.rounds;
  const pct = Math.min(100, Math.max(0, ((game.round - 1 + (game.turn === 'mrx' ? 0 : 0.5)) / total) * 100));
  const next = game.revealRounds.find((r) => r >= game.round);
  return (
    <div className="mx-4 hidden min-w-0 flex-1 items-center gap-5 lg:flex" aria-label="Round progress">
      <div className="display flex items-baseline gap-1 whitespace-nowrap leading-none">
        <span className="text-sm font-bold uppercase tracking-widest opacity-70">Round</span>
        <span className="text-4xl text-brass">{game.round}</span>
        <span className="text-lg opacity-60">/ {total}</span>
      </div>
      <div className="relative h-4 min-w-0 flex-1 rounded-full border-2 border-ivory/40 bg-black/35 shadow-[inset_0_2px_4px_rgba(0,0,0,0.5)]">
        <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-brass to-brass-2 shadow-[0_0_14px_var(--color-brass)] transition-[width] duration-700" style={{ width: `${pct}%` }} />
        {game.revealRounds.map((r) => (
          <span key={r} title={`Mr. X is shown on round ${r}`} className={`absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rotate-45 border-2 ${r < game.round ? 'border-ivory bg-ivory' : 'border-ivory bg-night'}`} style={{ left: `${((r - 0.5) / total) * 100}%` }} />
        ))}
      </div>
      <div className="whitespace-nowrap text-xs font-bold uppercase tracking-widest opacity-80">{next ? `Mr. X shown on round ${next}` : 'No more reveals'}</div>
    </div>
  );
}

function TravelLog({ game }: { game: NonNullable<ClientView['room']['game']> }) {
  const slots = Array.from({ length: game.rounds }, (_, i) => i + 1);
  return (
    <div className="grid grid-cols-6 gap-1.5">
      {slots.map((r) => {
        const e = game.mrx.log.find((x) => x.round === r);
        const isReveal = game.revealRounds.includes(r);
        const shown = e ? (typeof e.station === 'number' ? e.station : typeof e.from === 'number' ? e.from : null) : null;
        return (
          <div key={r} className={`flex aspect-square flex-col items-center justify-center rounded-sm border text-xs ${e ? 'border-transparent bg-night-4 text-ivory' : isReveal ? 'border-dashed border-bus text-bus' : 'border-forest-3 text-ivory/50'} ${r === game.round && game.phase !== 'finished' ? 'outline outline-2 outline-brass' : ''}`} title={e ? `Round ${r}: ${TICKET_LABEL[e.ticket]}${shown ? ` (was at ${shown})` : ''}` : `Round ${r}`}>
            {e ? (
              <>
                <Icon name={TICKET_ICON[e.ticket]} size={16} />
                <span className="font-semibold leading-tight">{shown ?? '?'}</span>
              </>
            ) : (
              <span className="font-semibold">{r}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function EventLog({ events, players, limit = 40, dark }: { events: GameEvent[]; players: PlayerPublic[]; limit?: number; dark?: boolean }) {
  const list = useMemo(() => [...events].reverse().slice(0, limit), [events, limit]);
  return (
    <ul className="grid gap-1 text-sm">
      {list.map((e, i) => (
        <li key={`${e.at}-${e.type}-${events.length - i}`} className={`flex gap-2 rounded-sm px-2 py-1.5 ${e.type === 'mrx_revealed' || e.type === 'game_over' ? (dark ? 'bg-brass/20' : 'bg-brass/15') : e.type.startsWith('mrx') ? (dark ? 'bg-black/25' : 'bg-ivory-2') : dark ? 'bg-ivory/5' : 'bg-night-3/70'}`}>
          <span className={`shrink-0 ${dark ? 'text-ivory/40' : 'text-slate'}`}>{timeAgo(e.at)}</span>
          <span>{describeEvent(e, players)}</span>
        </li>
      ))}
    </ul>
  );
}

function HostControls({ view, act, onFit }: { view: ClientView; act: Act; onFit: () => void }) {
  const game = view.room.game!;
  const [confirm, setConfirm] = useState(false);
  const active = game.activePlayerId ? view.room.players.find((p) => p.id === game.activePlayerId) : null;
  return (
    <Section dark title="Host controls">
      <div className="grid gap-2">
        {game.phase === 'playing' ? (
          <button className="btn btn-outline justify-start" onClick={() => act({ type: 'pause' })}>
            <Icon name="pause" /> Pause
          </button>
        ) : (
          <button className="btn btn-brass justify-start" onClick={() => act({ type: 'resume' })}>
            <Icon name="play" /> Resume
          </button>
        )}
        <button className="btn btn-outline justify-start" disabled={!view.room.canUndo} onClick={() => act({ type: 'undo' })}>
          <Icon name="undo" /> Undo last move
        </button>
        <button className="btn btn-outline justify-start" onClick={() => act({ type: 'skipTurn' })} title="Skip the active player (e.g. disconnected). Mr. X gets an automatic move.">
          <Icon name="skip" /> {game.turn === 'mrx' ? 'Auto-play Mr. X' : `Skip ${active ? active.name : 'turn'}`}
        </button>
        <button className="btn btn-outline justify-start" onClick={() => act({ type: 'resetTickets' })}>
          <Icon name="ticket" /> Reset tickets
        </button>
        <button className="btn btn-outline justify-start" onClick={onFit}>
          <Icon name="fit" /> Reset map view
        </button>
        <div className="my-1 h-px bg-forest-3" />
        {confirm ? (
          <div className="grid gap-2">
            <div className="text-sm text-ivory/70">End the game. Who wins?</div>
            <div className="flex gap-2">
              <button className="btn btn-danger flex-1" onClick={() => act({ type: 'end', winner: 'detectives' })}>
                Detectives
              </button>
              <button className="btn btn-danger flex-1" onClick={() => act({ type: 'end', winner: 'mrx' })}>
                Mr. X
              </button>
            </div>
            <button className="btn btn-outline" onClick={() => setConfirm(false)}>
              Cancel
            </button>
          </div>
        ) : (
          <button className="btn btn-danger justify-start" onClick={() => setConfirm(true)}>
            <Icon name="stop" /> End game
          </button>
        )}
        <div className="my-1 h-px bg-forest-3" />
        <OneDevicePanel view={view} act={act} isHost inGame />
        <div className="mt-2 text-xs text-ivory/60">Disconnected players keep their seat; their phone rejoins automatically. Skip a detective if they cannot return.</div>
      </div>
    </Section>
  );
}

// ----------------------------------------------------------------------------------------------
// GAME OVER
// ----------------------------------------------------------------------------------------------
function GameOver({ view, isHost, act }: { view: ClientView; isHost: boolean; act: Act }) {
  const game = view.room.game!;
  const played = useRef(false);
  useEffect(() => {
    if (played.current) return;
    played.current = true;
    if (game.winner === 'mrx') sfx.lose();
    else {
      sfx.win();
      setTimeout(playChant, 900);
    }
  }, [game.winner]);
  const [reel, setReel] = useState(false);
  const mrxName = playerName(view.room.players, game.mrxPlayerId);
  const [show, setShow] = useState(true);
  const [champ, setChamp] = useState(false);
  const [cinema, setCinema] = useState(!!game.mrx.finalStation && game.events.some((e) => e.type === 'detective_moved' || e.type === 'mrx_moved'));
  const endCinema = useCallback(() => setCinema(false), []);
  const seasonOn = view.room.seasonGames > 0;
  const seasonDone = seasonOn && view.room.records.length >= view.room.seasonGames;
  const next = nextMrx(view.room.players, view.room.records);
  if (!show) return null;
  if (cinema) return <Suspense fallback={null}><Finale game={game} players={view.room.players} onDone={endCinema} /></Suspense>;
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-30 flex flex-col overflow-y-auto bg-night p-5 scrollbar-thin lg:overflow-hidden">
      <div className="mx-auto mb-4 w-full max-w-7xl">
        <div className="eyebrow">Case closed</div>
        <h1 className="display magic-text mt-1 text-4xl md:text-5xl">{game.winner === 'mrx' ? `${mrxName} escapes` : `${squadLabel(view.room.squadName)} win!`}</h1>
        <p className="mt-1 text-slate">{game.winReason}{game.mrx.decoyUsed ? ` The round ${game.mrx.decoyUsed.round} sighting at ${game.mrx.decoyUsed.station} was Mr. X's decoy!` : ''}</p>
        <button className="btn btn-primary mt-3 text-base reel-cta" onClick={() => setReel(true)}>
          <Icon name="play" /> Watch the highlight reel
        </button>
      </div>
      <AnimatePresence>{reel && <Suspense fallback={null}><Reel game={game} players={view.room.players} squad={squadLabel(view.room.squadName)} onClose={() => setReel(false)} /></Suspense>}</AnimatePresence>
      <AnimatePresence>{champ && <Champion records={view.room.records} onNewSeason={isHost ? () => { setChamp(false); void act({ type: 'newSeason' }); } : undefined} onClose={() => setChamp(false)} />}</AnimatePresence>
      <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col">
        <Suspense fallback={<div className="p-8 text-center font-black uppercase">Loading recap…</div>}>
        <Recap
          game={game}
          players={view.room.players}
          records={view.room.records}
          roomName={view.room.name}
          code={view.room.code}
          actions={
            <>
              {isHost && seasonOn && !seasonDone && next && (
                <button className="btn btn-primary text-base" onClick={() => act({ type: 'nextGame' })}>
                  <Icon name="play" /> Next game: {next.name} is Mr. X
                </button>
              )}
              {isHost && seasonOn && seasonDone && (
                <button className="btn btn-primary text-base" onClick={() => setChamp(true)}>
                  <Icon name="badge" /> Crown the champion
                </button>
              )}
              {isHost && !seasonOn && (
                <button className="btn btn-primary text-base" onClick={() => act({ type: 'restart' })}>
                  <Icon name="restart" /> Play again with these players
                </button>
              )}
              <button className="btn btn-outline" onClick={() => (isHost ? void act({ type: 'restart' }) : setShow(false))}>
                Back to lobby
              </button>
            </>
          }
        />
        </Suspense>
      </div>
    </motion.div>
  );
}

/** Everyone's position at a glance along the bottom of the map, so nobody has to open a side panel to see whose turn it is. */
function PlayerStrip({ game, room }: { game: NonNullable<ClientView['room']['game']>; room: ClientView['room'] }) {
  const mrx = room.players.find((p) => p.id === game.mrxPlayerId);
  return (
    <div className="pointer-events-none absolute bottom-3 left-16 z-20 flex max-w-[calc(100%-24rem)] flex-nowrap items-end gap-2 overflow-hidden">
      {room.squadName && <div className="squad-tag">{squadLabel(room.squadName)}</div>}
      {game.detectiveOrder.map((id, i) => {
        const d = game.detectives[id];
        const p = room.players.find((x) => x.id === id);
        const on = game.activePlayerId === id;
        return (
          <div key={id} className={`panel-dark flex items-center gap-2.5 px-3 py-2 ${on ? '!border-brass shadow-[0_0_0_2px_var(--color-brass)]' : 'opacity-90'}`}>
            {p?.photo ? (
              <span className="relative shrink-0">
                <img src={p.photo} alt="" className="h-9 w-9 rounded-full border-[3px] object-cover" style={{ borderColor: detectiveColor(game.detectiveOrder, id) }} />
                <b className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full text-[10px] text-white" style={{ background: detectiveColor(game.detectiveOrder, id) }}>{i + 1}</b>
              </span>
            ) : (
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-ivory text-base font-black text-white" style={{ background: detectiveColor(game.detectiveOrder, id), textShadow: '0 0 3px #000' }}>
                {i + 1}
              </span>
            )}
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5 text-sm font-extrabold">
                <span className="max-w-[8rem] truncate">{p?.name ?? '?'}</span>
                <ConnectionDot on={!!p?.connected} />
              </div>
              <div className="text-xs font-semibold text-ivory/70">
                {d.stuck ? 'Stuck' : `Station ${d.station}`}
              </div>
            </div>
          </div>
        );
      })}
      <div className="panel-dark flex items-center gap-2.5 px-3 py-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-brass bg-black text-brass">
          <Icon name="mrx" size={18} />
        </span>
        <div className="leading-tight">
          <div className="text-sm font-extrabold">{mrx?.name ?? 'Mr. X'}</div>
          <div className="text-xs font-semibold text-ivory/70">{game.mrx.lastRevealed ? `Last seen: station ${game.mrx.lastRevealed.station}` : 'Not seen yet'}</div>
        </div>
      </div>
    </div>
  );
}

/** A toolbar switch that says plainly whether it is on or off: label, a lit ON badge, and a crossed-out icon when off. */
/** One quiet button for every screen option, so the top bar stays calm during play. */
function QuickSettings({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative ml-auto">
      <button type="button" className="tv-qs-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon name="settings" size={18} /> Screen
      </button>
      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            <motion.div className="tv-qs" initial={{ opacity: 0, y: -8, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.97 }} transition={{ type: 'spring', stiffness: 420, damping: 30 }} onClick={(e) => { if ((e.target as HTMLElement).closest('.tb-pill:not(.tb-toggle)')) setOpen(false); }}>
              <div className="tv-qs-title">Screen options</div>
              <div className="tv-qs-list">{children}</div>
              <details className="tv-qs-more">
                <summary>Look and text size</summary>
                <div className="mt-3 text-[#11100f]"><ComfortSettings /></div>
              </details>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

function TbToggle({ on, icon, label, hint, onClick }: { on: boolean; icon: IconName; label: string; hint: string; onClick: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} className={`tb-pill tb-toggle ${on ? 'is-on' : 'is-off'}`} onClick={onClick} title={`${hint}: ${on ? 'on' : 'off'}`} aria-label={`${hint}: ${on ? 'on' : 'off'}`}>
      <span className="tb-icon"><Icon name={icon} size={18} /></span>
      <span className="tb-label">{label}</span>
      <motion.span key={on ? 'on' : 'off'} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }} className="tb-state">{on ? 'On' : 'Off'}</motion.span>
    </button>
  );
}
