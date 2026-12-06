import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { board, TWISTS, type ClientView, type PlayerPublic, type TwistKind } from '@sy/shared';
import { emitAuthed } from '../socket';
import { rememberPhoto, savedPhoto, squareSelfie } from '../lib/photo';
import { haptic } from '../lib/haptics';
import { Avatar, Icon, type IconName } from './icons';

// ------------------------------------------------------------------ selfie badge
/** Sends the badge this phone remembers when the player has none in this room yet. */
export function useAutoPhoto(me: PlayerPublic | undefined) {
  const sent = useRef(false);
  useEffect(() => {
    if (!me || me.photo || sent.current) return;
    const p = savedPhoto();
    if (!p) return;
    sent.current = true;
    void emitAuthed('player:photo', { data: p });
  }, [me?.id, me?.photo]);
}

export function SelfieButton({ me }: { me: PlayerPublic }) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setErr('');
    try {
      const data = await squareSelfie(file);
      setPreview(data);
      const r = await emitAuthed('player:photo', { data });
      if (!r.ok) throw new Error(r.error);
      rememberPhoto(data);
      haptic('success');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
      setTimeout(() => setPreview(null), 1600);
      for (const i of [camera.current, gallery.current]) if (i) i.value = '';
    }
  };
  const remove = async () => {
    rememberPhoto(null);
    await emitAuthed('player:photo', { data: null });
  };
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="selfie-box">
      <input ref={camera} type="file" accept="image/*" capture="user" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
      <input ref={gallery} type="file" accept="image/*" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
      <div className="selfie-title">Your player picture</div>
      <AnimatePresence>
        {preview && (
          <motion.img key="pv" src={preview} alt="" className="selfie-preview" initial={{ scale: 0.3, rotate: -20, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 16 }} />
        )}
      </AnimatePresence>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" className="btn btn-primary !min-h-[48px]" disabled={busy} onClick={() => camera.current?.click()}>
          <Icon name="camera" /> {busy ? 'Saving…' : 'Take a selfie'}
        </button>
        <button type="button" className="btn btn-outline !min-h-[48px]" disabled={busy} onClick={() => gallery.current?.click()}>
          <Icon name="map" /> From my photos
        </button>
        {me.photo && (
          <button type="button" className="btn btn-outline !min-h-[48px]" onClick={() => void remove()}>
            Use my icon
          </button>
        )}
      </div>
      <p className="max-w-xs text-xs font-semibold text-slate">{err || 'Your picture becomes your moving pin on the map and your slice on the wheel.'}</p>
    </motion.div>
  );
}

// ------------------------------------------------------------------ squad name
export function SquadName({ view }: { view: ClientView }) {
  const [name, setName] = useState(view.room.squadName);
  const [saved, setSaved] = useState(false);
  useEffect(() => setName(view.room.squadName), [view.room.squadName]);
  const ideas = ['The Bakers', 'Fog Hounds', 'Night Owls', 'Tea Squad', 'Grey Cells'];
  const save = async (n: string) => {
    const r = await emitAuthed('player:squad', { name: n });
    if (r.ok) {
      setSaved(true);
      haptic('select');
      setTimeout(() => setSaved(false), 1500);
    }
  };
  return (
    <div className="mt-5 w-full max-w-sm border-[3px] border-[#11100f] bg-[#fff9ed] p-3 text-left text-[#11100f] shadow-[4px_4px_0_#11100f]">
      <div className="text-xs font-black uppercase tracking-widest">Name your squad</div>
      <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void save(name); }}>
        <input className="input !min-h-[48px] flex-1" maxLength={30} value={name} placeholder="The Bakers" onChange={(e) => setName(e.target.value)} />
        <button className="btn btn-primary !min-h-[48px]" type="submit">{saved ? <Icon name="check" /> : 'Save'}</button>
      </form>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {ideas.map((i) => (
          <button key={i} type="button" className="chip !text-xs" onClick={() => { setName(i); void save(i); }}>
            {i}
          </button>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ twist badge
export function TwistBadge({ kind, big = false }: { kind: TwistKind; big?: boolean }) {
  const t = TWISTS[kind];
  return (
    <motion.div initial={{ scale: 0.6, rotate: -6, opacity: 0 }} animate={{ scale: 1, rotate: -2, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 16 }} className={`twist-badge ${big ? 'is-big' : ''}`}>
      <span className="twist-icon"><Icon name={t.icon as IconName} size={big ? 34 : 18} /></span>
      <span className="min-w-0">
        <b>Twist: {t.title}</b>
        <small>{t.text}</small>
      </span>
    </motion.div>
  );
}

/** Pops a big twist card for a few seconds whenever a new twist starts. */
export function TwistFlash({ twist }: { twist: { round: number; kind: TwistKind } | null }) {
  const [show, setShow] = useState<{ round: number; kind: TwistKind } | null>(null);
  const seen = useRef<string>('');
  useEffect(() => {
    const key = twist ? `${twist.round}:${twist.kind}` : '';
    if (!twist || key === seen.current) return;
    seen.current = key;
    setShow(twist);
    const t = setTimeout(() => setShow(null), 5200);
    return () => clearTimeout(t);
  }, [twist?.round, twist?.kind]);
  return (
    <AnimatePresence>
      {show && (
        <motion.div key={show.round} className="twist-flash" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShow(null)}>
          <motion.div initial={{ y: 60, scale: 0.7, rotate: -8 }} animate={{ y: 0, scale: 1, rotate: -3 }} exit={{ y: -40, scale: 0.8, opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 15 }} className="twist-card">
            <div className="twist-kicker">Round {show.round} twist!</div>
            <div className="twist-icon-big"><Icon name={TWISTS[show.kind].icon as IconName} size={64} /></div>
            <h2>{TWISTS[show.kind].title}</h2>
            <p>{TWISTS[show.kind].text}</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ------------------------------------------------------------------ phone screensaver
const SCENES = ['hat', 'feet', 'search', 'clock'] as const;
type Scene = (typeof SCENES)[number];

/** One-device mode: the phones rest while the TV plays every turn. A new scene every so often. */
export function Screensaver({ me, where }: { me?: PlayerPublic; where?: string }) {
  const [scene, setScene] = useState<Scene>(() => SCENES[Math.floor(Math.random() * SCENES.length)]);
  useEffect(() => {
    const t = setInterval(() => setScene((s) => {
      const others = SCENES.filter((x) => x !== s);
      return others[Math.floor(Math.random() * others.length)];
    }), 16000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="saver" role="status" aria-label="This game is played on the TV">
      <AnimatePresence mode="wait">
        <motion.div key={scene} className="saver-scene" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.8 }}>
          {scene === 'hat' && (
            <div className="saver-bounce">
              {me ? <Avatar id={me.avatar} photo={me.photo} size={96} tone="brass" /> : <Icon name="hat" size={96} />}
            </div>
          )}
          {scene === 'feet' && (
            <div className="saver-feet">
              {Array.from({ length: 12 }, (_, i) => (
                <span key={i} style={{ left: `${8 + i * 7}%`, top: `${70 - Math.sin(i / 1.6) * 30}%`, animationDelay: `${i * 0.45}s`, rotate: `${i % 2 ? 12 : -12}deg` }} />
              ))}
            </div>
          )}
          {scene === 'search' && (
            <div className="saver-search">
              <div className="saver-city" />
              <div className="saver-lens"><Icon name="magnifier" size={120} /></div>
            </div>
          )}
          {scene === 'clock' && <SaverClock />}
        </motion.div>
      </AnimatePresence>
      <div className="saver-note">
        <b>{where ? `Playing on ${where}'s phone` : 'Playing on the TV'}</b>
        <span>One device only is on. {where ? `Wait for ${where}'s phone to come to you on your turn.` : 'Watch the TV and pass it round on your turn.'}</span>
      </div>
    </div>
  );
}

function SaverClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="saver-clock">
      <div className="saver-time">{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
      <div className="saver-sub">Mr. X is out there somewhere…</div>
    </div>
  );
}

// ------------------------------------------------------------------ Mr. X decoy
/** Mr. X picks where a "witness" claims to have seen him. Suggests stations a little way off, so it looks believable. */
export function DecoyPicker({ myStation, blocked, zone, onPlant, compact = false }: { myStation: number; blocked: number[]; zone: number[] | null; onPlant: (station: number) => Promise<boolean>; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const ideas = (() => {
    const near = new Set<number>();
    for (const a of board.neighbours(myStation)) for (const b of board.neighbours(a.to)) near.add(b.to);
    return [...near].filter((s) => s !== myStation && !blocked.includes(s) && (!zone || zone.includes(s)) && !board.neighbours(myStation).some((n) => n.to === s)).slice(0, 6);
  })();
  const plant = async (s: number) => {
    setBusy(true);
    const ok = await onPlant(s);
    setBusy(false);
    if (ok) {
      setOpen(false);
      haptic('success');
    }
  };
  if (!open)
    return (
      <button type="button" className={`decoy-btn ${compact ? 'is-compact' : ''}`} onClick={() => { haptic('select'); setOpen(true); }}>
        <Icon name="mask" size={22} />
        <span className="leading-tight">
          <b>Plant a decoy</b>
          <small>Once a game: a fake sighting</small>
        </span>
      </button>
    );
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="decoy-box">
      <div className="text-sm font-extrabold">Where should the witness "see" you?</div>
      <p className="text-xs text-slate">After your move the table hears: Mr. X was seen there. Nobody knows it is a trick.</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {ideas.map((s) => (
          <button key={s} type="button" disabled={busy} className="decoy-chip" onClick={() => void plant(s)}>
            {s}
          </button>
        ))}
      </div>
      <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); const n = Number(value); if (Number.isInteger(n) && n > 0) void plant(n); }}>
        <input className="input !min-h-[44px] w-24" inputMode="numeric" placeholder="Station" value={value} onChange={(e) => setValue(e.target.value.replace(/\D/g, '').slice(0, 3))} />
        <button className="btn btn-primary !min-h-[44px]" disabled={busy || !value}>Plant</button>
        <button type="button" className="btn btn-outline !min-h-[44px]" onClick={() => setOpen(false)}>Cancel</button>
      </form>
    </motion.div>
  );
}
