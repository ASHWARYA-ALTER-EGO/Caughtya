import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { REACTIONS, type FxReaction, type ReactionKind } from '@sy/shared';
import { Avatar, Icon, type IconName } from './icons';
import { burst } from './Magic';
import { reactionSfx } from '../lib/fun';
import { REACTION_STYLE } from '../lib/format';
import { useGame } from '../socket';
import { haptic } from '../lib/haptics';

function Sticker({ kind, size = 40 }: { kind: string; size?: number }) {
  const em = REACTIONS.find((r) => r.id === kind)?.emoji;
  if (em) return <span aria-hidden className="flex shrink-0 items-center justify-center leading-none" style={{ width: size, height: size, fontSize: size * 0.82 }}>{em}</span>;
  const st = REACTION_STYLE[kind] ?? REACTION_STYLE.cheer;
  return (
    <span className="flex shrink-0 items-center justify-center rounded-full border-2 border-[#06100b]" style={{ width: size, height: size, background: st.color, color: '#06100b' }}>
      <Icon name={st.icon as IconName} size={size * 0.55} strokeWidth={2.2} />
    </span>
  );
}

/** Phone tray: big sticker buttons that fire a reaction at the TV. Mr. X also gets a taunt. */
export function ReactionTray({ isX, onClose }: { isX: boolean; onClose: () => void }) {
  const { react, toast } = useGame();
  const [cool, setCool] = useState(false);
  const fire = async (kind: ReactionKind) => {
    if (cool) return;
    setCool(true);
    haptic('tap');
    const r = await react(kind);
    if (!r.ok) toast('error', r.error);
    setTimeout(() => setCool(false), 900);
  };
  return (
    <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} className="panel-dark absolute inset-x-2 bottom-2 z-20 p-3">
      <div className="mb-2 flex items-center justify-between">
        <div className="eyebrow">Say it with an emote</div>
        <button className="btn-icon !h-8 !w-8" onClick={onClose} aria-label="Close reactions">
          <Icon name="cancel" size={14} />
        </button>
      </div>
      <div className="grid max-h-[46dvh] grid-cols-4 gap-2 overflow-y-auto">
        {REACTIONS.map((r) => (
          <button key={r.id} disabled={cool} onClick={() => fire(r.id)} className="flex flex-col items-center gap-1 rounded-lg border border-line-dark bg-night-3 px-1 py-2 text-xs font-bold active:scale-95 disabled:opacity-50">
            <Sticker kind={r.id} />
            {r.label}
          </button>
        ))}
        {isX && (
          <button disabled={cool} onClick={() => fire('taunt')} className="col-span-1 flex flex-col items-center gap-1 rounded-lg border-2 border-brass bg-brass/10 px-1 py-2 text-xs font-bold active:scale-95 disabled:opacity-50">
            <Sticker kind="taunt" />
            Taunt
          </button>
        )}
      </div>
    </motion.div>
  );
}

/** TV overlay: reactions float up the left edge with a sound and a sparkle. */
export function ReactionLayer({ fx }: { fx: FxReaction[] }) {
  const played = useRef(new Set<string>());
  useEffect(() => {
    for (const r of fx) {
      if (played.current.has(r.id)) continue;
      played.current.add(r.id);
      reactionSfx(r.kind);
      burst(120, window.innerHeight - 140, r.kind === 'taunt' ? 40 : 22, 1.2);
    }
  }, [fx]);
  return (
    <div className="pointer-events-none fixed bottom-24 left-4 z-40 flex w-[min(24rem,80vw)] flex-col-reverse gap-2">
      <AnimatePresence initial={false}>
        {fx.slice(-4).map((r) => (
          <motion.div key={r.id} layout initial={{ opacity: 0, y: 40, scale: 0.8 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -30, scale: 0.9 }} transition={{ type: 'spring', stiffness: 380, damping: 26 }} className={`panel-dark flex items-center gap-3 px-3 py-2 ${r.kind === 'taunt' ? '!border-brass' : ''}`}>
            <Sticker kind={r.kind} size={r.kind === 'taunt' ? 48 : 42} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate">
                <Avatar id={r.avatar} size={16} tone="brass" /> {r.name}
              </div>
              <div className="display text-xl leading-tight text-ivory">{r.kind === 'taunt' ? `"${r.text}"` : REACTIONS.find((x) => x.id === r.kind)?.label}</div>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
