import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { activeMap, AVATARS, PLAYER_COLORS } from '@sy/shared';
import { Spinner } from '../components/ui';
import { PopBackdrop } from '../components/Pop';
import { Turnstile, captchaRequired } from '../components/Turnstile';
import { emitAck, useGame } from '../socket';
import { loadProfile, saveProfile } from '../lib/profile';
import { useAccount } from '../lib/account';
import { FrameRing, HatMark } from '../components/Unlockables';
import { haptic } from '../lib/haptics';
import { sfx } from '../lib/sound';

interface OpenRoom {
  code: string;
  name: string;
  players: number;
  max: number;
}

/** Public rooms: see who is waiting anywhere in the world, and drop into one. */
export default function Quick() {
  const nav = useNavigate();
  const { setSession, connected, toast } = useGame();
  const { account, loading, token } = useAccount();
  const saved = useMemo(loadProfile, []);
  const [name, setName] = useState(saved?.name ?? '');
  const avatar = saved?.avatar ?? AVATARS[Math.floor(Math.random() * AVATARS.length)];
  const color = saved?.color ?? PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)];
  const [captcha, setCaptcha] = useState('');
  const [busy, setBusy] = useState('');
  const [rooms, setRooms] = useState<OpenRoom[] | null>(null);

  // The player's card name is the one strangers see, so there is no second nickname to invent.
  useEffect(() => {
    if (account && !name) setName(account.display);
  }, [account, name]);

  const refresh = useCallback(async () => {
    try {
      const j = (await (await fetch('/api/public-rooms')).json()) as { rooms?: OpenRoom[] };
      setRooms(Array.isArray(j.rooms) ? j.rooms : []);
    } catch {
      setRooms([]);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const t = setInterval(() => void refresh(), 5000); // the list goes stale fast when rooms fill up
    return () => clearInterval(t);
  }, [refresh]);

  const go = async (code?: string) => {
    if (busy || !name.trim()) return;
    setBusy(code ?? 'any');
    const r = await emitAck('quick:play', { name, avatar, color, captcha, accountToken: token, code });
    setBusy('');
    if (!r.ok) {
      haptic('error');
      void refresh();
      return toast('error', r.error);
    }
    sfx.join();
    haptic('success');
    saveProfile({ name, avatar, color });
    setSession({ kind: 'player', code: String(r.code), playerId: String(r.playerId), token: String(r.token), name });
    try {
      localStorage.setItem('sy.map', activeMap);
    } catch {
      /* ignore */
    }
    nav('/play', { replace: true });
  };

  if (loading)
    return (
      <div className="pop pop-page grid min-h-dvh place-items-center">
        <Spinner />
      </div>
    );

  if (!account) return <NeedsCard />;

  return (
    <div className="pop pop-page">
      <PopBackdrop />
      <div className="pop-content mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 py-6">
        <Link to="/" className="text-sm font-extrabold uppercase text-white/90 underline">
          Back
        </Link>
        <h1 className="display mt-3 text-4xl text-white" style={{ textShadow: '4px 4px 0 var(--pop-pink)' }}>
          Public rooms
        </h1>
        <p className="mt-2 text-sm font-semibold text-white/90">Games anyone can join, anywhere in the world. Pick one that is waiting, or start your own and let others find you.</p>

        <div className="panel mt-4 flex items-center gap-3 p-3">
          <FrameRing frame={account.loadout.frame} size={44}>
            <HatMark hat={account.loadout.hat} size={26} />
          </FrameRing>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-black uppercase">{account.display}</p>
            <p className="text-xs font-bold text-slate">Level {account.level} · you join as this player</p>
          </div>
          <Link to="/account" className="shrink-0 text-xs font-extrabold uppercase underline">
            Change
          </Link>
        </div>

        <div className="mt-4 flex items-center justify-between">
          <h2 className="eyebrow text-white/90">{rooms === null ? 'Looking…' : rooms.length ? `${rooms.length} waiting` : 'Nobody waiting'}</h2>
          <button className="text-xs font-extrabold uppercase text-white/90 underline" onClick={() => void refresh()}>
            Refresh
          </button>
        </div>

        <div className="mt-2 min-h-[120px] space-y-2">
          <AnimatePresence mode="popLayout">
            {rooms === null && (
              <motion.div key="load" className="grid h-24 place-items-center">
                <Spinner />
              </motion.div>
            )}
            {rooms?.length === 0 && (
              <motion.p key="none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="panel p-4 text-sm font-semibold">
                No open games at the moment. Start one below and the next person along joins you. It is usually a short wait in the evening.
              </motion.p>
            )}
            {rooms?.map((r, i) => (
              <motion.button
                key={r.code}
                layout
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 320, damping: 26, delay: Math.min(i * 0.04, 0.25) }}
                whileTap={{ scale: 0.97 }}
                disabled={!!busy || !connected}
                onClick={() => void go(r.code)}
                aria-label={`Join ${r.name}, ${r.players} of ${r.max} seats taken`}
                className="panel flex w-full items-center gap-3 p-3 text-left disabled:opacity-60"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center border-[3px] border-black bg-[#ffd600] font-mono text-sm font-black">{r.players}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-black uppercase">{r.name}</span>
                  <span className="block text-xs font-bold text-slate">
                    {r.players} of {r.max} seats taken · waiting to start
                  </span>
                </span>
                <span className="shrink-0 text-xs font-extrabold uppercase underline">{busy === r.code ? <Spinner /> : 'Join'}</span>
              </motion.button>
            ))}
          </AnimatePresence>
        </div>

        <div className="panel mt-4 p-4">
          <label className="eyebrow block" htmlFor="q-name">
            The name others see
          </label>
          <input id="q-name" className="input mt-1 text-lg" value={name} maxLength={24} placeholder="Inspector" onChange={(e) => setName(e.target.value)} autoComplete="nickname" />
          <p className="mt-2 text-xs font-semibold text-slate">Chat is off in public rooms unless the host turns it on. Be kind: there are children playing.</p>
          <Turnstile onToken={setCaptcha} />
        </div>

        <button className="pop-cta yellow mt-4 w-full justify-center" disabled={!connected || !!busy || !name.trim() || (captchaRequired && !captcha)} onClick={() => void go()}>
          {busy === 'any' ? <Spinner /> : rooms?.length ? 'Put me in the fullest game' : 'Start a public game'}
        </button>
        <Link to="/host" className="mt-3 text-center text-xs font-extrabold uppercase text-white/90 underline">
          Rather play with friends only? Make a private room
        </Link>
      </div>
    </div>
  );
}

/** Public rooms need an account, so this explains why rather than just refusing. */
function NeedsCard() {
  return (
    <div className="pop pop-page">
      <PopBackdrop />
      <div className="pop-content mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-6">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 24 }} className="panel p-6">
          <div className="text-4xl" aria-hidden>
            🎩
          </div>
          <h1 className="display mt-2 text-3xl">Public rooms need a player card</h1>
          <p className="mt-3 text-sm font-semibold leading-relaxed">
            It takes about twenty seconds: a username and a password, no email address and nothing to confirm. It keeps public games friendly, because somebody being unpleasant cannot simply come back under a new nickname.
          </p>
          <p className="mt-3 text-sm font-semibold leading-relaxed">You also get a level, a record of your games and things to unlock as you play.</p>
          <Link to="/account" className="pop-cta yellow mt-5 w-full justify-center">
            Make my player card
          </Link>
          <Link to="/host" className="btn btn-outline mt-3 w-full justify-center">
            Play with friends instead, no card needed
          </Link>
        </motion.div>
      </div>
    </div>
  );
}
