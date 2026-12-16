import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { activeMap, AVATARS, MAP_OPTIONS, PLAYER_COLORS, defaultRules, setActiveMap, type MapId } from '@sy/shared';
import { Icon } from '../components/icons';
import { HatIcon } from '../components/Hat';
import { Spinner } from '../components/ui';
import { PopBackdrop } from '../components/Pop';
import { ComfortButton } from '../components/Comfort';
import { emitAck, useGame } from '../socket';
import { useAccount } from '../lib/account';
import { loadProfile, saveProfile } from '../lib/profile';
import { Turnstile, captchaRequired } from '../components/Turnstile';

const TURN_PRESETS = [30, 45, 60, 90];

/** Online Scotland Yard: make a room and sit down in it. Friends join by link; there is no TV to set up. */
export default function Host() {
  const nav = useNavigate();
  const { setSession, connected, toast } = useGame();
  // Sent so a signed-in player's level and outfit follow them into the room.
  const { token: accountToken } = useAccount();
  const saved = useMemo(loadProfile, []);
  const [name, setName] = useState(saved?.name ?? '');
  const [avatar, setAvatar] = useState<string>(saved?.avatar ?? AVATARS[Math.floor(Math.random() * AVATARS.length)]);
  const [color, setColor] = useState<string>(saved?.color ?? PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)]);
  const [mapId, setMapId] = useState<MapId>(activeMap);
  const [seconds, setSeconds] = useState(45);
  const [busy, setBusy] = useState(false);
  const [isPublic, setIsPublic] = useState(false);
  const [captcha, setCaptcha] = useState('');

  const create = async () => {
    if (busy || !name.trim()) return;
    setBusy(true);
    const base = defaultRules();
    const timer = { ...base.timer, detectiveSeconds: seconds, mrxSeconds: seconds, doubleMoveSeconds: seconds };
    const r = await emitAck('online:create', { roomName: `${name.trim()}'s game`, name, avatar, color, mapId, rules: { timer }, isPublic, captcha, accountToken });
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
      <PopBackdrop />
      <div className="fixed right-3 top-3 z-20">
        <ComfortButton />
      </div>
      <div className="pop-content mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 py-6">
        <img src="/pop/logo.png" alt="Online Scotland Yard" className="h-20 w-auto self-start" draggable={false} />
        <h1 className="display mt-4 text-4xl text-white" style={{ textShadow: '4px 4px 0 var(--pop-pink)' }}>
          Start a game
        </h1>
        <p className="mt-2 text-sm font-semibold text-white/90">You get a link to send your friends. Everyone plays on their own phone or laptop.</p>

        <div className="panel mt-5 p-5">
          <label className="eyebrow block">Your name</label>
          <input className="input mt-1 text-lg" value={name} maxLength={24} placeholder="Inspector" onChange={(e) => setName(e.target.value)} autoComplete="nickname" />

          <label className="eyebrow mt-4 block">Badge</label>
          <div className="mt-1 grid grid-cols-6 gap-1.5">
            {AVATARS.map((a) => (
              <button key={a} type="button" onClick={() => setAvatar(a)} aria-pressed={avatar === a} aria-label={a} className={`flex h-11 items-center justify-center border-[3px] border-[#11100f] ${avatar === a ? 'bg-[#ffe500] shadow-[3px_3px_0_#11100f]' : 'bg-[#fffaf0]'}`}>
                <Icon name={a} size={22} />
              </button>
            ))}
          </div>

          <label className="eyebrow mt-4 block">Your hat colour</label>
          <div className="mt-1 flex flex-wrap gap-2" role="radiogroup" aria-label="Your colour">
            {PLAYER_COLORS.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={`Colour ${c}`} onClick={() => setColor(c)} className={`flex h-12 w-12 items-center justify-center border-[3px] border-[#11100f] ${color === c ? 'bg-[#ffe500] shadow-[3px_3px_0_#11100f]' : 'bg-[#fffaf0]'}`}>
                <HatIcon color={c} size={36} />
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
          <div className="mt-1 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Who can join">
            <button role="radio" aria-checked={!isPublic} className={`btn !px-2 text-sm ${!isPublic ? 'btn-primary' : 'btn-outline'}`} onClick={() => setIsPublic(false)}>Friends with the link</button>
            <button role="radio" aria-checked={isPublic} className={`btn !px-2 text-sm ${isPublic ? 'btn-primary' : 'btn-outline'}`} onClick={() => setIsPublic(true)}>Anyone (Quick play)</button>
          </div>
          {isPublic && <p className="mt-2 text-xs font-semibold text-slate">Strangers can join and chat starts switched off. You can turn it on later.</p>}
          {isPublic && <Turnstile onToken={setCaptcha} />}
        </div>

        <div className="mt-6 flex items-center gap-3">
          <button className="btn btn-outline" onClick={() => nav('/')}>
            Back
          </button>
          <button className="pop-cta yellow flex-1" disabled={!connected || busy || name.trim().length < 1 || (isPublic && captchaRequired && !captcha)} onClick={create}>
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
