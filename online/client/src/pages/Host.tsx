import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useQuickStart } from '../lib/quickstart';

/**
 * "Play with friends" in one tap: this opens a private room straight away and takes you into its lobby,
 * where the link, the map, the move time and who can join are all changed. Old links to /host still work.
 */
export default function Host() {
  const { playWithFriends, connected, busy } = useQuickStart();
  const started = useRef(false);
  useEffect(() => {
    if (!connected || started.current) return;
    started.current = true;
    void playWithFriends();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected]);

  return (
    <main className="opening">
      <div>
        <span className="busy-ring" aria-hidden />
        <h1 className="display mt-5">Opening your room</h1>
        <p className="mt-2">{connected ? 'You get a link to send your friends.' : 'Connecting to the game server.'}</p>
        {!busy && started.current && (
          <p className="mt-6">
            <button type="button" className="btn btn-outline" onClick={() => void playWithFriends()}>
              Try again
            </button>{' '}
            <Link to="/" className="btn btn-outline">
              Home
            </Link>
          </p>
        )}
      </div>
    </main>
  );
}
