import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { publicJoinUrl } from '../lib/format';
import { useNavigate } from 'react-router-dom';
import { activeMap, defaultRules, MAP_OPTIONS, type MapId, type Rules, type TicketSet, type TimerExpiry } from '@sy/shared';
import { Icon } from '../components/icons';
import { ComfortButton } from '../components/Comfort';
import { PopBackdrop } from '../components/Pop';
import { Spinner } from '../components/ui';
import { emitAck, useGame } from '../socket';

const SETUP_KEY = 'sy.setup.v1';

const PRESETS: Array<[string, Partial<Rules>]> = [
  ['Official · 24 rounds', { rounds: 24, revealRounds: [3, 8, 13, 18, 24] }],
  ['Classic · 22 rounds', { rounds: 22, revealRounds: [3, 8, 13, 18] }],
  ['Quick · 12 rounds', { rounds: 12, revealRounds: [2, 5, 8, 12] }],
];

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

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="panel p-5">
      <h2 className="pop-tag">{title}</h2>
      {hint && <p className="mt-0.5 text-xs text-slate">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** Sets up the whole game (map, rounds, tickets, timer) before the room exists, then opens the TV screen. */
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
  const [net, setNet] = useState<{ joinBase: string; count: number; options: Array<{ name: string; address: string }> } | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    fetch('/api/info')
      .then((r) => r.json())
      .then((j) => {
        setJoinUrl(publicJoinUrl(`${String(j.joinBase).replace(/\/$/, '')}/join`));
        setNet({ joinBase: String(j.joinBase), count: Array.isArray(j.interfaces) ? j.interfaces.length : 0, options: Array.isArray(j.interfaces) ? j.interfaces : [] });
      })
      .catch(() => setJoinUrl(`${window.location.origin}/join`));
  }, []);
  const [customTimer, setCustomTimer] = useState(false);
  const create = async () => {
    if (busy) return;
    const finalRules: Rules = { ...rules, revealRounds: parseReveals() };
    if (finalRules.revealRounds.length === 0) return toast('error', 'Pick at least one reveal round, for example 3, 8, 13, 18, 24');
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
    setSession({ kind: 'host', code, hostToken: String(r.hostToken) });
    try {
      localStorage.setItem('sy.map', setup.mapId);
    } catch {
      /* storage blocked */
    }
    // The board is drawn once at startup, so a different map needs a full page load, not an in-app jump.
    if (setup.mapId !== activeMap) window.location.assign(`/tv/${code}`);
    else nav(`/tv/${code}`, { replace: true });
  };

  return (
    <div className="pop pop-page">
      <PopBackdrop />
      <div className="fixed right-3 top-3 z-20">
        <ComfortButton />
      </div>
      <div className="pop-content mx-auto w-full max-w-5xl px-4 py-8">
        <img src="/pop/logo.png" alt="Scotland Yard" className="h-24 w-auto" draggable={false} />
        <h1 className="display mt-4 text-5xl text-white" style={{ textShadow: '4px 4px 0 var(--pop-pink)' }}>
          Set up the game
        </h1>
        <p className="mt-3 inline-block max-w-2xl border-[3px] border-[#11100f] bg-[#fffaf0] px-3 py-2 text-sm font-semibold text-[#11100f] shadow-[4px_4px_0_#11100f]">Open this page on the laptop connected to the TV. Choose everything now, then players join from their phones by scanning a QR code. You can still adjust rules in the lobby.</p>

        <div className="mt-6 grid gap-5 lg:grid-cols-2">
          <div className="flex flex-col gap-5">
            <Section title="Game name">
              <input className="input" value={setup.name} onChange={(e) => setSetup({ ...setup, name: e.target.value })} maxLength={40} />
            </Section>

            <Section title="Map" hint="Everyone plays on the map you choose here.">
              <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Map">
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
            </Section>

            <Section title="Game night" hint="Play several games in a row. Mr. X rotates, points add up, and the best player is crowned champion.">
              <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Season length">
                {[
                  [0, 'Single game'],
                  [3, '3 games'],
                  [5, '5 games'],
                  [8, '8 games'],
                ].map(([n, label]) => (
                  <button key={n} type="button" role="radio" aria-checked={setup.seasonGames === n} onClick={() => setSetup({ ...setup, seasonGames: n as number })} className={`btn !px-1 text-xs ${setup.seasonGames === n ? 'btn-primary' : 'btn-outline'}`}>
                    {label}
                  </button>
                ))}
              </div>
            </Section>

            <Section title="Turn timer" hint="Each turn has a clock that everyone can see.">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={rules.timer.enabled} onChange={(e) => setTimer({ enabled: e.target.checked })} /> Use a turn timer
              </label>
              {rules.timer.enabled && (
                <>
                  <div className="eyebrow mt-4">Time per turn</div>
                  <div className="mt-1 grid grid-cols-5 gap-2">
                    {[30, 45, 60, 90].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={`btn !px-1 text-base ${!customTimer && rules.timer.detectiveSeconds === n ? 'btn-primary' : 'btn-outline'}`}
                        onClick={() => {
                          setCustomTimer(false);
                          setTimer({ detectiveSeconds: n, mrxSeconds: n, doubleMoveSeconds: n });
                        }}
                      >
                        {n}s
                      </button>
                    ))}
                    <button type="button" className={`btn !px-1 text-base ${customTimer || ![30, 45, 60, 90].includes(rules.timer.detectiveSeconds) ? 'btn-primary' : 'btn-outline'}`} onClick={() => setCustomTimer(true)}>
                      Custom
                    </button>
                  </div>
                  <p className="mt-1 text-xs font-semibold">Every turn gets the same time, for detectives and Mr. X. You can change it later in the lobby rules.</p>
                  {(customTimer || ![30, 45, 60, 90].includes(rules.timer.detectiveSeconds)) && (
                    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                      <Num label="Detective turn" value={rules.timer.detectiveSeconds} onChange={(n) => setTimer({ detectiveSeconds: n })} min={5} max={600} suffix="sec" />
                      <Num label="Mr. X turn" value={rules.timer.mrxSeconds} onChange={(n) => setTimer({ mrxSeconds: n })} min={5} max={600} suffix="sec" />
                      <Num label="Double move" value={rules.timer.doubleMoveSeconds} onChange={(n) => setTimer({ doubleMoveSeconds: n })} min={5} max={900} suffix="sec" />
                    </div>
                  )}
                  <div className="eyebrow mt-4">If a player does not move in time</div>
                  <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {(
                      [
                        ['end_turn', 'Skip their turn', 'Mr. X gets an automatic move'],
                        ['grace', 'Give extra time', `${rules.timer.graceSeconds}s more, then skip`],
                        ['pause', 'Pause the game', 'The host decides'],
                      ] as Array<[TimerExpiry, string, string]>
                    ).map(([v, label, hint]) => (
                      <button key={v} type="button" onClick={() => setTimer({ onExpire: v })} className={`border-[3px] border-[#11100f] px-2 py-2 text-left ${rules.timer.onExpire === v ? 'bg-[#ffe500] shadow-[3px_3px_0_#11100f]' : 'bg-[#fffaf0]'}`}>
                        <span className="block text-sm font-black uppercase leading-tight">{label}</span>
                        <span className="block text-[12px] font-semibold leading-tight">{hint}</span>
                      </button>
                    ))}
                  </div>
                  {rules.timer.onExpire === 'grace' && (
                    <div className="mt-3 max-w-[10rem]">
                      <Num label="Extra time" value={rules.timer.graceSeconds} onChange={(n) => setTimer({ graceSeconds: n })} min={1} max={120} suffix="sec" />
                    </div>
                  )}
                  <details className="mt-3">
                    <summary className="cursor-pointer text-sm font-extrabold uppercase">Warning time</summary>
                    <div className="mt-3 max-w-[10rem]">
                      <Num label="Warning at" value={rules.timer.warningSeconds} onChange={(n) => setTimer({ warningSeconds: n })} min={0} max={120} suffix="sec left" />
                    </div>
                  </details>
                </>
              )}
            </Section>
          </div>

          <div className="flex flex-col gap-5">
            <Section title="Rounds" hint="How long Mr. X's travel log is, and when he shows himself.">
              <div className="flex flex-wrap gap-2">
                {PRESETS.map(([label, p]) => (
                  <button
                    key={label}
                    type="button"
                    className={`chip hover:bg-night-4 ${rules.rounds === p.rounds ? '!border-brass !bg-brass/25' : ''}`}
                    onClick={() => {
                      patch(p);
                      setReveals((p.revealRounds ?? []).join(', '));
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <Num label="Number of rounds" value={rules.rounds} onChange={(n) => patch({ rounds: n })} min={3} max={40} />
                <label className="block">
                  <span className="eyebrow">Reveal rounds</span>
                  <input className="input mt-1" value={reveals} onChange={(e) => setReveals(e.target.value)} placeholder="3, 8, 13, 18, 24" />
                </label>
              </div>
              <p className="mt-2 text-xs text-slate">On a reveal round the detectives are shown the station Mr. X has just left.</p>
            </Section>

            <Section title="Tickets" hint="What each side starts with. The official game is 10 taxi, 8 bus, 4 underground for detectives.">
              <div className="eyebrow">Each detective</div>
              <div className="mt-1 grid grid-cols-3 gap-3">
                <Num label="Taxi" value={rules.detectiveTickets.taxi} onChange={(n) => setTickets('detectiveTickets', 'taxi', n)} />
                <Num label="Bus" value={rules.detectiveTickets.bus} onChange={(n) => setTickets('detectiveTickets', 'bus', n)} />
                <Num label="Metro" value={rules.detectiveTickets.underground} onChange={(n) => setTickets('detectiveTickets', 'underground', n)} />
              </div>
              <div className="eyebrow mt-4">Mr. X</div>
              <div className="mt-1 grid grid-cols-3 gap-3 sm:grid-cols-5">
                <Num label="Taxi" value={rules.mrxTickets.taxi} onChange={(n) => setTickets('mrxTickets', 'taxi', n)} />
                <Num label="Bus" value={rules.mrxTickets.bus} onChange={(n) => setTickets('mrxTickets', 'bus', n)} />
                <Num label="Metro" value={rules.mrxTickets.underground} onChange={(n) => setTickets('mrxTickets', 'underground', n)} />
                <Num label="Black" value={rules.mrxTickets.black} onChange={(n) => setTickets('mrxTickets', 'black', n)} />
                <Num label="Double" value={rules.mrxTickets.double} onChange={(n) => setTickets('mrxTickets', 'double', n)} />
              </div>
              <label className="mt-4 flex items-start gap-2 text-sm">
                <input className="mt-1" type="checkbox" checked={rules.blackTicketsPerDetective} onChange={(e) => patch({ blackTicketsPerDetective: e.target.checked })} />
                <span>
                  <b>One black ticket per detective</b> (classic rule). This replaces the black ticket number above.
                </span>
              </label>
              <button
                type="button"
                className="btn btn-outline mt-4 !min-h-0 !px-3 !py-2 text-xs"
                onClick={() => {
                  const d = defaultRules();
                  patch({ ...d });
                  setReveals(d.revealRounds.join(', '));
                }}
              >
                Reset rounds, tickets and timer to the official game
              </button>
            </Section>

            <section className="panel p-5">
              <h2 className="pop-tag">Ready? Players join here</h2>
              <div className="mt-4 flex items-center gap-5">
                <div className="qr-frame shrink-0">
                  {joinUrl ? <QRCodeSVG value={joinUrl} size={132} bgColor="#ffffff" fgColor="#11100f" level="M" /> : <div className="h-[132px] w-[132px]" />}
                  <div className="mt-1 text-center text-sm font-black uppercase">Scan me</div>
                </div>
                <ol className="space-y-2 text-sm font-semibold">
                  <li>1. Point a phone camera at the code.</li>
                  <li>2. Pick a name and a hat.</li>
                  <li>3. Type the 4-letter room code from the TV.</li>
                </ol>
              </div>
              {net && (
                <div className={`mt-4 border-[3px] border-[#11100f] px-3 py-2 text-sm font-bold ${net.count > 0 ? 'bg-[#d9f2e3]' : 'bg-[#ffd9d4]'}`}>
                  {net.count > 0 ? <>Phones on the same Wi-Fi can open <span className="font-mono">{net.joinBase.replace(/^https?:\/\//, '')}</span></> : 'This laptop is not on a Wi-Fi or network. Connect it first, then reload this page.'}
                </div>
              )}
              {joinUrl && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="btn btn-outline !px-3 text-sm"
                    onClick={() => {
                      void navigator.clipboard?.writeText(joinUrl).then(() => {
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      });
                    }}
                  >
                    {copied ? 'Copied' : 'Copy the join link'}
                  </button>
                  {net && net.options.length > 1 && (
                    <label className="flex items-center gap-2 text-sm font-bold">
                      Network:
                      <select
                        className="input !w-auto !py-1 text-sm"
                        aria-label="Which network phones should use"
                        value={joinUrl.replace(/^https?:\/\//, '').replace(/[:/].*$/, '')}
                        onChange={(e) => setJoinUrl(joinUrl.replace(/\/\/[^:/]+/, `//${e.target.value}`))}
                      >
                        {net.options.map((o) => (
                          <option key={o.address} value={o.address}>
                            {o.name} ({o.address})
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              )}
              <details className="mt-2">
                <summary className="cursor-pointer text-sm font-extrabold uppercase">Phone cannot open the page?</summary>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm font-semibold">
                  <li>The phone and this laptop must be on the same Wi-Fi (not a guest network, and mobile data off).</li>
                  <li>If Windows asked about the firewall and you pressed Cancel, open Windows Security, Firewall and network protection, Allow an app through firewall, and tick Private for this game (or Node.js).</li>
                  <li>If the QR code does not work, pick another network above (the one with your Wi-Fi name) or copy the link and send it to the phone.</li>
                  <li>Some routers block phones from talking to computers (called AP or client isolation). Try a phone hotspot or switch it off in the router.</li>
                  <li>Type the address by hand with http, not https.</li>
                  <li>Switch off any VPN on the laptop.</li>
                </ul>
              </details>
              <div className="mt-5 flex flex-col items-stretch gap-2">
                {!connected && <p className="text-xs font-bold">Connecting to the game server</p>}
                <button className="pop-cta w-full" onClick={create} disabled={!connected || busy}>
                  {busy ? <Spinner /> : <><Icon name="qr" size={30} /> Create room</>}
                </button>
              </div>
            </section>
          </div>
        </div>

      </div>
    </div>
  );
}
