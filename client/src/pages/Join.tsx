import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { activeMap, AVATARS, PLAYER_COLORS, setActiveMap, type MapId, type Role } from '@sy/shared';
import { Avatar, Icon } from '../components/icons';
import { HatIcon } from '../components/Hat';
import { Spinner } from '../components/ui';
import { Wordmark } from '../components/Scenery';
import { emitAck, useGame } from '../socket';
import { SoundAndVibration } from '../components/Comfort';
import { forgetProfile, loadProfile, saveProfile } from '../lib/profile';
import { CodeTiles, Footprints, StampBurst, Ticker } from '../components/Flare';
import { AnimatePresence, motion } from 'framer-motion';
import { haptic } from '../lib/haptics';
import '../styles/yard.css';
import '../styles/skin.css';

export default function Join() {
  const { code: codeParam } = useParams();
  const nav = useNavigate();
  const { setSession, connected, toast, session } = useGame();
  const [code, setCode] = useState((codeParam ?? '').toUpperCase());
  const saved = useMemo(loadProfile, []);
  const [name, setName] = useState(saved?.name ?? '');
  const [avatar, setAvatar] = useState<string>(saved?.avatar ?? AVATARS[Math.floor(Math.random() * AVATARS.length)]);
  const [color, setColor] = useState<string>(saved?.color ?? PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)]);
  const [role, setRole] = useState<Role | undefined>(saved?.role);
  // A returning friend sees a single "Join as ..." button; "Not you?" opens the full form.
  const [editing, setEditing] = useState(!saved);
  const [busy, setBusy] = useState(false);
  const [stamped, setStamped] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [roomInfo, setRoomInfo] = useState<{ name: string; players: number; phase: string; mapId?: MapId } | null>(null);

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
    const r = await emitAck('player:join', { code, name, avatar, color, requestedRole: role, ...(session?.kind === 'player' && session.code === code ? { oldToken: session.token } : {}) });
    setBusy(false);
    if (!r.ok) return toast('error', r.error);
    saveProfile({ name, avatar, color, role });
    // A rubber stamp thumps down before the game screen takes over.
    haptic('confirm');
    setStamped(true);
    await new Promise((res) => setTimeout(res, 850));
    setSession({ kind: 'player', code, playerId: String(r.playerId), token: String(r.token), name });
    const wanted = roomInfo?.mapId;
    if (wanted && wanted !== activeMap) {
      try {
        localStorage.setItem('sy.map', wanted);
      } catch {
        /* storage blocked */
      }
      setActiveMap(wanted);
    }
    nav('/play', { replace: true });
  };

  const returning = !!saved && !editing;
  const canNext1 = code.length === 4 && name.trim().length > 0;
  const titles = ['Who are you?', 'Pick your look', 'Last thing'];
  return (
    <div className="pop pop-page syk">
      <Ticker />
      <Footprints />
      <AnimatePresence>{stamped && <motion.div key="stamp" exit={{ opacity: 0 }}><StampBurst text="On the case!" sub={`Room ${code}`} /></motion.div>}</AnimatePresence>
      <div className="pop-content mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 py-8">
        <span className="syk-mark"><Wordmark /></span>
        <div className="syk-slash" aria-hidden="true" />
        <h1 className="page-title">{roomInfo ? 'Join ' + roomInfo.name : 'Join a game'}</h1>
        {roomInfo ? (
          <span className="sy-live-pill"><i aria-hidden />Room open · {roomInfo.players} player{roomInfo.players === 1 ? '' : 's'} in</span>
        ) : (
          <p className="page-lede">Enter the 4-letter code shown on the TV.</p>
        )}

        {returning ? (
          <div className="sy-pass" style={{ ['--hat' as string]: saved!.color }}>
            <div className="sy-pass-head"><span>Detective pass</span><i aria-hidden /></div>
            <div className="sy-pass-body">
              <span className="sy-photo">
                <Avatar id={saved!.avatar} size={64} tone="light" />
                <span className="sy-photo-hat"><HatIcon color={saved!.color} size={40} /></span>
              </span>
              <div className="min-w-0">
                <div className="eyebrow">Welcome back</div>
                <div className="sy-pass-name">{saved!.name}</div>
                <div className="sy-pass-meta">Case <b>{code || '----'}</b>{saved!.role ? <> · Wants <b>{saved!.role === 'mrx' ? 'Mr. X' : 'Detective'}</b></> : null}</div>
              </div>
            </div>
            <div className="px-4 pb-3">
              <div className="eyebrow">Room code on the TV</div>
              <CodeTiles value={code} onChange={setCode} />
            </div>
            <div className="sy-pass-foot">
              <span className="sy-barcode" aria-hidden />
              <button type="button" className="sy-notyou" onClick={() => { forgetProfile(); setEditing(true); }}>Not you?</button>
            </div>
          </div>
        ) : (
          <div className="panel mt-5 p-5">
            <div className="sy-steps" aria-label={`Step ${step} of 3`}>
              {[1, 2, 3].map((n) => (
                <span key={n} style={{ display: 'contents' }}>
                  {n > 1 && <em className={n <= step ? 'is-done' : ''} />}
                  <span className={n < step ? 'is-done' : n === step ? 'is-now' : ''}>{n < step ? '✓' : n}</span>
                </span>
              ))}
            </div>
            <span className="pop-tag">{titles[step - 1]}</span>
            <AnimatePresence mode="wait" initial={false}>
            <motion.div key={step} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }} className="mt-4">

            {step === 1 && (
              <>
                <div className="eyebrow">Room code, shown on the TV</div>
                <CodeTiles value={code} onChange={setCode} autoFocus={!codeParam} />
                <label className="eyebrow mt-4 block">Your name</label>
                <input className="input mt-1 !min-h-[54px] text-xl" value={name} maxLength={24} placeholder="Inspector" onChange={(e) => setName(e.target.value)} autoComplete="nickname" />
              </>
            )}

            {step === 2 && (
              <>
                <label className="eyebrow block">Badge</label>
                <div className="mt-1 grid grid-cols-6 gap-1.5">
                  {AVATARS.map((a) => (
                    <button key={a} type="button" onClick={() => setAvatar(a)} aria-pressed={avatar === a} aria-label={a} className="sy-pick h-12">
                      <Icon name={a} size={22} />
                    </button>
                  ))}
                </div>
                <label className="eyebrow mt-4 block">Your hat colour</label>
                <div className="mt-1 flex flex-wrap gap-2" role="radiogroup" aria-label="Your colour">
                  {PLAYER_COLORS.map((c) => (
                    <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={`Colour ${c}`} onClick={() => setColor(c)} className="sy-pick h-14 w-14">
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
                <label className="eyebrow mt-4 block">Role you would like (the host decides)</label>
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
            </motion.div>
            </AnimatePresence>
          </div>
        )}

        <div className="mt-7 flex items-center gap-3">
          {!returning && step > 1 && (
            <button className="btn " onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3)}>Back</button>
          )}
          {returning || step === 3 ? (
            <button className="pop-cta yellow flex-1" disabled={!connected || busy || code.length !== 4 || name.trim().length < 1} onClick={join}>
              {busy ? <Spinner /> : returning ? <><Icon name="detective" size={22} /> Join as {name}</> : <><Icon name="confirm" size={22} /> Join the game</>}
            </button>
          ) : (
            <button className="pop-cta yellow flex-1" disabled={step === 1 && !canNext1} onClick={() => setStep((s) => (s + 1) as 1 | 2 | 3)}>
              Next
            </button>
          )}
        </div>
        {session?.kind === 'player' && session.code === code && (
          <button className="btn mt-3 w-full " onClick={() => nav('/play')}>
            Resume as {session.name}
          </button>
        )}
      </div>
    </div>
  );
}
