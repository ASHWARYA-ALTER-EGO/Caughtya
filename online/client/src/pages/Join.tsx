import { pickerAvatars } from '../lib/secret';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { activeMap, AVATARS, PLAYER_COLORS, ROOM_CODE_LENGTH, type MapId, type Role } from '@sy/shared';
import { Avatar, Icon } from '../components/icons';
import { HatIcon } from '../components/Hat';
import { Spinner } from '../components/ui';
import { PopBackdrop } from '../components/Pop';
import { emitAck, useGame } from '../socket';
import { useAccount } from '../lib/account';
import { haptic } from '../lib/haptics';
import { SoundAndVibration } from '../components/Comfort';
import { forgetProfile, loadProfile, saveProfile } from '../lib/profile';

export default function Join() {
  const { code: codeParam } = useParams();
  const nav = useNavigate();
  const { setSession, connected, toast, session } = useGame();
  // Sent so a signed-in player's level and outfit follow them into the room.
  const { token: accountToken, account } = useAccount();
  const [code, setCode] = useState((codeParam ?? '').toUpperCase());
  const saved = useMemo(loadProfile, []);
  const [name, setName] = useState(saved?.name ?? '');
  const [avatar, setAvatar] = useState<string>(saved?.avatar ?? AVATARS[Math.floor(Math.random() * AVATARS.length)]);
  const [color, setColor] = useState<string>(saved?.color ?? PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)]);
  const [role, setRole] = useState<Role | undefined>(saved?.role);
  // A returning friend sees a single "Join as ..." button; "Not you?" opens the full form.
  const [editing, setEditing] = useState(!saved);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  // A signed-in player never types their details again: the card supplies the name and the single "Join as" button shows.
  useEffect(() => {
    if (account && !name.trim()) {
      setName(account.display);
      setEditing(false);
    }
  }, [account, name]);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [roomInfo, setRoomInfo] = useState<{ name: string; players: number; phase: string; mapId?: MapId } | null>(null);

  useEffect(() => {
    if (code.length !== ROOM_CODE_LENGTH) return setRoomInfo(null);
    const ctl = new AbortController();
    fetch(`/api/rooms/${code}`, { signal: ctl.signal })
      .then((r) => r.json())
      .then((j) => setRoomInfo(j.ok ? j : null))
      .catch(() => {});
    return () => ctl.abort();
  }, [code]);

  const join = async () => {
    if (busy) return;
    if (code.length !== ROOM_CODE_LENGTH || !name.trim()) {
      setTried(true);
      haptic('error');
      return;
    }
    setBusy(true);
    const r = await emitAck('player:join', { code, name, avatar, color, accountToken, ...(session?.kind === 'player' && session.code === code ? { oldToken: session.token } : {}) });
    setBusy(false);
    if (!r.ok) return toast('error', r.error);
    saveProfile({ name, avatar, color, role });
    setSession({ kind: 'player', code, playerId: String(r.playerId), token: String(r.token), name });
    const wanted = roomInfo?.mapId;
    if (wanted && wanted !== activeMap) {
      try {
        localStorage.setItem('sy.map', wanted);
      } catch {
        /* storage blocked */
      }
      window.location.assign('/play');
      return;
    }
    nav('/play', { replace: true });
  };

  const returning = (!!saved || !!account) && !editing;
  const canNext1 = code.length === ROOM_CODE_LENGTH && name.trim().length > 0;
  const titles = ['Who are you?', 'Pick your look', 'Last thing'];
  return (
    <div className="pop pop-page">
      <PopBackdrop />
      <div className="pop-content mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 py-6">
        <button type="button" className="back-chip" onClick={() => nav('/')} aria-label="Back to home">
          <span aria-hidden>&#8249;</span> Home
        </button>
        <img src="/pop/logo.png" alt="Caughtya" className="h-20 w-auto self-start" draggable={false} />
        {roomInfo ? (
          <p className="mt-3 inline-block self-start border-[3px] border-[#11100f] bg-[#ffe500] px-3 py-1 text-sm font-extrabold uppercase shadow-[4px_4px_0_#11100f]">
            {roomInfo.name} · {roomInfo.players} player{roomInfo.players === 1 ? '' : 's'}
          </p>
        ) : (
          <p className="mt-3 text-sm font-semibold text-white/85">Enter the room code from your invite.</p>
        )}

        {returning ? (
          <div className="panel mt-5 p-5">
            <span className="pop-tag">Welcome back</span>
            <div className="mt-3 flex items-center gap-3">
              <span className="relative">
                <Avatar id={avatar} size={56} tone="brass" />
                <span className="absolute -bottom-2 -right-2"><HatIcon color={color} size={30} /></span>
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-2xl font-black">{name}</div>
                <button type="button" className="text-sm font-bold underline" onClick={() => { forgetProfile(); setEditing(true); }}>Not you?</button>
              </div>
            </div>
            <label className="eyebrow mt-4 block">Room code</label>
            <input className={`input display mt-1 text-center text-3xl uppercase tracking-[0.25em]${tried && code.length !== ROOM_CODE_LENGTH ? ' invalid' : ''}`} value={code} maxLength={ROOM_CODE_LENGTH} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} autoCapitalize="characters" autoCorrect="off" />
            {tried && code.length !== ROOM_CODE_LENGTH && <p className="field-err" role="alert">Enter the {ROOM_CODE_LENGTH}-character room code from your invite.</p>}
          </div>
        ) : (
          <div className="panel mt-5 p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="pop-tag">{titles[step - 1]}</span>
              <span className="font-mono text-xs font-bold">STEP {step} / 3</span>
            </div>
            <div className="mb-4 flex gap-1.5" aria-hidden>
              {[1, 2, 3].map((n) => (
                <span key={n} className="h-2 flex-1 border-2 border-[#11100f]" style={{ background: n <= step ? '#ffe500' : '#fffaf0' }} />
              ))}
            </div>

            {step === 1 && (
              <>
                <label className="eyebrow block">Room code (from your invite)</label>
                <input className={`input display mt-1 text-center text-4xl uppercase tracking-[0.25em]${tried && code.length !== ROOM_CODE_LENGTH ? ' invalid' : ''}`} value={code} maxLength={ROOM_CODE_LENGTH} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} autoCapitalize="characters" autoCorrect="off" />
            {tried && code.length !== ROOM_CODE_LENGTH && <p className="field-err" role="alert">Enter the {ROOM_CODE_LENGTH}-character room code from your invite.</p>}
                <label className="eyebrow mt-4 block">Your name</label>
                <input className={`input mt-1 text-lg${tried && !name.trim() ? ' invalid' : ''}`} value={name} maxLength={24} placeholder="Inspector" onChange={(e) => setName(e.target.value)} autoComplete="nickname" />
                {tried && !name.trim() && <p className="field-err" role="alert">Enter your name to continue.</p>}
              </>
            )}

            {step === 2 && (
              <>
                <label className="eyebrow block">Badge</label>
                <div className="mt-1 grid grid-cols-6 gap-1.5">
                  {pickerAvatars().map((a) => (
                    <button key={a} type="button" onClick={() => setAvatar(a)} aria-pressed={avatar === a} aria-label={a} className={`flex h-11 items-center justify-center border-[3px] border-[#11100f] ${avatar === a ? 'bg-[#ffe500] shadow-[3px_3px_0_#11100f]' : 'bg-[#fffaf0]'}`}>
                      <Icon name={a} size={22} />
                    </button>
                  ))}
                </div>
                <label className="eyebrow mt-4 block">Your hat colour</label>
                <div className="mt-1 flex flex-wrap gap-2" role="radiogroup" aria-label="Your colour">
                  {PLAYER_COLORS.map((c) => (
                    <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={`Colour ${c}`} onClick={() => setColor(c)} className={`flex h-12 w-12 items-center justify-center border-[3px] border-[#11100f] ${color === c ? 'bg-[#ffe500] shadow-[3px_3px_0_#11100f]' : 'bg-[#fffaf0]'}`}>
                      <HatIcon color={c} size={36} />
                    </button>
                  ))}
                </div>
              </>
            )}

            {step === 3 && (
              <>
                <label className="eyebrow block">Sound and vibration</label>
                <div className="mt-1"><SoundAndVibration /></div>
                <label className="eyebrow mt-4 block">Preferred role (the host decides)</label>
                <div className="mt-1 grid grid-cols-3 gap-2">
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
              </>
            )}
          </div>
        )}

        <div className="mt-6 flex items-center gap-3">
          {!returning && step > 1 && (
            <button className="btn btn-outline" onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3)}>Back</button>
          )}
          {returning || step === 3 ? (
            <button className="pop-cta yellow flex-1" disabled={!connected || busy} onClick={join}>
              {busy ? <Spinner /> : returning ? `Join as ${name}` : 'Join the chase'}
            </button>
          ) : (
            <button className="pop-cta yellow flex-1" onClick={() => {
                if (step === 1 && !canNext1) {
                  setTried(true);
                  haptic('error');
                  return;
                }
                setStep((s) => (s + 1) as 1 | 2 | 3);
              }}>
              Next
            </button>
          )}
        </div>
        {code.length === ROOM_CODE_LENGTH && (
          <button className="mt-3 w-full text-sm font-bold text-white underline" onClick={() => nav(`/watch/${code}`)}>
            Just want to watch? Spectate this game
          </button>
        )}
        {session?.kind === 'player' && session.code === code && (
          <button className="btn btn-outline mt-3 w-full" onClick={() => nav('/play')}>
            Resume as {session.name}
          </button>
        )}
      </div>
    </div>
  );
}
