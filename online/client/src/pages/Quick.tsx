import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { activeMap, AVATARS, PLAYER_COLORS } from '@sy/shared';
import { Spinner } from '../components/ui';
import { PopBackdrop } from '../components/Pop';
import { Turnstile, captchaRequired } from '../components/Turnstile';
import { emitAck, useGame } from '../socket';
import { loadProfile, saveProfile } from '../lib/profile';

/** Quick play: join a public room where strangers are waiting, or start one. */
export default function Quick() {
  const nav = useNavigate();
  const { setSession, connected, toast } = useGame();
  const saved = useMemo(loadProfile, []);
  const [name, setName] = useState(saved?.name ?? '');
  const avatar = saved?.avatar ?? AVATARS[Math.floor(Math.random() * AVATARS.length)];
  const color = saved?.color ?? PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)];
  const [captcha, setCaptcha] = useState('');
  const [busy, setBusy] = useState(false);
  const [rooms, setRooms] = useState<number | null>(null);
  useEffect(() => {
    fetch('/api/public-rooms')
      .then((r) => r.json())
      .then((j) => setRooms(Array.isArray(j.rooms) ? j.rooms.length : 0))
      .catch(() => {});
  }, []);

  const go = async () => {
    if (busy || !name.trim()) return;
    setBusy(true);
    const r = await emitAck('quick:play', { name, avatar, color, captcha });
    setBusy(false);
    if (!r.ok) return toast('error', r.error);
    saveProfile({ name, avatar, color });
    setSession({ kind: 'player', code: String(r.code), playerId: String(r.playerId), token: String(r.token), name });
    try {
      localStorage.setItem('sy.map', activeMap);
    } catch {
      /* ignore */
    }
    nav('/play', { replace: true });
  };

  return (
    <div className="pop pop-page">
      <PopBackdrop />
      <div className="pop-content mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 py-6">
        <img src="/pop/logo.png" alt="Online Scotland Yard" className="h-20 w-auto self-start" draggable={false} />
        <h1 className="display mt-4 text-4xl text-white" style={{ textShadow: '4px 4px 0 var(--pop-pink)' }}>
          Quick play
        </h1>
        <p className="mt-2 text-sm font-semibold text-white/90">Jump into a game with other players. You will be matched with whoever is waiting, or you start a room and others join you.</p>
        <div className="panel mt-5 p-5">
          <p className="mb-3 text-sm font-bold">{rooms === null ? 'Looking for open games…' : rooms > 0 ? `${rooms} open ${rooms === 1 ? 'game is' : 'games are'} waiting for players.` : 'No open games right now. You will start one.'}</p>
          <label className="eyebrow block">Your name</label>
          <input className="input mt-1 text-lg" value={name} maxLength={24} placeholder="Inspector" onChange={(e) => setName(e.target.value)} autoComplete="nickname" />
          <p className="mt-2 text-xs font-semibold text-slate">Use a nickname, not your real name. Chat is off in public rooms by default.</p>
          <Turnstile onToken={setCaptcha} />
        </div>
        <div className="mt-6 flex items-center gap-3">
          <button className="btn btn-outline" onClick={() => nav('/')}>
            Back
          </button>
          <button className="pop-cta yellow flex-1" disabled={!connected || busy || !name.trim() || (captchaRequired && !captcha)} onClick={go}>
            {busy ? <Spinner /> : 'Find a game'}
          </button>
        </div>
      </div>
    </div>
  );
}
