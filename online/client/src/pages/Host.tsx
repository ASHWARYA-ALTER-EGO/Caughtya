import { motion } from 'framer-motion';
import { haptic } from '../lib/haptics';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { activeMap, AVATARS, MAP_OPTIONS, PLAYER_COLORS, defaultRules, setActiveMap, type MapId } from '@sy/shared';
import { pickerAvatars } from '../lib/secret';
import { Icon } from '../components/icons';
import { Spinner } from '../components/ui';
import { ComfortButton } from '../components/Comfort';
import { emitAck, useGame } from '../socket';
import { useAccount } from '../lib/account';
import { FogBackdrop } from '../components/FogBackdrop';
import { loadProfile, saveProfile } from '../lib/profile';
import { Turnstile, captchaRequired } from '../components/Turnstile';

const TURN_PRESETS = [30, 45, 60, 90];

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
  const [mapId, setMapId] = useState<MapId>(activeMap);
  const [seconds, setSeconds] = useState(45);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [isPublic, setIsPublic] = useState(false);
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
    const base = defaultRules();
    const timer = { ...base.timer, detectiveSeconds: seconds, mrxSeconds: seconds, doubleMoveSeconds: seconds };
    const r = await emitAck('online:create', { roomName: title.trim() || `${name.trim()}'s game`, name, avatar, color, mapId, rules: { timer }, isPublic, captcha, accountToken });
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
    // The board is drawn once at startup, so a different map needs a full page load.
    if (mapId !== activeMap) setActiveMap(mapId);
    nav('/play', { replace: true });
  };

  return (
    <div className="pop pop-page">
      <FogBackdrop />
      <div className="fixed right-3 top-3 z-20">
        <ComfortButton />
      </div>
      <div className="pop-content mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 py-6">
        <button type="button" className="back-chip" onClick={() => nav('/')} aria-label="Back to home">
          <span aria-hidden>&#8249;</span> Home
        </button>
        <img src="/pop/logo.png" alt="Caughtya" className="h-20 w-auto self-start" draggable={false} />
        <h1 className="display mt-4 text-4xl text-white" style={{ textShadow: '4px 4px 0 var(--pop-pink)' }}>
          Start a game
        </h1>
        <p className="mt-2 text-sm font-semibold text-white/90">You get a link to send your friends. Everyone plays on their own phone or laptop.</p>

        <div className="panel mt-5 p-5">
          <label className="eyebrow block">Your name</label>
          <input className={`input mt-1 text-lg${tried && !name.trim() ? ' invalid' : ''}`} value={name} maxLength={24} placeholder="Inspector" onChange={(e) => setName(e.target.value)} autoComplete="nickname" aria-invalid={tried && !name.trim()} />
          {tried && !name.trim() && <p className="field-err" role="alert">Enter your name to continue.</p>}

          <label className="eyebrow mt-4 block" htmlFor="room-title">Room name</label>
          <div className="mt-1 flex gap-2">
            <input id="room-title" className="input min-w-0 flex-1" value={title} maxLength={32} onChange={(e) => setTitle(e.target.value)} />
            <button type="button" className="btn btn-outline shrink-0 !px-4" onClick={surprise} aria-label="Surprise me with a new name, timer, badge and colour">
              Surprise me
            </button>
          </div>

          <label className="eyebrow mt-4 block">Badge</label>
          <div className="mt-1 grid grid-cols-6 gap-1.5">
            {pickerAvatars().map((a) => (
              <button key={a} type="button" onClick={() => setAvatar(a)} aria-pressed={avatar === a} aria-label={a} className={`flex h-11 items-center justify-center border-[3px] border-[#11100f] ${avatar === a ? 'bg-[#ffe500] shadow-[3px_3px_0_#11100f]' : 'bg-[#fffaf0]'}`}>
                <Icon name={a} size={22} />
              </button>
            ))}
          </div>

          <label className="eyebrow mt-4 block">Your colour</label>
          <div className="mt-1 flex flex-wrap gap-2" role="radiogroup" aria-label="Your colour">
            {PLAYER_COLORS.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={`Colour ${c}`} onClick={() => setColor(c)} className={`cp-dot ${color === c ? 'on' : ''}`} style={{ background: c }}>
                {color === c ? '✓' : ''}
              </button>
            ))}
          </div>

          <label className="eyebrow mt-4 block">Time for each move</label>
          <div className="mt-1 grid grid-cols-4 gap-2" role="radiogroup" aria-label="Seconds per move">
            {TURN_PRESETS.map((s) => (
              <button key={s} role="radio" aria-checked={seconds === s} className={`btn !px-1 ${seconds === s ? 'btn-primary' : 'btn-outline'}`} onClick={() => setSeconds(s)}>
                {s}s
              </button>
            ))}
          </div>

          <label className="eyebrow mt-4 block">Map</label>
          <div className="mt-1 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Map">
            {MAP_OPTIONS.map((m) => (
              <button key={m.id} role="radio" aria-checked={mapId === m.id} className={`btn !px-2 text-sm ${mapId === m.id ? 'btn-primary' : 'btn-outline'}`} onClick={() => setMapId(m.id)}>
                {m.label}
              </button>
            ))}
          </div>

          <label className="eyebrow mt-4 block">Who can join?</label>
          <div className="mt-1 grid gap-2" role="radiogroup" aria-label="Who can join">
            {([
              [false, 'Private', 'Only people with your link or code', 'Safe for family and friends'],
              [true, 'Public', 'Listed in Quick play for anyone', 'Meet new players, chat off at first'],
            ] as const).map(([pub, t, d, d2]) => (
              <motion.button key={t} role="radio" aria-checked={isPublic === pub} whileTap={{ scale: 0.98 }} onClick={() => setIsPublic(pub)} className={`rounded-2xl border-2 p-3 text-left transition ${isPublic === pub ? 'border-[var(--lc-gold,#f2c230)] bg-[#f2c23018]' : 'border-line bg-black/10'}`}>
                <span className="flex items-center justify-between"><b className="display text-xl">{t}</b><span className={`h-4 w-4 rounded-full border-2 ${isPublic === pub ? 'border-[var(--lc-gold,#f2c230)] bg-[var(--lc-gold,#f2c230)]' : 'border-slate'}`} /></span>
                <span className="block text-sm">{d}</span>
                <span className="block text-xs text-slate">{d2}</span>
              </motion.button>
            ))}
          </div>
          {isPublic && <p className="mt-2 text-xs font-semibold text-slate">Strangers can join. Chat is on, with rude words blocked.</p>}
          {isPublic && !account && (
            <p className="mt-2 text-xs font-semibold text-slate">
              Guests can play, but wins, levels and unlocks are not saved. <a href="/account" className="underline">Make a player card</a> to keep them.
            </p>
          )}
          {isPublic && <Turnstile onToken={setCaptcha} />}
        </div>

        <div className="mt-6 flex items-center gap-3">
          <button className="btn btn-outline" onClick={() => nav('/')}>
            Back
          </button>
          <button className="pop-cta yellow flex-1" disabled={!connected || busy} onClick={create}>
            {busy ? <Spinner /> : 'Create the room'}
          </button>
        </div>
        <p className="mt-3 text-xs font-semibold text-white/80">
          Not sure how it works? Try the <a className="underline" href="/learn">60-second tutorial</a> first.
        </p>
      </div>
    </div>
  );
}
