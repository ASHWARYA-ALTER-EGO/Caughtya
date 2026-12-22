import { motion } from 'framer-motion';
import { haptic } from '../lib/haptics';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { mapLock } from '../lib/mapLock';
import { activeMap, AVATARS, MAP_OPTIONS, PLAYER_COLORS, defaultRules, juniorRules, type MapId, type Rules } from '@sy/shared';
import { pickerAvatars } from '../lib/secret';
import { Icon } from '../components/icons';
import { Spinner } from '../components/ui';
import { ComfortButton } from '../components/Comfort';
import { emitAck, useGame } from '../socket';
import { useAccount } from '../lib/account';
import { loadProfile, saveProfile } from '../lib/profile';
import { Turnstile, captchaRequired } from '../components/Turnstile';

const TURN_PRESETS = [30, 45, 60, 90];

type PresetId = 'classic' | 'quick' | 'family' | 'chaos' | 'twists' | 'decoy' | 'blitz' | 'marathon';
const PRESETS: Array<{ id: PresetId; label: string; hint: string }> = [
  { id: 'classic', label: 'Classic', hint: '24 rounds, the full chase' },
  { id: 'quick', label: 'Quick', hint: '12 rounds, about 8 minutes' },
  { id: 'family', label: 'Family', hint: 'Small map, no clock' },
];
/** Special modes sit in their own list; the open one explains itself. */
const SPECIALS: Array<{ id: PresetId; label: string; hint: string; more: string }> = [
  { id: 'chaos', label: 'Chaos', hint: 'Twists and a decoy', more: 'Some rounds a rule changes for everyone: a closed line, a rush hour, fog, or a spotlight on Mr. X. He also gets one decoy witness report that points the wrong way. Both are on.' },
  { id: 'twists', label: 'Rail trouble', hint: 'Random twists, no decoy', more: 'From round 2 an event can hit a round: tube strike, rush hour, free taxi rank, fog or spotlight. Nobody knows which until it lands. Mr. X plays straight, with no decoy.' },
  { id: 'decoy', label: 'Cat and mouse', hint: 'Mr. X can lie once', more: 'Mr. X plants one false witness report per game. Detectives get sightings they cannot fully trust, and the truth comes out at the end. No twists.' },
  { id: 'blitz', label: 'Blitz', hint: '12 rounds, 15 second turns', more: 'Short game, fast clock, twists on. Think quickly: a turn that runs out ends itself. Best with players who already know the map.' },
  { id: 'marathon', label: 'Marathon', hint: '36 rounds, a long hunt', more: 'A long chase with Mr. X shown every fifth round. Detectives have time to build a net, and Mr. X has to survive much longer. Plan for an hour.' },
];
/** The rules a preset adds on top of the defaults. */
function presetRules(id: PresetId, seconds: number): Partial<Rules> {
  const base = defaultRules();
  const timer = { ...base.timer, detectiveSeconds: seconds, mrxSeconds: seconds, doubleMoveSeconds: seconds };
  if (id === 'family') return juniorRules(base);
  if (id === 'quick') return { rounds: 12, revealRounds: [3, 6, 9, 12], timer: { ...timer, detectiveSeconds: Math.min(seconds, 30), mrxSeconds: Math.min(seconds, 30), doubleMoveSeconds: Math.min(seconds, 30) } };
  if (id === 'chaos') return { timer, variety: { twists: true, decoy: true, junior: false } };
  if (id === 'twists') return { timer, variety: { twists: true, decoy: false, junior: false } };
  if (id === 'decoy') return { timer, variety: { twists: false, decoy: true, junior: false } };
  if (id === 'blitz') return { rounds: 12, revealRounds: [3, 6, 9, 12], timer: { ...timer, detectiveSeconds: 15, mrxSeconds: 15, doubleMoveSeconds: 15, warningSeconds: 5 }, variety: { twists: true, decoy: false, junior: false } };
  if (id === 'marathon') return { rounds: 36, revealRounds: [5, 10, 15, 20, 25, 30, 36], timer };
  return { timer };
}

/** Caughtya: make a room and sit down in it. Friends join by link; there is no TV to set up. */
const ROOM_NAMES = ['Fog over Soho','The Baker Street Caper','Midnight at Paddington','Tea and Treachery','The Thames Gambit','A Brolly Too Far','Last Bus to Mayfair','The Mudlark Mystery','Sherlock Wouldn\'t','Cab for Mr. X','The Great Tube Escape','Foggy Bottom Club','Westminster Whispers','The Lamplighters','Hounds of Camden','Raven Court Rendezvous','The Marylebone Mix-up','Quiet Night in Kings Cross','The Crumpet Conspiracy','Greenwich Time Trial'];
const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)]!;

export default function Host() {
  const nav = useNavigate();
  const { setSession, connected, toast } = useGame();
  // Sent so a signed-in player's level and outfit follow them into the room.
  const { token: accountToken, account } = useAccount();
  const saved = useMemo(loadProfile, []);
  const [name, setName] = useState(saved?.name ?? '');
  // A signed-in player never types their details again.
  useEffect(() => {
    if (account && !name.trim()) setName(account.display);
  }, [account, name]);
  const [avatar, setAvatar] = useState<string>(saved?.avatar ?? AVATARS[Math.floor(Math.random() * AVATARS.length)]);
  const [color, setColor] = useState<string>(saved?.color ?? PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)]);
  const [mapId, setMapId] = useState<MapId>(mapLock(activeMap, account) ? 'rivercity' : activeMap);
  // Once the account loads, a saved pick that turns out to be locked for this person falls back to a free map.
  useEffect(() => {
    if (mapLock(mapId, account)) setMapId('rivercity');
  }, [account, mapId]);
  const [seconds, setSeconds] = useState(45);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [isPublic, setIsPublic] = useState(false);
  const [preset, setPreset] = useState<PresetId>('classic');
  const [captcha, setCaptcha] = useState('');
  const [title, setTitle] = useState(() => pick(ROOM_NAMES));
  const surprise = () => {
    haptic('select');
    setTitle(pick(ROOM_NAMES.filter((t) => t !== title)));
    setSeconds(pick(TURN_PRESETS));
    setAvatar(pick([...AVATARS]));
    setColor(pick([...PLAYER_COLORS]));
  };

  const create = async () => {
    if (busy) return;
    if (!name.trim()) {
      setTried(true);
      haptic('error');
      return;
    }
    if (isPublic && captchaRequired && !captcha) {
      haptic('error');
      return toast('error', 'Please complete the check first.');
    }
    setBusy(true);
    const r = await emitAck('online:create', { roomName: title.trim() || `${name.trim()}'s game`, name, avatar, color, mapId, rules: presetRules(preset, seconds), isPublic, captcha, accountToken });
    setBusy(false);
    if (!r.ok) return toast('error', r.error);
    saveProfile({ name, avatar, color });
    const code = String(r.code);
    setSession({ kind: 'player', code, playerId: String(r.playerId), token: String(r.token), name });
    try {
      localStorage.setItem('sy.map', mapId);
    } catch {
      /* storage blocked */
    }
    // The board art is read once when the page loads, so a different map needs a fresh page load, never a stale board.
    if (mapId !== activeMap) {
      window.location.assign('/play');
      return;
    }
    nav('/play', { replace: true });
  };

  const nameBad = tried && !name.trim();
  return (
    <div className="pop pop-page host-page">
      <div className="fixed right-3 top-3 z-20">
        <ComfortButton />
      </div>
      <div className="pop-content mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-44 pt-5">
        <button type="button" className="back-chip" onClick={() => nav('/')} aria-label="Back to home">
          <span aria-hidden>&#8249;</span> Home
        </button>
        <h1 className="display mt-6 text-4xl text-white">Start a game</h1>
        <p className="mt-2 text-[15px] leading-snug text-white/75">Send your friends a link. Everyone plays on their own phone or laptop.</p>

        <section className="hp-card mt-6" aria-label="You">
          <div className="flex items-center gap-3">
            <div className="hp-me" style={{ background: color }}><Icon name={avatar as never} size={26} /></div>
            <div className="min-w-0 flex-1">
              <label className="hp-label" htmlFor="host-name">Your name</label>
              <input id="host-name" className={`input mt-1 text-lg${nameBad ? ' invalid' : ''}`} value={name} maxLength={24} placeholder="Inspector" onChange={(e) => setName(e.target.value)} autoComplete="nickname" aria-invalid={nameBad} />
            </div>
          </div>
          {nameBad && <p className="field-err" role="alert">Enter your name to continue.</p>}
        </section>

        <section className="hp-card mt-3" aria-label="Game style">
          <div className="hp-label">Game style</div>
          <div className="mt-2 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Game style">
            {PRESETS.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={preset === p.id} className={`hp-opt ${preset === p.id ? 'is-on' : ''}`} onClick={() => { haptic('select'); setPreset(p.id); }}>
                <b>{p.label}</b>
                <small>{p.hint}</small>
              </button>
            ))}
          </div>
          <div className="hp-label mt-4">Special modes</div>
          <div className="mt-2 grid gap-2" role="radiogroup" aria-label="Special modes">
            {SPECIALS.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={preset === p.id} aria-expanded={preset === p.id} className={`hp-opt hp-special ${preset === p.id ? 'is-on' : ''}`} onClick={() => { haptic('select'); setPreset(p.id); }}>
                <span className="hp-special-top"><b>{p.label}</b><small>{p.hint}</small></span>
                {preset === p.id && <span className="hp-special-more">{p.more}</span>}
              </button>
            ))}
          </div>
        </section>

        <section className="hp-card mt-3" aria-label="Map">
          <div className="hp-label">Map</div>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Map">
            {MAP_OPTIONS.map((m) => (
              <button key={m.id} type="button" role="radio" aria-checked={mapId === m.id} aria-disabled={!!mapLock(m.id, account)} className={`hp-map ${m.id.endsWith('-night') ? 'is-night' : ''} ${mapId === m.id ? 'is-on' : ''} ${mapLock(m.id, account) ? 'is-locked' : ''}`} onClick={() => { const why = mapLock(m.id, account); if (why) { toast('error', why); return; } haptic('select'); setMapId(m.id); }}>
                <img src={`/pop/cover-${m.id}.webp`} alt="" loading="lazy" draggable={false} />
                <b>{m.label}</b>
                <small>{mapLock(m.id, account) ?? m.hint}</small>
              </button>
            ))}
          </div>
        </section>

        <section className="hp-card mt-3" aria-label="Who can join">
          <div className="hp-label">Who can join</div>
          <div className="mt-2 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Who can join">
            {([
              [false, 'Private', 'Your link or code only'],
              [true, 'Public', 'Listed for anyone'],
            ] as const).map(([pub, t, d]) => (
              <button key={t} type="button" role="radio" aria-checked={isPublic === pub} className={`hp-opt ${isPublic === pub ? 'is-on' : ''}`} onClick={() => { haptic('select'); setIsPublic(pub); }}>
                <b>{t}</b>
                <small>{d}</small>
              </button>
            ))}
          </div>
          {isPublic && <p className="mt-3 text-[13px] leading-snug text-white/70">Strangers can join and chat is on, with rude words blocked.{!account && <> Guests do not keep wins or unlocks. <a href="/account" className="underline">Make a player card</a> to keep yours.</>}</p>}
          {isPublic && <Turnstile onToken={setCaptcha} />}
        </section>

        <details className="hp-more mt-3">
          <summary>More options</summary>
          <div className="mt-3 grid gap-4">
            <div>
              <label className="hp-label" htmlFor="room-title">Room name</label>
              <div className="mt-1 flex gap-2">
                <input id="room-title" className="input min-w-0 flex-1" value={title} maxLength={32} onChange={(e) => setTitle(e.target.value)} />
                <button type="button" className="btn btn-outline shrink-0 !px-4" onClick={surprise}>Shuffle</button>
              </div>
            </div>
            <div>
              <div className="hp-label">Badge</div>
              <div className="mt-1 grid grid-cols-6 gap-1.5">
                {pickerAvatars().map((a) => (
                  <button key={a} type="button" onClick={() => setAvatar(a)} aria-pressed={avatar === a} aria-label={a} className={`hp-badge ${avatar === a ? 'is-on' : ''}`}>
                    <Icon name={a} size={22} />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="hp-label">Your colour</div>
              <div className="mt-1 flex flex-wrap gap-2" role="radiogroup" aria-label="Your colour">
                {PLAYER_COLORS.map((c) => (
                  <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={`Colour ${c}`} onClick={() => setColor(c)} className={`cp-dot ${color === c ? 'on' : ''}`} style={{ background: c }}>
                    {color === c ? '✓' : ''}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="hp-label">Time for each move</div>
              <div className="mt-1 grid grid-cols-4 gap-2" role="radiogroup" aria-label="Seconds per move">
                {TURN_PRESETS.map((s) => (
                  <button key={s} role="radio" aria-checked={seconds === s} className={`btn !px-1 ${seconds === s ? 'btn-primary' : 'btn-outline'}`} onClick={() => setSeconds(s)}>{s}s</button>
                ))}
              </div>
            </div>
          </div>
        </details>

        <p className="mt-5 text-[13px] text-white/60">New to it? The <a className="underline" href="/learn">60-second tutorial</a> covers the rules.</p>
      </div>
      <div className="hp-bar">
        <div className="mx-auto flex w-full max-w-md items-center gap-3 px-4">
          <button className="pop-cta yellow flex-1" disabled={!connected || busy} onClick={create}>
            {busy ? <Spinner /> : 'Create the room'}
          </button>
        </div>
      </div>
    </div>
  );
}
