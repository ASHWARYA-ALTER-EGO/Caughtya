import { useEffect, useState } from 'react';
import { useGame } from '../socket';

export interface SavedRoom {
  name: string;
  phase: string;
  players: number;
}

/** A saved seat is only offered while its room still exists on the server (it survives restarts, sleep and crashes). */
export function useSavedRoom() {
  const { session, setSession } = useGame();
  const [saved, setSaved] = useState<SavedRoom | null>(null);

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

  const where = session ? (session.kind === 'host' ? `/tv/${session.code}` : session.kind === 'player' ? '/play' : `/watch/${session.code}`) : '/';
  return { session, saved, where };
}
