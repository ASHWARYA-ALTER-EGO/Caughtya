import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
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
      <div className="lp-wrap">
        <header className="lp-top">
          <div className="lp-logo" aria-label="Caughtya">
            <span>CAUGHT</span>
            <b>YA</b>
          </div>
          <div className="lp-live">
            <i /> Play online · London · Hidden movement
          </div>
          <button className="lp-icon" aria-label="Help" onClick={() => setHelp(true)}>
            ?
          </button>
          <ComfortButton />
        </header>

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
              <img className="lp-booth" src="/art/booth.webp" alt="" draggable={false} />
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

        <section className="lp-tiles" aria-label="Game features">
          {[
            ['users', '2 – 12 Players', 'One team, one fugitive'],
            ['locate', 'London Map', 'A real city, your playground'],
            ['eye', 'Hidden Movement', 'Outthink, outrun and catch'],
            ['map', 'Classic & Illustrated', 'Choose your board'],
          ].map(([ic, t, d]) => (
            <div key={t} className="lp-tile">
              <Icon name={ic as 'users'} size={28} />
              <b>{t}</b>
              <small>{d}</small>
            </div>
          ))}
        </section>

        <section className="lp-more">
          <Link to="/quick" className="lp-row">
            <Icon name="users" size={22} /> Quick play: join players from anywhere
          </Link>
          <Link to="/learn" className="lp-row">
            <Icon name="detective" size={22} /> Learn to play: practise against the computer
          </Link>
          <PlayerCardLink />
        </section>

        <div className="lp-skyline" aria-hidden>
          <img src="/art/skyline.webp" alt="" draggable={false} />
        </div>

        <footer className="lp-foot">
          <span>
            Caughtya · <a href="/privacy">Privacy &amp; cookies</a> · <a href="/terms">Terms</a> · <a href="/safety">Safety</a> · <a href="/support">Support</a>
          </span>
        </footer>
      </div>

      <nav className="lp-nav" aria-label="Main">
        <Link to="/" className="on">
          <Icon name="map" size={22} />
          Home
        </Link>
        <Link to="/quick">
          <Icon name="eye" size={22} />
          Discover
        </Link>
        <Link to="/host">
          <Icon name="double" size={22} />
          Create
        </Link>
        <Link to="/account">
          <Icon name="hat" size={22} />
          Profile
        </Link>
      </nav>

      {help && (
        <div className="modal-backdrop show" onClick={(e) => e.target === e.currentTarget && setHelp(false)}>
          <div className="modal" role="dialog" aria-modal aria-label="How to play">
            <h2>How to play</h2>
            <p>One player becomes Mr. X and moves in secret. Detectives share tickets and routes and try to land on his station before the final reveal.</p>
            <p>One person starts a room and shares the invite link. Everyone opens the link, picks a name and joins. New to it? Try the practice game first.</p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button onClick={() => setHelp(false)}>Got it</button>
              <button onClick={() => nav('/learn')}>Practice game</button>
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
          {account.display} · Level {levelFromXp(account.xp)}
        </>
      ) : (
        <>
          <Icon name="hat" size={24} /> Make a player card: levels, unlocks and public rooms
        </>
      )}
    </Link>
  );
}
