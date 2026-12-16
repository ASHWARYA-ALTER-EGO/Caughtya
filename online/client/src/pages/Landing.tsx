import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ComfortButton } from '../components/Comfort';
import { levelFromXp } from '@sy/shared';
import { useAccount } from '../lib/account';
import { FrameRing, HatMark } from '../components/Unlockables';
import { Icon } from '../components/icons';
import { useGame } from '../socket';
import { ROOM_CODE_LENGTH } from '@sy/shared';
import { SITE_NAME } from '../lib/config';

/** The home screen: the supplied "chase begins" design, wired to the real game. */
export default function Landing() {
  const nav = useNavigate();
  const { session, setSession } = useGame();
  const [code, setCode] = useState('');
  const [help, setHelp] = useState(false);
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
    <div className="pl">
      <div className="page">
        <header className="topbar">
          <div className="brand">
            Online Scotland <span>Yard</span>
          </div>
          <div className="top-right">
            <div className="live">
              <i />
              Play online · London · Hidden movement
            </div>
            <button className="icon-btn" aria-label="Help" onClick={() => setHelp(true)}>
              ?
            </button>
            <ComfortButton />
          </div>
        </header>

        <main>
          <section className="hero">
            <div className="copy">
              <div className="kicker">Case file 024 · The chase begins</div>
              <h1>
                Scotland<span className="yard">Yard.</span>
              </h1>
              <div className="slashed" />
              <p className="tagline">
                No board? No problem. Play with friends anywhere, each on their own phone or laptop. <strong>Hunt Mr. X</strong> across London before his travel log runs out.
              </p>
              <div className="device-note">
                <span className="device-icons">
                  <Icon name="tv" size={24} /> <Icon name="expand" size={18} /> <Icon name="phone" size={24} />
                </span>
                <span className="device-divider" />
                <span>Start a room, send your friends the link, and play together from anywhere.</span>
              </div>

              {session && saved && (
                <Link to={session.kind === 'player' ? '/play' : `/watch/${session.code}`} className="join-panel resume">
                  <div className="panel-head">
                    <span className="panel-label">Continue where you left off</span>
                    <span className="panel-hint">Room {session.code}</span>
                  </div>
                  <div className="resume-row">
                    <b>{saved.name}</b>
                    <span>
                      {saved.phase === 'lobby' ? 'in the lobby' : saved.phase === 'paused' ? 'paused' : saved.phase === 'finished' ? 'finished' : 'game in progress'} · {saved.players} player{saved.players === 1 ? '' : 's'}
                    </span>
                    <Icon name="play" size={22} />
                  </div>
                </Link>
              )}

              <div className="actions" style={saved ? { marginTop: 17 } : undefined}>
                <Link to="/host" className="action primary">
                  <Icon name="users" size={26} /> Start a game <Icon name="expand" size={20} />
                </Link>
                <button
                  className="action secondary"
                  onClick={() => {
                    const el = document.getElementById('roomCode') as HTMLInputElement | null;
                    el?.focus();
                    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }}
                >
                  <Icon name="qr" size={26} /> Join a game <Icon name="expand" size={20} />
                </button>
                <Link to="/quick" className="action secondary" style={{ gridColumn: '1 / -1', minHeight: 54 }}>
                  <Icon name="users" size={24} /> Quick play: join players from anywhere
                </Link>
                <Link to="/learn" className="action secondary" style={{ gridColumn: '1 / -1', minHeight: 54 }}>
                  <Icon name="detective" size={24} /> Learn to play: practice against the computer
                </Link>
                <PlayerCardLink />
              </div>


              <div className="join-panel" id="joinPanel">
                <div className="panel-head">
                  <label className="panel-label" htmlFor="roomCode">
                    Join with a room code
                  </label>
                  <span className="panel-hint">Or just open your friend's link</span>
                </div>
                <form
                  className="join-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    join();
                  }}
                >
                  <input id="roomCode" maxLength={ROOM_CODE_LENGTH} placeholder="ROOM CODE" autoComplete="off" autoCapitalize="characters" aria-label="Room code" value={code} onChange={(e) => setCode(e.target.value.replace(/[^a-z0-9]/gi, '').toUpperCase())} />
                  <button type="submit">Join</button>
                </form>
              </div>
            </div>

            <div className="art-wrap" aria-label="Detective and London case artwork">
              <div className="art-card">
                <div className="art-yellow" />
                <img className="art-sky" alt="London skyline with Big Ben and the London Eye" src="/pop/intro-sky.jpg" draggable={false} />
                <img className="art-detective" alt="Noir detective examining a city map with a magnifying glass" src="/pop/intro-detective.jpg" draggable={false} />
                <div className="art-index">SCOTLAND YARD / 024</div>
                <div className="art-stamp">
                  Wanted
                  <br />
                  Mr. X
                </div>
                <div className="art-side-note">LAST SEEN: UNKNOWN</div>
                <div className="art-frame" />
              </div>
            </div>
          </section>

          <section className="features" aria-label="Game features">
            <div className="feature">
              <span className="feature-icon">
                <Icon name="users" size={28} />
              </span>
              <div>
                <b>2–12 Players</b>
                <small>One team. One fugitive.</small>
              </div>
            </div>
            <div className="feature">
              <span className="feature-icon">
                <Icon name="taxi" size={28} />
              </span>
              <div>
                <b>Taxi · Bus · Underground</b>
                <small>Ferry routes included</small>
              </div>
            </div>
            <div className="feature">
              <span className="feature-icon">
                <Icon name="locate" size={28} />
              </span>
              <div>
                <b>200 Stations</b>
                <small>Plan every move</small>
              </div>
            </div>
            <div className="feature">
              <span className="feature-icon">
                <Icon name="map" size={28} />
              </span>
              <div>
                <b>Classic &amp; Illustrated</b>
                <small>Choose your board</small>
              </div>
            </div>
          </section>
        </main>

        <footer>
          <span>Online Scotland Yard · <a href="/privacy" style={{ color: 'inherit' }}>Privacy &amp; cookies</a> · <a href="/terms" style={{ color: 'inherit' }}>Terms</a> · <a href="/safety" style={{ color: 'inherit' }}>Safety</a> · <a href="/support" style={{ color: 'inherit' }}>☕ Support</a></span>
          <span>Hidden movement · Ticket economy · Scheduled reveals</span>
        </footer>
      </div>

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
    <Link to="/account" className="action secondary" style={{ gridColumn: '1 / -1', minHeight: 54 }}>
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
