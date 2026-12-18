import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ROOM_CODE_LENGTH } from '@sy/shared';
import { hapticPulse } from '../lib/haptics';
import { unlockBooth } from '../lib/secret';
import { useSiteInfo } from '../lib/siteInfo';
import { useQuickStart } from '../lib/quickstart';
import { NightMap } from '../components/NightMap';
import { Turnstile } from '../components/Turnstile';
import { useGame } from '../socket';

const PHASE: Record<string, string> = { lobby: 'in the lobby', paused: 'paused', finished: 'finished' };

/** The home page: the night map from the trailer, one sentence, and one tap into a game. */
export default function Landing() {
  const nav = useNavigate();
  const { session, setSession } = useGame();
  const { playNow, playWithFriends, busy, connected, onCaptcha } = useQuickStart();
  const { supportUrl } = useSiteInfo();
  const [code, setCode] = useState('');
  const [note, setNote] = useState('');
  const [playing, setPlaying] = useState(0);
  // A saved seat is only offered while its room still exists on the server.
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

  // Real people in public games right now. Computer players are never counted, and nothing shows at zero.
  useEffect(() => {
    fetch('/api/public-rooms')
      .then((r) => r.json())
      .then((j: { rooms?: Array<{ players: number }> }) => setPlaying((j.rooms ?? []).reduce((n, r) => n + (r.players || 0), 0)))
      .catch(() => {});
  }, []);

  // Five quick taps on Mr. X's last known station open the crew room.
  const taps = useRef({ n: 0, t: 0 });
  const tapRing = () => {
    const b = taps.current;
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

  const join = (e: React.FormEvent) => {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (c.length !== ROOM_CODE_LENGTH) {
      setNote(`Room codes have ${ROOM_CODE_LENGTH} letters`);
      window.setTimeout(() => setNote(''), 2300);
      return;
    }
    nav(`/join/${c}`);
  };

  return (
    <div className="home">
      <section className="home-hero" aria-labelledby="home-title">
        <NightMap onRingTap={tapRing} />
        <div className="home-scrim" aria-hidden />
        <div className="home-copy">
          <p className="home-brand">Caughtya</p>
          <h1 id="home-title" className="display">
            One of you is Mr.&nbsp;X
          </h1>
          <p className="home-lede">Hide across London or hunt him down together, each on your own phone.</p>

          <div className="home-actions">
            <button type="button" className="home-play" disabled={!connected || !!busy} onClick={() => void playNow()}>
              {busy === 'public' ? <span className="busy-ring" aria-hidden /> : null}
              Play now
            </button>
            <button type="button" className="home-friends" disabled={!connected || !!busy} onClick={() => void playWithFriends()}>
              {busy === 'private' ? <span className="busy-ring" aria-hidden /> : null}
              Play with friends
            </button>
          </div>
          <Turnstile quiet onToken={onCaptcha} />

          <form className="home-code" onSubmit={join}>
            <label htmlFor="roomCode">Have a code?</label>
            <input
              id="roomCode"
              maxLength={ROOM_CODE_LENGTH}
              placeholder="ABC123"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            />
            <button type="submit">Join</button>
          </form>

          <p className="home-note">
            No sign-up. You play as a guest and can save your progress after.
            {playing > 0 && (
              <>
                {' '}
                <Link to="/quick">
                  {playing} {playing === 1 ? 'person is' : 'people are'} in public games now.
                </Link>
              </>
            )}
          </p>

          {session && saved && (
            <Link to={session.kind === 'player' ? '/play' : `/watch/${session.code}`} className="home-resume">
              Back to <b>{saved.name}</b>, {PHASE[saved.phase] ?? 'game on'} with {saved.players} {saved.players === 1 ? 'player' : 'players'}
            </Link>
          )}
        </div>
      </section>

      <section className="home-trailer" aria-labelledby="trailer-title">
        <div className="home-trailer-text">
          <h2 id="trailer-title" className="display">
            A chase in fifty seconds
          </h2>
          <p>Mr. X moves in secret by taxi, bus and Underground. Every few rounds he has to show himself, and the detectives close in.</p>
          <Link to="/learn" className="home-link">
            Practise against the computer first
          </Link>
        </div>
        <video className="home-video" controls preload="none" playsInline poster="/v2/trailer-poster.webp">
          <source src="/v2/trailer.mp4" type="video/mp4" />
        </video>
      </section>

      <section className="home-how" aria-labelledby="how-title">
        <h2 id="how-title" className="display">
          How a game goes
        </h2>
        <ol>
          <li>
            <b>One player is Mr. X.</b> Only Mr. X sees where he is.
          </li>
          <li>
            <b>Everyone else is a detective.</b> You share tickets and plan together.
          </li>
          <li>
            <b>Land on his station to catch him.</b> He wins if he stays free for 24 rounds.
          </li>
        </ol>
      </section>

      <footer className="home-foot">
        <Link to="/about">About</Link>
        <a href="/privacy">Privacy and cookies</a>
        <a href="/terms">Terms</a>
        <a href="/safety">Safety</a>
        {supportUrl ? (
          <a href={supportUrl} target="_blank" rel="noopener noreferrer">
            Buy me a coffee
          </a>
        ) : (
          <Link to="/support">Support the game</Link>
        )}
      </footer>

      {note && (
        <div className="toast" role="status">
          {note}
        </div>
      )}
    </div>
  );
}
