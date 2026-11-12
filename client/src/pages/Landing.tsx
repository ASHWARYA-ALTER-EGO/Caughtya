import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '../components/icons';
import { Logo } from '../components/ui';
import { useGame } from '../socket';

export default function Landing() {
  const nav = useNavigate();
  const { session } = useGame();
  const [code, setCode] = useState('');

  return (
    <div className="flex min-h-full flex-col items-center justify-center px-5 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-forest text-brass">
            <Icon name="mrx" size={26} />
          </span>
          <Logo size="lg" />
        </div>
        <p className="text-slate">One screen on the television, one phone per player. Hunt Mr. X across London before his travel log runs out.</p>

        <div className="mt-8 grid gap-3">
          <Link to="/host" className="btn btn-primary text-base">
            <Icon name="tv" /> Host a game on this screen
          </Link>
          <form
            className="panel p-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (code.trim().length >= 4) nav(`/join/${code.trim().toUpperCase()}`);
            }}
          >
            <label className="eyebrow">Join with a room code</label>
            <div className="mt-2 flex gap-2">
              <input className="input display text-center text-2xl uppercase tracking-[0.35em]" maxLength={4} placeholder="ABCD" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoCapitalize="characters" autoCorrect="off" />
              <button className="btn btn-brass shrink-0" disabled={code.trim().length < 4}>
                <Icon name="phone" /> Join
              </button>
            </div>
          </form>
          {session && (
            <Link to={session.kind === 'host' ? `/tv/${session.code}` : session.kind === 'player' ? '/play' : `/watch/${session.code}`} className="btn btn-outline">
              Return to room {session.code}
            </Link>
          )}
        </div>
        <p className="mt-10 text-xs text-slate">Ravensburger rules: hidden movement, ticket economy, scheduled reveals and double moves. Server-authoritative: phones never receive Mr. X's position.</p>
      </div>
    </div>
  );
}
