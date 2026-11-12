import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AVATARS, type Role } from '@sy/shared';
import { Avatar, Icon } from '../components/icons';
import { Logo, Spinner } from '../components/ui';
import { emitAck, useGame } from '../socket';

export default function Join() {
  const { code: codeParam } = useParams();
  const nav = useNavigate();
  const { setSession, connected, toast, session } = useGame();
  const [code, setCode] = useState((codeParam ?? '').toUpperCase());
  const [name, setName] = useState(() => {
    try {
      return localStorage.getItem('sy.name') ?? '';
    } catch {
      return '';
    }
  });
  const [avatar, setAvatar] = useState<string>(AVATARS[Math.floor(Math.random() * AVATARS.length)]);
  const [role, setRole] = useState<Role | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [roomInfo, setRoomInfo] = useState<{ name: string; players: number; phase: string } | null>(null);

  useEffect(() => {
    if (code.length !== 4) return setRoomInfo(null);
    const ctl = new AbortController();
    fetch(`/api/rooms/${code}`, { signal: ctl.signal })
      .then((r) => r.json())
      .then((j) => setRoomInfo(j.ok ? j : null))
      .catch(() => {});
    return () => ctl.abort();
  }, [code]);

  const join = async () => {
    if (busy) return;
    setBusy(true);
    try {
      localStorage.setItem('sy.name', name);
    } catch {
      /* ignore */
    }
    const r = await emitAck('player:join', { code, name, avatar, requestedRole: role });
    setBusy(false);
    if (!r.ok) return toast('error', r.error);
    setSession({ kind: 'player', code, playerId: String(r.playerId), token: String(r.token), name });
    nav('/play', { replace: true });
  };

  return (
    <div className="flex min-h-full flex-col items-center px-5 py-8">
      <div className="w-full max-w-sm">
        <Logo />
        <h1 className="display magic-text mt-6 text-3xl">Take a seat</h1>
        {roomInfo ? (
          <p className="mt-1 text-sm text-ferry">
            Joining <b>{roomInfo.name}</b>, {roomInfo.players} player{roomInfo.players === 1 ? '' : 's'} so far
          </p>
        ) : (
          <p className="mt-1 text-sm text-slate">Enter the room code shown on the TV.</p>
        )}

        <label className="eyebrow mt-6 block">Room code</label>
        <input className="input display mt-2 text-center text-3xl uppercase tracking-[0.4em]" value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} autoCapitalize="characters" autoCorrect="off" />

        <label className="eyebrow mt-5 block">Your name</label>
        <input className="input mt-2" value={name} maxLength={24} placeholder="Inspector" onChange={(e) => setName(e.target.value)} autoComplete="nickname" />

        <label className="eyebrow mt-5 block">Badge</label>
        <div className="mt-2 grid grid-cols-8 gap-1.5">
          {AVATARS.map((a) => (
            <button key={a} type="button" onClick={() => setAvatar(a)} aria-pressed={avatar === a} aria-label={a} className={`flex h-10 items-center justify-center rounded-md border transition ${avatar === a ? 'border-brass bg-brass text-[#1a1407]' : 'border-line bg-night-3 text-ivory'}`}>
              <Icon name={a} size={20} />
            </button>
          ))}
        </div>

        <label className="eyebrow mt-5 block">Preferred role (host decides)</label>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {(
            [
              [undefined, 'Any', null],
              ['detective', 'Detective', 'detective'],
              ['mrx', 'Mr. X', 'mrx'],
            ] as Array<[Role | undefined, string, 'detective' | 'mrx' | null]>
          ).map(([r, label, icon]) => (
            <button key={label} type="button" onClick={() => setRole(r)} className={`btn ${role === r ? 'btn-primary' : 'btn-outline'} !px-2 text-sm`}>
              {icon && <Icon name={icon} size={16} />} {label}
            </button>
          ))}
        </div>

        <button className="btn btn-primary mt-7 w-full text-base" disabled={!connected || busy || code.length !== 4 || name.trim().length < 1} onClick={join}>
          {busy ? <Spinner /> : <><Avatar id={avatar} size={24} tone="brass" /> Join the chase</>}
        </button>
        {session?.kind === 'player' && session.code === code && (
          <button className="btn btn-outline mt-3 w-full" onClick={() => nav('/play')}>
            Resume as {session.name}
          </button>
        )}
      </div>
    </div>
  );
}
