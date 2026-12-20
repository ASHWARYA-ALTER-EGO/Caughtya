import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { board, defaultRules, juniorRules, TWISTS, type ClientView, type HostAction, type Rules, type TwistKind } from '@sy/shared';
import { haptic } from '../lib/haptics';
import { sfx } from '../lib/sound';
import { Icon, type IconName } from './icons';

type Act = (a: HostAction) => unknown;

// ------------------------------------------------------------------ twist badge + flash
export function TwistBadge({ kind }: { kind: TwistKind }) {
  const t = TWISTS[kind];
  return (
    <motion.div initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 18 }} className="vx-badge">
      <span className="vx-badge-icon"><Icon name={t.icon as IconName} size={20} /></span>
      <span className="min-w-0">
        <b>Twist: {t.title}</b>
        <small>{t.text}</small>
      </span>
    </motion.div>
  );
}

/** A big card for a few seconds each time a new twist begins. Tap to dismiss. */
export function TwistFlash({ twist }: { twist: { round: number; kind: TwistKind } | null }) {
  const [show, setShow] = useState<{ round: number; kind: TwistKind } | null>(null);
  const seen = useRef('');
  useEffect(() => {
    const key = twist ? `${twist.round}:${twist.kind}` : '';
    if (!twist || key === seen.current) return;
    seen.current = key;
    setShow(twist);
    haptic('warn');
    sfx.reveal?.();
    const t = setTimeout(() => setShow(null), 4600);
    return () => clearTimeout(t);
  }, [twist?.round, twist?.kind]);
  return (
    <AnimatePresence>
      {show && (
        <motion.div key={show.round} className="vx-flash" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShow(null)}>
          <motion.div initial={{ y: 60, scale: 0.8, rotate: -6 }} animate={{ y: 0, scale: 1, rotate: -2 }} exit={{ y: -30, scale: 0.9, opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }} className="vx-card">
            <div className="vx-kicker">Round {show.round} twist</div>
            <div className="vx-card-icon"><Icon name={TWISTS[show.kind].icon as IconName} size={56} /></div>
            <h2>{TWISTS[show.kind].title}</h2>
            <p>{TWISTS[show.kind].text}</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ------------------------------------------------------------------ Mr. X decoy
export function DecoyPicker({ myStation, blocked, zone, onPlant }: { myStation: number; blocked: number[]; zone: number[] | null; onPlant: (station: number) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const ideas = (() => {
    const near = new Set<number>();
    for (const a of board.neighbours(myStation)) for (const b of board.neighbours(a.to)) near.add(b.to);
    const direct = new Set(board.neighbours(myStation).map((n) => n.to));
    return [...near].filter((s) => s !== myStation && !blocked.includes(s) && !direct.has(s) && (!zone || zone.includes(s))).slice(0, 6);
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
      <button type="button" className="vx-decoy" onClick={() => { haptic('select'); setOpen(true); }}>
        <Icon name="mask" size={22} />
        <span className="leading-tight">
          <b>Plant a decoy</b>
          <small>Once a game: a fake sighting</small>
        </span>
      </button>
    );
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="vx-decoy-box">
      <div className="text-sm font-extrabold">Where should the witness "see" you?</div>
      <p className="text-xs text-slate">After your move the table hears: Mr. X was seen there. Nobody knows it is a trick.</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {ideas.map((s) => (
          <button key={s} type="button" disabled={busy} className="vx-chip" onClick={() => void plant(s)}>{s}</button>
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

// ------------------------------------------------------------------ lobby: game modes
function Mode({ on, onClick, icon, title, text, disabled }: { on: boolean; onClick: () => void; icon: IconName; title: string; text: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} className={`vx-mode ${on ? 'is-on' : ''}`} onClick={() => { haptic('select'); onClick(); }}>
      <span className="vx-mode-icon"><Icon name={icon} size={24} /></span>
      <span className="vx-mode-text">
        <b>{title}</b>
        <small>{text}</small>
      </span>
      <span className="vx-switch" aria-hidden><motion.span layout transition={{ type: 'spring', stiffness: 600, damping: 32 }} /></span>
    </button>
  );
}

/** Host-only switches for the game modes: twists, decoy, junior. */
export function ModesPanel({ view, act }: { view: ClientView; act: Act }) {
  const rules = view.room.rules;
  const v = rules.variety ?? { twists: false, decoy: false, junior: false };
  const set = (patch: Partial<Rules>) => void act({ type: 'updateRules', rules: patch });
  const junior = (on: boolean) => {
    if (on) return set(juniorRules(rules));
    const d = defaultRules();
    set({ rounds: d.rounds, revealRounds: d.revealRounds, detectiveTickets: d.detectiveTickets, mrxTickets: d.mrxTickets, blackTicketsPerDetective: d.blackTicketsPerDetective, timer: { ...rules.timer, enabled: true }, variety: { ...v, junior: false } });
  };
  const d = defaultRules();
  const classic: Partial<Rules> = { rounds: d.rounds, revealRounds: d.revealRounds, detectiveTickets: d.detectiveTickets, mrxTickets: d.mrxTickets, blackTicketsPerDetective: d.blackTicketsPerDetective };
  const presets: Array<{ id: string; label: string; hint: string; rules: Partial<Rules>; on: boolean }> = [
    { id: 'quick', label: 'Quick', hint: 'About 8 minutes', on: rules.rounds === 12 && !v.junior, rules: { ...classic, rounds: 12, revealRounds: [3, 6, 9, 12], timer: { ...rules.timer, enabled: true, detectiveSeconds: 30, mrxSeconds: 30, doubleMoveSeconds: 30 }, variety: { twists: false, decoy: false, junior: false } } },
    { id: 'family', label: 'Family', hint: 'Small map, no clock', on: v.junior, rules: juniorRules({ ...rules, ...classic, variety: { twists: false, decoy: false, junior: false } } as Rules) },
    { id: 'classic', label: 'Classic', hint: 'The full chase', on: !v.junior && !v.twists && !v.decoy && rules.rounds === d.rounds, rules: { ...classic, timer: { ...rules.timer, enabled: true }, variety: { twists: false, decoy: false, junior: false } } },
    { id: 'chaos', label: 'Chaos', hint: 'Twists and decoy', on: !v.junior && v.twists && v.decoy, rules: { ...classic, timer: { ...rules.timer, enabled: true }, variety: { twists: true, decoy: true, junior: false } } },
  ];
  return (
    <div>
      <div className="eyebrow mb-1">One-tap presets</div>
      <div className="mb-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Game presets">
        {presets.map((p) => (
          <button key={p.id} role="radio" aria-checked={p.on} className={`btn !min-h-[56px] flex-col !gap-0 text-sm ${p.on ? 'btn-primary' : 'btn-outline'}`} onClick={() => { haptic('select'); set(p.rules); }}>
            <b>{p.label}</b>
            <small className="text-[12px] font-semibold opacity-80">{p.hint}</small>
          </button>
        ))}
      </div>
      <div className="eyebrow mb-1">Game modes</div>
      <div className="grid gap-2">
        <Mode on={v.twists} onClick={() => set({ variety: { ...v, twists: !v.twists } })} icon="wheel" title="Twist cards" text="About one round in three brings a surprise: tube strike, rush hour, free taxis, fog or a spotlight." />
        <Mode on={v.decoy} onClick={() => set({ variety: { ...v, decoy: !v.decoy } })} icon="mask" title="Mr. X decoy" text="Witnesses report sightings now and then. Once a game, Mr. X can plant a fake one." />
        <Mode on={v.junior} onClick={() => junior(!v.junior)} icon="hat" title="Junior mode" text="A smaller part of the map, 12 rounds, Mr. X shown every other round, extra tickets, no clock." />
      </div>
    </div>
  );
}

/** Small read-only chips showing which modes the room is using. */
export function ModeChips({ rules }: { rules: Rules }) {
  const v = rules.variety;
  if (!v || (!v.twists && !v.decoy && !v.junior)) return null;
  return (
    <div className="flex flex-wrap gap-1.5" aria-label="Game modes">
      {v.junior && <span className="vx-pill">Junior</span>}
      {v.twists && <span className="vx-pill">Twists</span>}
      {v.decoy && <span className="vx-pill">Decoy</span>}
    </div>
  );
}
