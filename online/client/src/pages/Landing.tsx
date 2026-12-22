import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import { WhatsNew } from '../components/WhatsNew';
import { SupportButton } from '../components/SupportButton';
import { haptic, hapticPulse } from '../lib/haptics';
import { unlockBooth } from '../lib/secret';
import { ComfortButton } from '../components/Comfort';
import { levelFromXp } from '@sy/shared';
import { useAccount } from '../lib/account';
import { FrameRing, HatMark } from '../components/Unlockables';
import { Icon } from '../components/icons';
import { useGame } from '../socket';
import { ROOM_CODE_LENGTH } from '@sy/shared';

/** The home screen: the supplied "chase begins" design, wired to the real game. */
export default function Landing() {
  const nav = useNavigate();
  const { session, setSession } = useGame();
  const [code, setCode] = useState('');
  const [help, setHelp] = useState(false);
  // A different handful of cut-outs from the sticker sheet each visit, scattered above the picture on wide screens.
  const [deskStickers] = useState(() => {
    const pool = ['magnifier', 'polaroid', 'note', 'envelope', 'fingerprint', 'sign', 'steps', 'q-yellow', 'q-cream', 'roundel', 'map', 'taxi', 'bus', 'tape'];
    const spots = [{ x: 2, y: 4 }, { x: 22, y: 30 }, { x: 40, y: 0 }, { x: 8, y: 110 }, { x: 31, y: 120 }];
    return pool.sort(() => Math.random() - 0.5).slice(0, spots.length).map((f, i) => ({ f, ...spots[i], w: 90 + Math.round(Math.random() * 50), r: Math.round(Math.random() * 28 - 14) }));
  });
  const boothTaps = useRef({ n: 0, t: 0 });
  // Five quick taps on the red telephone box open the crew room.
  const tapBooth = () => {
    const b = boothTaps.current;
    b.n += 1;
    hapticPulse(b.n / 5);
    window.clearTimeout(b.t);
    b.t = window.setTimeout(() => (b.n = 0), 1800);
    if (b.n >= 5) {
      b.n = 0;
      unlockBooth();
      nav('/crew?found=1');
    }
  };
  const [joinOpen, setJoinOpen] = useState(false);
  const [note, setNote] = useState('');
  // A saved seat is only offered while its room still exists on the server (it survives restarts, sleep and crashes).
  const [saved, setSaved] = useState<{ name: string; phase: string; players: number } | null>(null);

  useEffect(() => {
    if (!session) return setSaved(null);
    let alive = true;
    fetch(`/api/rooms/${session.code}`)
      .then((r) => r.json())
      .then((j) => {
        if (!alive) return;
        if (j.ok) setSaved({ name: j.name, phase: j.phase, players: j.players });
        else {
          setSaved(null);
          setSession(null);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.code]);

  const join = () => {
    const c = code.trim().toUpperCase();
    if (c.length !== ROOM_CODE_LENGTH) {
      setNote('Enter the room code from your invite');
      window.setTimeout(() => setNote(''), 2300);
      return;
    }
    nav(`/join/${c}`);
  };

  return (
    <div className="lp">
      <WhatsNew />
      <div className="lp-wrap">
        <header className="lp-top">
          <div className="lp-logo" aria-label="Caughtya">
            <span>CAUGHT</span>
            <b>YA</b>
          </div>
          <div className="flex-1" />
          <button className="lp-icon" aria-label="Help" onClick={() => setHelp(true)}>
            ?
          </button>
          <ComfortButton />
        </header>

        <div className="lp-desk-stickers" aria-hidden>
          {deskStickers.map((s, i) => (
            <img key={s.f} src={`/art/s/${s.f}.webp`} alt="" draggable={false} style={{ left: `${s.x}%`, top: `${s.y}px`, width: s.w, transform: `rotate(${s.r}deg)`, animationDelay: `${-i * 1.3}s` }} />
          ))}
        </div>

        <section className="lp-hero">
          <motion.div className="lp-art" initial={{ opacity: 0, y: 24, rotate: -1.5 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ type: 'spring', stiffness: 120, damping: 18 }}>
            <img src="/art/hero.webp" alt="A detective, Big Ben and the London Eye" draggable={false} />
            <span className="lp-chip">CAUGHTYA / 024</span>
            <span className="lp-seen">LAST SEEN: UNKNOWN</span>
          </motion.div>

          <div className="lp-copy">
            <div className="lp-kicker">
              <i /> Case file 024 · The chase begins
            </div>
            <div className="lp-titlebox">
              <img className="lp-crown" src="/art/crown.webp" alt="" draggable={false} />
              <h1>
                CAUGHT
                <span>YA.</span>
              </h1>
              <img className="lp-booth" src="/art/booth.webp" alt="" draggable={false} role="button" aria-label="Red telephone box" onClick={tapBooth} />
            </div>
            <p className="lp-lede">
              No board? No problem. Play with friends anywhere, each on their own phone or laptop. <strong>Hunt Mr. X</strong> across London before his travel log runs out.
            </p>
            <div className="lp-device">
              <span>
                <Icon name="tv" size={22} /> <Icon name="expand" size={16} /> <Icon name="phone" size={22} />
              </span>
              <p>Start a room, send your friends the link, and play together from anywhere.</p>
            </div>

            <div className="lp-cta">
              <Link to="/host" className="lp-btn lp-btn-main">
                <Icon name="users" size={24} /> Start a Game <span aria-hidden>→</span>
              </Link>
              <button className="lp-btn lp-btn-alt" aria-expanded={joinOpen} onClick={() => setJoinOpen((o) => !o)}>
                <Icon name="qr" size={24} /> Join a Game <span aria-hidden>→</span>
              </button>
            </div>

            <AnimatePresence initial={false}>
              {joinOpen && (
                <motion.form
                  key="join"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="lp-join"
                  onSubmit={(e) => {
                    e.preventDefault();
                    join();
                  }}
                >
                  <div className="lp-join-row">
                    <input id="roomCode" autoFocus maxLength={ROOM_CODE_LENGTH} placeholder="ROOM CODE" autoComplete="off" autoCapitalize="characters" aria-label="Room code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
                    <button type="submit">Join</button>
                  </div>
                  <small>Or just open your friend's invite link.</small>
                </motion.form>
              )}
            </AnimatePresence>

            {session && saved && (
              <Link to={session.kind === 'player' ? '/play' : `/watch/${session.code}`} className="lp-resume">
                <span className="lp-resume-ico">
                  <Icon name="mask" size={30} />
                </span>
                <span className="lp-resume-text">
                  <small>Continue where you left off</small>
                  <b>{saved.name}</b>
                  <em>
                    {saved.phase === 'lobby' ? 'In the lobby' : saved.phase === 'paused' ? 'Paused' : saved.phase === 'finished' ? 'Finished' : 'Game in progress'} · {saved.players} player{saved.players === 1 ? '' : 's'}
                  </em>
                </span>
                <span className="lp-resume-go">
                  <Icon name="play" size={22} />
                </span>
              </Link>
            )}
          </div>
        </section>

        <section className="lp-video" aria-label="Watch the trailer">
          <LaunchVideo />
        </section>

        <section className="lp-rewards" aria-label="Level up as you play">
          <div className="lp-rw-copy">
            <h2>Every game levels you up</h2>
            <p>Earn frames, hats and titles that nobody can buy. Some take one night. Some take a year.</p>
          </div>
          <div className="lp-rw-shelf" aria-hidden>
            {['frame_aurora', 'frame_inferno', 'frame_galaxy', 'frame_glitch', 'frame_phantom'].map((f, i) => (
              <span key={f} style={{ animationDelay: `${-i * 0.7}s` }}>
                <FrameRing frame={f} size={64}>
                  <HatMark hat={['hat_crown', 'hat_fedora', 'hat_tophat', 'hat_deerstalker', 'hat_royal'][i]} size={36} />
                </FrameRing>
              </span>
            ))}
          </div>
        </section>

        <section className="lp-more">
          <Link to="/quick" className="lp-row">
            <Icon name="users" size={22} />
            <span><b>Play now</b><small>Join a public game</small></span>
          </Link>
          <Link to="/daily" className="lp-row">
            <Icon name="history" size={22} />
            <span><b>Daily case</b><small>Hunt or escape the computer, one go a day</small></span>
          </Link>
          <Link to="/learn" className="lp-row">
            <Icon name="detective" size={22} />
            <span><b>Learn</b><small>Practise against the computer</small></span>
          </Link>
          <PlayerCardLink />
        </section>

        <p className="lp-thanks">Caughtya is free to play. If it made your night, you can say thanks.</p>
        <SupportButton />

        <footer className="lp-foot">
          <span>
            Caughtya · <Link to="/about">About</Link> · <a href="/privacy">Privacy &amp; cookies</a> · <a href="/terms">Terms</a> · <a href="/safety">Safety</a> · <a href="/support">Support</a>
          </span>
        </footer>
      </div>


      {help && (
        <div className="lp-modal-bg" onClick={(e) => e.target === e.currentTarget && setHelp(false)}>
          <div className="lp-modal" role="dialog" aria-modal aria-label="How to play">
            <h2>How to play</h2>
            <ol>
              <li>One player is <b>Mr. X</b> and moves in secret across London.</li>
              <li>Everyone else is a <b>detective</b>. Work together, share tickets and close in.</li>
              <li>Mr. X shows himself on set rounds. Land on his station to catch him.</li>
              <li>To play: one person starts a room and sends the link. Friends open it and join.</li>
            </ol>
            <div className="lp-modal-row">
              <button className="lp-btn lp-btn-main" onClick={() => setHelp(false)}>Got it</button>
              <button className="lp-btn lp-btn-alt" onClick={() => nav('/learn')}>Practice game</button>
            </div>
          </div>
        </div>
      )}
      {note && <div className="toast show">{note}</div>}
    </div>
  );
}

/** The way in to the player's own card: their level when signed in, an invitation when not. */
function PlayerCardLink() {
  const { account, loading } = useAccount();
  if (loading) return null;
  return (
    <Link to="/account" className="lp-row">
      {account ? (
        <>
          <FrameRing frame={account.loadout.frame} size={30}>
            <HatMark hat={account.loadout.hat} size={18} />
          </FrameRing>
          <span><b>{account.display}</b><small>Level {levelFromXp(account.xp)} · your player card</small></span>
        </>
      ) : (
        <>
          <Icon name="hat" size={22} />
          <span><b>Make a player card</b><small>Levels, unlocks and public rooms</small></span>
        </>
      )}
    </Link>
  );
}

/**
 * The trailer, cut to fit the screen: the upright version on phones held upright, the wide captioned version everywhere
 * else. It starts by itself, silent, once it scrolls into view (so nothing downloads for people who never get there),
 * and a big button in the corner turns the sound on.
 */
const YT_WIDE = 'xnCVvc0nNdo';
const YT_TALL = 'm7-VTRCt6I0';

/** The trailer, played from YouTube so the site does not carry a 50 MB file. Starts muted when it scrolls into view. */
function LaunchVideo() {
  const wrap = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [seen, setSeen] = useState(false);
  const [muted, setMuted] = useState(true);
  const q = '(max-width: 700px) and (orientation: portrait)';
  const [tall, setTall] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setTall(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  const cmd = (func: string) => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args: [] }), '*');
  useEffect(() => {
    const el = wrap.current;
    if (!el || typeof IntersectionObserver === 'undefined') return setSeen(true);
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) setSeen(true);
      cmd(e.isIntersecting ? 'playVideo' : 'pauseVideo');
    }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const toggle = () => {
    haptic('tap');
    cmd(muted ? 'unMute' : 'mute');
    if (muted) cmd('playVideo');
    setMuted((m) => !m);
  };
  const id = tall ? YT_TALL : YT_WIDE;
  const src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}&playsinline=1&controls=0&disablekb=1&fs=0&iv_load_policy=3&rel=0&modestbranding=1&enablejsapi=1&origin=${encodeURIComponent(typeof location !== 'undefined' ? location.origin : '')}`;
  return (
    <div ref={wrap} className={`lp-vid${tall ? ' tall' : ''}`}>
      {seen ? (
        <iframe ref={frame} key={id} src={src} title="Caughtya trailer" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" loading="lazy" />
      ) : (
        <img src="/video/launch.jpg" alt="Caughtya trailer" loading="lazy" />
      )}
      <button type="button" className="lp-vid-mute" aria-label={muted ? 'Turn the sound on' : 'Turn the sound off'} aria-pressed={!muted} onClick={toggle}>
        <Icon name={muted ? 'soundOff' : 'sound'} size={22} />
      </button>
    </div>
  );
}
