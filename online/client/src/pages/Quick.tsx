import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MAP_OPTIONS } from '@sy/shared';
import { FogBackdrop } from '../components/FogBackdrop';
import { Turnstile } from '../components/Turnstile';
import { Avatar } from '../components/icons';
import { useAccount } from '../lib/account';
import { currentProfile, useQuickStart } from '../lib/quickstart';
import { saveProfile } from '../lib/profile';
import { haptic } from '../lib/haptics';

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
const since = (m?: number) => (m === undefined ? '' : m < 1 ? ', just opened' : m === 1 ? ', open for a minute' : `, open for ${m} minutes`);

/** Public games: anyone can play, signed in or not. The counts are real people only. */
export default function Quick() {
  const { account } = useAccount();
  const { playNow, busy, connected, onCaptcha } = useQuickStart();
  const [rooms, setRooms] = useState<OpenRoom[] | null>(null);
  const [me, setMe] = useState(() => currentProfile());
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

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
      if (!document.hidden) void refresh();
    }, 5000);
    return () => clearInterval(t);
  }, [refresh]);

  const saveName = (e: React.FormEvent) => {
    e.preventDefault();
    const n = draft.trim().slice(0, 24);
    if (n) {
      const next = { ...me, name: n };
      saveProfile(next);
      setMe(next);
    }
    setEditing(false);
  };

  const waiting = rooms?.reduce((n, r) => n + r.players, 0) ?? 0;
  const name = account?.display ?? me.name;

  return (
    <main className="page">
      <FogBackdrop />
      <div className="page-in">
        <header className="page-head">
          <h1 className="display">Public games</h1>
          <p>Play with people from anywhere. Computer detectives keep a new game going until real players arrive.</p>
        </header>

        <div className="qp-grid">
          <aside className="qp-side">
            <button className="qp-go" disabled={!connected || !!busy} onClick={() => void playNow()}>
              {busy === 'public' && <span className="busy-ring" aria-hidden />}
              Play now
            </button>
            <Turnstile quiet onToken={onCaptcha} />
            {editing ? (
              <form className="qp-name" onSubmit={saveName}>
                <label htmlFor="qp-name" className="sr-only">
                  Your name
                </label>
                <input id="qp-name" className="input" autoFocus maxLength={24} value={draft} onChange={(e) => setDraft(e.target.value)} autoComplete="nickname" />
                <button type="submit" className="btn btn-outline">
                  Save
                </button>
              </form>
            ) : (
              <p className="qp-me">
                <span>
                  You play as <b>{name}</b>.
                </span>
                {account ? (
                  <Link to="/account">Change</Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(me.name);
                      setEditing(true);
                    }}
                  >
                    Change
                  </button>
                )}
              </p>
            )}
            <p className="qp-fine">
              Chat is off in public games unless the host turns it on. Want only friends? <Link to="/host">Open a private room</Link>.
            </p>
          </aside>

          <section aria-labelledby="qp-open">
            <div className="qp-list-head">
              <h2 id="qp-open" className="display">
                Open now
              </h2>
              <span aria-live="polite">
                {rooms === null ? 'Looking' : rooms.length ? `${waiting} ${waiting === 1 ? 'person' : 'people'} waiting` : ''}
              </span>
            </div>
            <div className="qp-list">
              {rooms === null && (
                <>
                  <div className="qp-skel" />
                  <div className="qp-skel" />
                </>
              )}
              {rooms?.length === 0 && (
                <div className="qp-empty">
                  <b>No public games are open right now.</b>
                  Tap Play now and yours opens here. Computer detectives sit in until people join.
                </div>
              )}
              {rooms?.map((r) => (
                <button
                  key={r.code}
                  type="button"
                  disabled={!!busy || !connected}
                  onClick={() => {
                    haptic('tick');
                    void playNow(r.code);
                  }}
                  aria-label={`Join ${r.name}, ${r.players} ${r.players === 1 ? 'person' : 'people'} waiting`}
                  className="qp-room"
                >
                  <span className="qp-faces" aria-hidden>
                    {(r.faces ?? []).slice(0, 4).map((f, k) => (
                      <span key={k} className="qp-face" style={{ zIndex: 5 - k, borderColor: f.color }}>
                        <Avatar id={f.avatar} size={26} tone="dark" />
                      </span>
                    ))}
                    {r.players > 4 && <span className="qp-face more">+{r.players - 4}</span>}
                  </span>
                  <span className="qp-info">
                    <b>{r.name}</b>
                    <small>
                      {r.players} {r.players === 1 ? 'person' : 'people'}, {mapLabel(r.map)} map{since(r.age)}
                    </small>
                  </span>
                  <span className="qp-join">{busy === r.code ? <span className="busy-ring" aria-hidden /> : 'Join'}</span>
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
