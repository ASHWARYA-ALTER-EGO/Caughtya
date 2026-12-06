import { useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { publicJoinUrl } from '../lib/format';
import { useNavigate } from 'react-router-dom';
import { activeMap, defaultRules, MAP_OPTIONS, setActiveMap, type MapId, type Rules, type TicketSet, type TimerExpiry } from '@sy/shared';
import { Icon } from '../components/icons';
import { ComfortButton } from '../components/Comfort';
import { Wordmark } from '../components/Scenery';
import { Spinner } from '../components/ui';
import { emitAck, useGame } from '../socket';
import london from '../assets/london.jpg';
import phonebox from '../assets/phonebox.jpg';
import wanted from '../assets/wanted.jpg';
import '../styles/yard.css';
import '../styles/skin.css';
import '../styles/casefile.css';

const SETUP_KEY = 'sy.setup.v1';

/** The three lengths people actually ask for. Each is a rounds count plus the rounds on which Mr. X shows himself. */
const LENGTHS: Array<{ id: string; title: string; time: string; note: string; patch: Partial<Rules> }> = [
  { id: 'quick', title: 'Short', time: 'about 25 min', note: '12 rounds', patch: { rounds: 12, revealRounds: [2, 5, 8, 12] } },
  { id: 'classic', title: 'Classic', time: 'about 40 min', note: '22 rounds', patch: { rounds: 22, revealRounds: [3, 8, 13, 18] } },
  { id: 'official', title: 'Full board game', time: 'about 50 min', note: '24 rounds, as in the box', patch: { rounds: 24, revealRounds: [3, 8, 13, 18, 24] } },
];
const TIMES = [30, 45, 60, 90];
const THUMB: Record<MapId, string> = { classic: '/pop/prev-classic.png', illustrated: '/pop/prev-illustrated.png' };

interface Setup {
  name: string;
  mapId: MapId;
  rules: Rules;
  seasonGames: number;
}

function loadSetup(): Setup {
  const base: Setup = { name: 'Friday night chase', mapId: 'illustrated', rules: defaultRules(), seasonGames: 0 };
  try {
    const raw = localStorage.getItem(SETUP_KEY);
    if (!raw) return base;
    const s = JSON.parse(raw) as Partial<Setup>;
    return {
      name: typeof s.name === 'string' ? s.name : base.name,
      mapId: s.mapId === 'classic' ? 'classic' : 'illustrated',
      seasonGames: Number.isInteger(s.seasonGames) ? (s.seasonGames as number) : 0,
      rules: { ...base.rules, ...(s.rules ?? {}), timer: { ...base.rules.timer, ...(s.rules?.timer ?? {}) } },
    };
  } catch {
    return base;
  }
}

function Num({ label, value, onChange, min = 0, max = 99, suffix }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number; suffix?: string }) {
  return (
    <label className="block">
      <span className="eyebrow">{label}</span>
      <span className="mt-1 flex items-center gap-2">
        <input className="input !w-full" type="number" inputMode="numeric" min={min} max={max} value={value} onChange={(e) => onChange(Math.max(min, Math.min(max, Math.round(Number(e.target.value) || 0))))} />
        {suffix && <span className="text-xs text-slate">{suffix}</span>}
      </span>
    </label>
  );
}

/** One numbered step. The number tells people where they are; the title says what to decide. */
function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="panel p-5">
      <header className="flex items-start gap-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#00503a] text-sm font-bold text-[#fff9ed]" aria-hidden>
          {n}
        </span>
        <div>
          <h2 className="text-lg font-bold leading-tight">{title}</h2>
          {hint && <p className="text-sm text-slate">{hint}</p>}
        </div>
      </header>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Pick({ on, onClick, children, className = '' }: { on: boolean; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onClick} className={`pick ${className}`}>
      {children}
    </button>
  );
}

/** Sets up the whole game before the room exists, then opens the TV screen. The common choices come first; the rest is folded away. */
export default function Host() {
  const nav = useNavigate();
  const { setSession, connected, toast } = useGame();
  const [setup, setSetup] = useState<Setup>(loadSetup);
  const [reveals, setReveals] = useState(() => setup.rules.revealRounds.join(', '));
  const [busy, setBusy] = useState(false);
  const { rules } = setup;
  const patch = (p: Partial<Rules>) => setSetup((s) => ({ ...s, rules: { ...s.rules, ...p } }));
  const setTimer = (p: Partial<Rules['timer']>) => setSetup((s) => ({ ...s, rules: { ...s.rules, timer: { ...s.rules.timer, ...p } } }));
  const setTickets = (who: 'detectiveTickets' | 'mrxTickets', k: keyof TicketSet, n: number) => patch({ [who]: { ...rules[who], [k]: n } } as Partial<Rules>);

  const parseReveals = (): number[] =>
    [...new Set(reveals.split(/[^0-9]+/).filter(Boolean).map(Number))].filter((n) => n >= 1 && n <= rules.rounds).sort((a, b) => a - b);

  const [joinUrl, setJoinUrl] = useState('');
  const [net, setNet] = useState<{ joinBase: string; options: Array<{ name: string; address: string }> } | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    fetch('/api/info')
      .then((r) => r.json())
      .then((j) => {
        setJoinUrl(publicJoinUrl(`${String(j.joinBase).replace(/\/$/, '')}/join`));
        setNet({ joinBase: String(j.joinBase), options: Array.isArray(j.interfaces) ? j.interfaces : [] });
      })
      .catch(() => setJoinUrl(`${window.location.origin}/join`));
  }, []);

  const lengthId = LENGTHS.find((l) => l.patch.rounds === rules.rounds && JSON.stringify(l.patch.revealRounds) === JSON.stringify(rules.revealRounds))?.id ?? 'custom';
  const timerOn = rules.timer.enabled;
  const preset = timerOn && TIMES.includes(rules.timer.detectiveSeconds) && rules.timer.detectiveSeconds === rules.timer.mrxSeconds;
  const mapLabel = MAP_OPTIONS.find((m) => m.id === setup.mapId)?.label ?? '';

  const summary = useMemo(
    () => [
      ['Map', mapLabel],
      ['Length', `${rules.rounds} rounds, Mr. X shows on ${rules.revealRounds.join(', ') || 'none'}`],
      ['Turn clock', timerOn ? `${rules.timer.detectiveSeconds} seconds` : 'None'],
      ['Format', setup.seasonGames ? `${setup.seasonGames} games, points add up` : 'One game'],
    ],
    [mapLabel, rules.rounds, rules.revealRounds, rules.timer.detectiveSeconds, timerOn, setup.seasonGames],
  );

  /**
   * Family mode: a shorter game, Mr. X shown more often, more tickets for the detectives, a relaxed 90-second clock
   * and easy computer players. Made for first-timers and grandparents.
   */
  const familyRules = (): Rules => ({
    ...rules,
    rounds: 16,
    revealRounds: [2, 5, 9, 13, 16],
    detectiveTickets: { ...rules.detectiveTickets, taxi: 14, bus: 10, underground: 6 },
    timer: { ...rules.timer, enabled: true, detectiveSeconds: 90, mrxSeconds: 90, doubleMoveSeconds: 90 },
  });

  const create = async (family = false) => {
    if (busy) return;
    const finalRules: Rules = family ? familyRules() : { ...rules, revealRounds: parseReveals() };
    if (finalRules.revealRounds.length === 0) return toast('error', 'Pick at least one round where Mr. X shows himself, for example 3, 8, 13, 18, 24.');
    setBusy(true);
    try {
      localStorage.setItem(SETUP_KEY, JSON.stringify({ ...setup, rules: finalRules }));
    } catch {
      /* storage blocked: the setup just is not remembered */
    }
    const r = await emitAck('host:create', { roomName: setup.name, mapId: setup.mapId, rules: finalRules, seasonGames: setup.seasonGames });
    setBusy(false);
    if (!r.ok) return toast('error', r.error);
    const code = String(r.code);
    // This socket is already the host of the new room, so the easy computer players can be set straight away.
    if (family) await emitAck('host:action', { type: 'setBotLevel', level: 'easy' });
    setSession({ kind: 'host', code, hostToken: String(r.hostToken) });
    try {
      localStorage.setItem('sy.map', setup.mapId);
    } catch {
      /* storage blocked */
    }
    // The board is drawn once at startup, so a different map needs a full page load, not an in-app jump.
    if (setup.mapId !== activeMap) setActiveMap(setup.mapId);
    nav(`/tv/${code}`, { replace: true });
  };

  const createButton = (
    <button className="pop-cta yellow w-full !px-6 whitespace-nowrap" onClick={() => create()} disabled={!connected || busy}>
      {busy ? <Spinner /> : 'Create room'}
    </button>
  );

  return (
    <div className="pop pop-page syk case case-host">
      <div className="comfort-dock fixed right-3 top-3 z-20">
        <ComfortButton />
      </div>
      <div className="pop-content mx-auto w-full max-w-5xl px-4 pb-28 pt-8 lg:pb-10">
        <header className="case-masthead">
          <div className="case-title">
            <span className="syk-mark"><Wordmark /></span>
            <h1 className="page-title">New game</h1>
            <p className="page-lede">Run this on the laptop that is plugged into the TV. The usual settings are already chosen, so you can press Create room straight away.</p>
          </div>
          <div className="case-collage" aria-hidden="true">
            <img className="case-skyline" src={london} alt="" />
            <img className="case-wanted" src={wanted} alt="" />
          </div>
        </header>

        <section className="panel mt-6 flex flex-col items-center gap-3 p-5 text-center sm:flex-row sm:text-left">
          <div className="flex-1">
            <h2 className="text-xl font-black leading-tight">Just want to play?</h2>
            <p className="mt-1 text-base text-slate"><b>Family game</b> is easier and shorter, with more tickets, a relaxed clock and gentle computer players. Best for first-timers. <b>Quick start</b> uses the usual rules.</p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto">
            <button className="pop-cta yellow w-full !px-8 !py-4 text-lg" onClick={() => create(true)} disabled={!connected || busy}>
              {busy ? <Spinner /> : 'Family game'}
            </button>
            <button className="pop-cta w-full !px-8 !py-3 text-base" onClick={() => create()} disabled={!connected || busy}>
              Quick start
            </button>
          </div>
        </section>

        <div className="mt-6 grid items-start gap-5 lg:grid-cols-[1fr_20rem]">
          <div className="flex flex-col gap-5">
            <Step n={1} title="Name it and pick a map">
              <label className="block">
                <span className="eyebrow">Game name</span>
                <input className="input mt-1" value={setup.name} onChange={(e) => setSetup({ ...setup, name: e.target.value })} maxLength={40} />
              </label>
              <div className="mt-4 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Map">
                {MAP_OPTIONS.map((m) => {
                  const on = setup.mapId === m.id;
                  return (
                    <button key={m.id} type="button" role="radio" aria-checked={on} onClick={() => setSetup({ ...setup, mapId: m.id })} className="map-card">
                      <span className="relative block aspect-[4/3] bg-night-3">
                        <img src={THUMB[m.id]} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
                        {on && (
                          <span className="tick">
                            <Icon name="check" size={18} strokeWidth={3} />
                          </span>
                        )}
                      </span>
                      <span className="block p-3">
                        <span className="block text-base font-bold">{m.label}</span>
                        <span className="block text-xs text-slate">{m.hint}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </Step>

            <Step n={2} title="How long should it be?" hint="Mr. X shows himself a few times along the way. Longer games have more rounds between those moments.">
              <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Game length">
                {LENGTHS.map((l) => (
                  <Pick
                    key={l.id}
                    on={lengthId === l.id}
                    onClick={() => {
                      patch(l.patch);
                      setReveals((l.patch.revealRounds ?? []).join(', '));
                    }}
                  >
                    <span className="block text-base font-semibold leading-tight">{l.title}</span>
                    <span className="block text-sm font-semibold">{l.time}</span>
                    <span className="block text-xs text-slate">{l.note}</span>
                  </Pick>
                ))}
              </div>
            </Step>

            <Step n={3} title="Turn clock" hint="Everyone sees a countdown on their own turn. It keeps the game moving.">
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" role="radiogroup" aria-label="Seconds per turn">
                <Pick on={!timerOn} onClick={() => setTimer({ enabled: false })}>
                  <span className="block text-base font-semibold">No clock</span>
                </Pick>
                {TIMES.map((n) => (
                  <Pick key={n} on={timerOn && preset && rules.timer.detectiveSeconds === n} onClick={() => setTimer({ enabled: true, detectiveSeconds: n, mrxSeconds: n, doubleMoveSeconds: n })}>
                    <span className="block text-base font-semibold">{n} sec</span>
                  </Pick>
                ))}
              </div>
              {timerOn && !preset && <p className="mt-2 text-xs font-semibold text-slate">Custom times are set under More rules.</p>}
            </Step>

            <details className="panel group p-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                <span>
                  <span className="block text-lg font-bold leading-tight">More rules</span>
                  <span className="block text-sm text-slate">Game nights, when a clock runs out, reveal rounds, starting tickets</span>
                </span>
                <span className="text-sm font-semibold underline">Show</span>
              </summary>

              <div className="mt-5 grid gap-6">
                <div>
                  <div className="eyebrow">Play several games in a row</div>
                  <p className="text-sm text-slate">Mr. X rotates between games, points add up, and the best player is crowned.</p>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Number of games">
                    {(
                      [
                        [0, 'One game'],
                        [3, '3 games'],
                        [5, '5 games'],
                        [8, '8 games'],
                      ] as Array<[number, string]>
                    ).map(([n, label]) => (
                      <Pick key={n} on={setup.seasonGames === n} onClick={() => setSetup({ ...setup, seasonGames: n })}>
                        <span className="block text-sm font-semibold">{label}</span>
                      </Pick>
                    ))}
                  </div>
                </div>

                {timerOn && (
                  <div>
                    <div className="eyebrow">If someone runs out of time</div>
                    <div className="mt-2 grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="When the clock runs out">
                      {(
                        [
                          ['end_turn', 'Skip their turn', 'Mr. X gets an automatic move'],
                          ['grace', 'Give extra time', `${rules.timer.graceSeconds} more seconds, then skip`],
                          ['pause', 'Pause the game', 'The host decides what happens'],
                        ] as Array<[TimerExpiry, string, string]>
                      ).map(([v, label, hint]) => (
                        <Pick key={v} on={rules.timer.onExpire === v} onClick={() => setTimer({ onExpire: v })}>
                          <span className="block text-sm font-semibold leading-tight">{label}</span>
                          <span className="block text-xs text-slate">{hint}</span>
                        </Pick>
                      ))}
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <Num label="Detective turn" value={rules.timer.detectiveSeconds} onChange={(n) => setTimer({ detectiveSeconds: n })} min={5} max={600} suffix="sec" />
                      <Num label="Mr. X turn" value={rules.timer.mrxSeconds} onChange={(n) => setTimer({ mrxSeconds: n })} min={5} max={600} suffix="sec" />
                      <Num label="Double move" value={rules.timer.doubleMoveSeconds} onChange={(n) => setTimer({ doubleMoveSeconds: n })} min={5} max={900} suffix="sec" />
                      <Num label="Warn at" value={rules.timer.warningSeconds} onChange={(n) => setTimer({ warningSeconds: n })} min={0} max={120} suffix="sec left" />
                      {rules.timer.onExpire === 'grace' && <Num label="Extra time" value={rules.timer.graceSeconds} onChange={(n) => setTimer({ graceSeconds: n })} min={1} max={120} suffix="sec" />}
                    </div>
                  </div>
                )}

                <div>
                  <div className="eyebrow">Rounds</div>
                  <div className="mt-2 grid grid-cols-2 gap-3">
                    <Num label="Number of rounds" value={rules.rounds} onChange={(n) => patch({ rounds: n })} min={3} max={40} />
                    <label className="block">
                      <span className="eyebrow">Mr. X shows on rounds</span>
                      <input className="input mt-1" value={reveals} onChange={(e) => setReveals(e.target.value)} placeholder="3, 8, 13, 18, 24" />
                    </label>
                  </div>
                  <p className="mt-1 text-xs text-slate">On those rounds the detectives see the station Mr. X has just left.</p>
                </div>

                <div>
                  <div className="eyebrow">Starting tickets</div>
                  <p className="text-sm text-slate">The box game gives each detective 10 taxi, 8 bus and 4 underground.</p>
                  <div className="mt-2 text-sm font-bold">Each detective</div>
                  <div className="mt-1 grid grid-cols-3 gap-3">
                    <Num label="Taxi" value={rules.detectiveTickets.taxi} onChange={(n) => setTickets('detectiveTickets', 'taxi', n)} />
                    <Num label="Bus" value={rules.detectiveTickets.bus} onChange={(n) => setTickets('detectiveTickets', 'bus', n)} />
                    <Num label="Underground" value={rules.detectiveTickets.underground} onChange={(n) => setTickets('detectiveTickets', 'underground', n)} />
                  </div>
                  <div className="mt-3 text-sm font-bold">Mr. X</div>
                  <div className="mt-1 grid grid-cols-3 gap-3 sm:grid-cols-5">
                    <Num label="Taxi" value={rules.mrxTickets.taxi} onChange={(n) => setTickets('mrxTickets', 'taxi', n)} />
                    <Num label="Bus" value={rules.mrxTickets.bus} onChange={(n) => setTickets('mrxTickets', 'bus', n)} />
                    <Num label="Underground" value={rules.mrxTickets.underground} onChange={(n) => setTickets('mrxTickets', 'underground', n)} />
                    <Num label="Black" value={rules.mrxTickets.black} onChange={(n) => setTickets('mrxTickets', 'black', n)} />
                    <Num label="Double move" value={rules.mrxTickets.double} onChange={(n) => setTickets('mrxTickets', 'double', n)} />
                  </div>
                  <label className="mt-3 flex items-start gap-2 text-sm">
                    <input className="mt-1" type="checkbox" checked={rules.blackTicketsPerDetective} onChange={(e) => patch({ blackTicketsPerDetective: e.target.checked })} />
                    <span>
                      <b>One black ticket for every detective</b> in the game (the classic rule). This replaces the black ticket number above.
                    </span>
                  </label>
                </div>

                <button
                  type="button"
                  className="btn btn-outline self-start !min-h-0 !px-3 !py-2 text-sm"
                  onClick={() => {
                    const d = defaultRules();
                    patch({ ...d });
                    setReveals(d.revealRounds.join(', '));
                    setSetup((s) => ({ ...s, seasonGames: 0 }));
                  }}
                >
                  Put everything back to the box game
                </button>
              </div>
            </details>
          </div>

          <aside className="flex flex-col gap-4 lg:sticky lg:top-6">
            <section className="panel case-ticket p-5">
              <h2 className="text-lg font-bold leading-tight">Your game</h2>
              <dl className="mt-3 grid gap-2 text-sm">
                {summary.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3 border-b border-[#11100f]/12 pb-2 last:border-0 last:pb-0">
                    <dt className="font-bold text-slate">{k}</dt>
                    <dd className="text-right font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-4 hidden lg:block">
                {createButton}
                {!connected && <p className="mt-2 text-center text-xs font-bold">Connecting to the game server...</p>}
              </div>
            </section>

            <section className="panel case-phones p-5">
              <img className="case-booth" src={phonebox} alt="" aria-hidden="true" />
              <h2 className="text-lg font-bold leading-tight">Getting phones in</h2>
              <p className="mt-1 text-sm text-slate">After you create the room, the TV shows a code and a QR code. Players need to be on the same Wi-Fi as this laptop.</p>
              <div className="mt-3 flex items-center gap-4">
                <div className="shrink-0 border border-[#11100f] bg-[#fff9ed] p-1.5">{joinUrl ? <QRCodeSVG value={joinUrl} size={96} bgColor="#ffffff" fgColor="#11100f" level="M" /> : <div className="h-[96px] w-[96px]" />}</div>
                <div className="min-w-0 text-sm">
                  {net && net.options.length === 0 ? (
                    <p className="font-bold text-bus">This laptop is not on a network. Connect to Wi-Fi, then reload.</p>
                  ) : (
                    <>
                      <p className="font-semibold">Phones open</p>
                      <p className="break-all font-mono text-xs">{joinUrl.replace(/^https?:\/\//, '')}</p>
                    </>
                  )}
                  {joinUrl && (
                    <button
                      type="button"
                      className="mt-2 text-sm font-semibold underline"
                      onClick={() => {
                        void navigator.clipboard?.writeText(joinUrl).then(() => {
                          setCopied(true);
                          setTimeout(() => setCopied(false), 2000);
                        });
                      }}
                    >
                      {copied ? 'Copied' : 'Copy link'}
                    </button>
                  )}
                </div>
              </div>
              <ConnectGuide />
              {(() => {
                // Only real networks: hide VMware, WSL, Docker and similar adapters nobody can join.
                const real = (net?.options ?? []).filter((o) => !/vmware|vmnet|virtual|vbox|hyper-v|wsl|docker|vethernet|tailscale|zerotier|bluetooth/i.test(o.name));
                if (real.length < 2) return null;
                const current = joinUrl.replace(/^https?:\/\//, '').replace(/[:/].*$/, '');
                const label = (o: { name: string; address: string }) =>
                  /^192\.168\.137\./.test(o.address) ? `This laptop's own hotspot (${o.address})` : /wi-?fi|wlan|wireless/i.test(o.name) ? `Wi-Fi / phone hotspot (${o.address})` : `${o.name} (${o.address})`;
                return (
                  <details className="mt-3">
                    <summary className="cursor-pointer text-sm font-semibold underline">QR code still not opening? Try the other address</summary>
                    <p className="mt-2 text-xs text-slate">This laptop is on more than one network. Pick another one, then scan again. Most people never need this.</p>
                    <div className="mt-2 grid gap-1.5">
                      {real.map((o) => (
                        <button key={o.address} type="button" className={`border px-3 py-2 text-left text-sm font-semibold ${o.address === current ? 'border-[#11100f] bg-[#ffd600]' : 'border-[#11100f]/30'}`} onClick={() => setJoinUrl(joinUrl.replace(/\/\/[^:/]+/, `//${o.address}`))}>
                          {o.address === current ? '✓ ' : ''}
                          {label(o)}
                        </button>
                      ))}
                    </div>
                  </details>
                );
              })()}
            </section>
          </aside>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#11100f] bg-[#fff9ed] px-4 py-3 lg:hidden">
        <div className="mx-auto max-w-md">{createButton}</div>
      </div>
    </div>
  );
}

const CONNECT_STEPS: Array<{ title: string; body: string }> = [
  { title: 'Pick one phone as the hotspot', body: 'On that phone turn on Personal Hotspot (iPhone: also turn on "Maximise Compatibility"; Android: use the 2.4 GHz band). Keep its screen on.' },
  { title: 'Connect this laptop to it', body: 'Click the Wi-Fi icon on the laptop and join that hotspot. If Windows asks "Allow access?" for Node.js, tick both boxes and press Allow.' },
  { title: 'Connect every other phone to it', body: 'Everyone joins the same hotspot from Wi-Fi settings. The hotspot phone itself can play too. Switch off VPNs.' },
  { title: 'Scan the QR code', body: 'Use the phone camera, then tap the link so it opens in Safari or Chrome. Enter a name and you are in.' },
];

/** Interactive step-by-step for getting phones on the same network as the laptop. */
function ConnectGuide() {
  const [done, setDone] = useState<boolean[]>(() => CONNECT_STEPS.map(() => false));
  const next = done.indexOf(false);
  return (
    <div className="mt-4 border border-[#11100f] bg-[#fff9ed] p-3">
      <p className="text-sm font-black uppercase tracking-wide">How to connect ({done.filter(Boolean).length}/{CONNECT_STEPS.length})</p>
      <ol className="mt-2 space-y-2">
        {CONNECT_STEPS.map((s, i) => (
          <li key={s.title}>
            <button
              type="button"
              aria-pressed={done[i]}
              className={`flex w-full items-start gap-2 text-left ${i === next ? '' : 'opacity-70'}`}
              onClick={() => setDone((d) => d.map((v, j) => (j === i ? !v : v)))}
            >
              <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border border-[#11100f] text-xs font-black ${done[i] ? 'bg-[#ffd600]' : ''}`}>{done[i] ? '✓' : i + 1}</span>
              <span>
                <span className="block text-sm font-bold">{s.title}</span>
                {(i === next || !done[i]) && <span className="block text-xs text-slate">{s.body}</span>}
              </span>
            </button>
          </li>
        ))}
      </ol>
      {next === -1 && <p className="mt-2 text-sm font-bold">All set. If a phone still cannot open the page, check it is not on mobile data and try the address below.</p>}
    </div>
  );
}
