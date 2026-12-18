import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { activeMap, AVATARS, MAP_OPTIONS, PLAYER_COLORS } from '@sy/shared';
import { Spinner } from '../components/ui';
import { FogBackdrop } from '../components/FogBackdrop';
import { Turnstile, captchaRequired } from '../components/Turnstile';
import { Avatar, Icon } from '../components/icons';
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
  faces?: Array<{ avatar: string; color?: string }>;
  map?: string;
  age?: number;
}

const mapLabel = (id?: string) => MAP_OPTIONS.find((m) => m.id === id)?.label ?? 'London';
const since = (m?: number) => (m === undefined ? '' : m < 1 ? 'just opened' : m === 1 ? 'open for 1 min' : `open for ${m} min`);

/** The public lobby: see who is waiting anywhere in the world, and drop into a game in one tap. */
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
    const t = setInterval(() => {
      if (!document.hidden) void refresh(); // the list goes stale fast, but a hidden tab need not ask
    }, 5000);
    return () => clearInterval(t);
  }, [refresh]);

  const go = async (code?: string) => {
    if (busy || !name.trim()) return;
    haptic('confirm');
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
      <div className="pl grid min-h-dvh place-items-center">
        <span className="busy-ring" style={{ width: 40, height: 40 }} aria-label="Loading" />
      </div>
    );

  if (!account) return <NeedsCard />;

  const waiting = rooms?.reduce((n, r) => n + r.players, 0) ?? 0;

  return (
    <div className="pl">
      <FogBackdrop />
      <div className="pl-in">
        <button type="button" className="back-chip" onClick={() => nav('/')} aria-label="Back to home">
          <span aria-hidden>&#8249;</span> Home
        </button>

        <header className="pl-head">
          <h1 className="display">Public lobby</h1>
          <p>Strangers, friendly faces, one chase. Jump into a game that is waiting, or open one and let the world find you.</p>
          <div className="pl-stats" aria-live="polite">
            <span className="pl-live" aria-hidden />
            {rooms === null ? 'Looking for games…' : rooms.length ? `${rooms.length} ${rooms.length === 1 ? 'game' : 'games'} open · ${waiting} waiting` : 'No open games right now'}
            <button type="button" onClick={() => { haptic('tick'); void refresh(); }} aria-label="Refresh the list">
              <Icon name="restart" size={16} />
            </button>
          </div>
        </header>

        <section className="pl-me" aria-label="You">
          <FrameRing frame={account.loadout.frame} size={52}>
            <HatMark hat={account.loadout.hat} size={30} />
          </FrameRing>
          <div className="min-w-0 flex-1">
            <b className="block truncate">{account.display}</b>
            <small>Level {account.level} · this is the name others see</small>
          </div>
          <Link to="/account">Change</Link>
        </section>

        <button className="pl-quick" disabled={!connected || !!busy || !name.trim() || (captchaRequired && !captcha)} onClick={() => void go()}>
          {busy === 'any' ? <span className="busy-ring" /> : <Icon name="play" size={22} />}
          <span>
            <b>{rooms?.length ? 'Quick match' : 'Open a public game'}</b>
            <small>{rooms?.length ? 'Straight into the fullest game' : 'The next person along joins you'}</small>
          </span>
        </button>
        <Turnstile onToken={setCaptcha} />

        <div className="pl-list">
          <AnimatePresence mode="popLayout" initial={false}>
            {rooms === null && (
              <motion.div key="sk" className="pl-skel" exit={{ opacity: 0 }}>
                <i /><i /><i />
              </motion.div>
            )}
            {rooms?.length === 0 && (
              <motion.div key="none" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="pl-empty">
                <img src="/art/s/taxi.webp" alt="" draggable={false} />
                <b>It is quiet in the lobby</b>
                <span>Open a game and your room shows up here for everyone. Evenings are usually busy.</span>
              </motion.div>
            )}
            {rooms?.map((r, i) => (
              <motion.button
                key={r.code}
                layout
                initial={{ opacity: 0, y: 16, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 340, damping: 28, delay: Math.min(i * 0.05, 0.25) }}
                whileTap={{ scale: 0.97 }}
                disabled={!!busy || !connected}
                onClick={() => void go(r.code)}
                aria-label={`Join ${r.name}, ${r.players} of ${r.max} seats taken`}
                className="pl-room"
              >
                <span className="pl-faces" aria-hidden>
                  {(r.faces ?? []).slice(0, 4).map((f, k) => (
                    <span key={k} className="pl-face" style={{ borderColor: f.color ?? '#f2c230', zIndex: 5 - k }}>
                      <Avatar id={f.avatar} size={30} tone="dark" />
                    </span>
                  ))}
                  {r.players > 4 && <span className="pl-face more">+{r.players - 4}</span>}
                </span>
                <span className="pl-info">
                  <b>{r.name}</b>
                  <small>
                    {mapLabel(r.map)} map{r.age !== undefined ? ` · ${since(r.age)}` : ''}
                  </small>
                  <span className="pl-seats" aria-hidden>
                    {Array.from({ length: r.max }, (_, k) => (
                      <i key={k} className={k < r.players ? 'on' : ''} />
                    ))}
                  </span>
                </span>
                <span className="pl-join">{busy === r.code ? <span className="busy-ring" /> : <>Join <span aria-hidden>→</span></>}</span>
              </motion.button>
            ))}
          </AnimatePresence>
        </div>

        <p className="pl-note">Chat is off in public rooms unless the host turns it on. Be kind: there are children playing.</p>
        <Link to="/host" className="pl-alt">Rather play with friends only? Make a private room</Link>
      </div>
    </div>
  );
}

/** Public rooms need an account, so this explains why rather than just refusing. */
function NeedsCard() {
  const nav = useNavigate();
  return (
    <div className="pl">
      <FogBackdrop />
      <div className="pl-in" style={{ justifyContent: 'center', minHeight: '100dvh' }}>
        <button type="button" className="back-chip" onClick={() => nav('/')} aria-label="Back to home">
          <span aria-hidden>&#8249;</span> Home
        </button>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 24 }} className="pl-need">
          <img src="/art/s/sign.webp" alt="" draggable={false} />
          <h1 className="display">Public rooms need a player card</h1>
          <p>It takes about twenty seconds: a username and a password, no email address and nothing to confirm. It keeps public games friendly, because somebody being unpleasant cannot simply come back under a new nickname.</p>
          <p>You also get a level, a record of your games, friends and things to unlock as you play.</p>
          <Link to="/account" className="btn btn-primary mt-2 w-full">Make my player card</Link>
          <Link to="/host" className="btn btn-outline mt-2 w-full">Play with friends instead, no card needed</Link>
        </motion.div>
      </div>
    </div>
  );
}
