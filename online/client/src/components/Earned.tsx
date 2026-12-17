import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ACHIEVEMENT_BY_ID, levelProgress, UNLOCK_BY_ID } from '@sy/shared';
import { getSocket } from '../socket';
import { useAccount } from '../lib/account';
import { Icon } from './icons';
import { haptic } from '../lib/haptics';
import { fun } from '../lib/fun';

type Earn = { xp: number; total: number; lines: Array<{ label: string; xp: number }>; level: number; levelUp: boolean; newUnlocks: string[]; newAchievements: string[] };

/**
 * What the game just earned you. The server works the figures out and sends them when a game ends,
 * so this only has to show them. Signed-out players never get the event and see nothing.
 */
export function Earned() {
  const { refresh } = useAccount();
  const [earn, setEarn] = useState<Earn | null>(null);

  useEffect(() => {
    const s = getSocket();
    const on = (e: Earn) => {
      setEarn(e);
      haptic(e.levelUp ? 'win' : 'success');
      if (e.levelUp || e.newUnlocks.length || e.newAchievements?.length) fun.fanfare();
      else fun.bell();
      // The profile page and the player card read from the account, so pull the new figures in.
      void refresh();
    };
    s.on('account:earned', on);
    return () => {
      s.off('account:earned', on);
    };
  }, [refresh]);

  if (!earn) return null;
  const unlocks = earn.newUnlocks.map((id) => UNLOCK_BY_ID.get(id)).filter((u): u is NonNullable<typeof u> => !!u);
  const bar = levelProgress(earn.total);
  const achievements = (earn.newAchievements ?? []).map((id) => ACHIEVEMENT_BY_ID.get(id)).filter((a): a is NonNullable<typeof a> => !!a);

  return (
    <AnimatePresence>
      <motion.div
        key="earned"
        initial={{ opacity: 0, y: 20, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 380, damping: 28 }}
        className="panel mt-5 w-full max-w-md border-brass p-4 text-left"
      >
        <div className="flex items-center justify-between">
          <div className="eyebrow text-brass-2">You earned</div>
          <button className="text-xs font-bold uppercase text-slate underline" onClick={() => setEarn(null)}>
            Close
          </button>
        </div>

        <div className="mt-1 flex items-baseline gap-2">
          <motion.span
            className="display text-4xl text-brass-2"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 400, damping: 18, delay: 0.1 }}
          >
            +{earn.xp}
          </motion.span>
          <span className="text-sm font-extrabold uppercase tracking-wider text-slate">experience</span>
        </div>

        {earn.lines?.length > 0 && (
          <ul className="mt-2 divide-y divide-white/10 text-sm">
            {earn.lines.map((l, i) => (
              <motion.li key={l.label} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.07 }} className="flex justify-between py-1">
                <span className="text-slate">{l.label}</span>
                <span className="font-mono font-bold">+{l.xp}</span>
              </motion.li>
            ))}
          </ul>
        )}

        {earn.levelUp && (
          <motion.p
            className="mt-1 text-lg font-black text-[#2ecc71]"
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3 }}
          >
            Level {earn.level}!
          </motion.p>
        )}

        <div className="mt-3">
          <div className="flex justify-between text-[11px] font-extrabold uppercase tracking-wider text-slate">
            <span>Level {bar.level}</span>
            <span>
              {bar.into} / {bar.need}
            </span>
          </div>
          <div className="mt-1 h-2.5 overflow-hidden rounded-full border-2 border-line-dark bg-night-3">
            <motion.div
              className="h-full bg-brass"
              initial={{ width: 0 }}
              animate={{ width: `${bar.need > 0 ? Math.min(100, (bar.into / bar.need) * 100) : 100}%` }}
              transition={{ type: 'spring', stiffness: 160, damping: 30, delay: 0.2 }}
            />
          </div>
        </div>

        {achievements.length > 0 && (
          <div className="mt-3">
            <div className="eyebrow">Achievement{achievements.length > 1 ? 's' : ''}</div>
            <ul className="mt-1.5 grid gap-1.5">
              {achievements.map((a, i) => (
                <motion.li key={a.id} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.3 + i * 0.1, type: 'spring', stiffness: 400, damping: 22 }} className="flex items-center gap-2 rounded-lg border border-brass/60 bg-brass/10 px-2.5 py-1.5">
                  <span aria-hidden>🏆</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold">{a.name}</span>
                    <span className="block text-xs text-slate">{a.how}</span>
                  </span>
                  <span className="font-mono text-xs font-bold text-brass-2">+{a.xp}</span>
                </motion.li>
              ))}
            </ul>
          </div>
        )}

        {unlocks.length > 0 && (
          <div className="mt-3">
            <div className="eyebrow">Unlocked</div>
            <ul className="mt-1.5 grid gap-1.5">
              {unlocks.map((u, i) => (
                <motion.li
                  key={u.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.35 + i * 0.09, type: 'spring', stiffness: 420, damping: 28 }}
                  className="flex items-center gap-2 border-2 border-brass/60 bg-brass/10 px-2.5 py-1.5"
                >
                  <Icon name="badge" size={16} className="text-brass-2" />
                  <span className="text-sm font-bold">{u.name}</span>
                  <span className="ml-auto text-[10px] font-extrabold uppercase tracking-wider text-slate">{u.kind}</span>
                </motion.li>
              ))}
            </ul>
            <Link to="/account" className="mt-2 inline-block text-sm font-bold underline">
              Put it on in your wardrobe
            </Link>
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  );
}
