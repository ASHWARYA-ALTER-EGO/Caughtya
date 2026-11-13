import { useEffect } from 'react';
import { motion } from 'framer-motion';
import type { GameRecord } from '@sy/shared';
import { Icon } from './icons';
import { fun } from '../lib/fun';
import { haptic } from '../lib/haptics';
import { sfx } from '../lib/sound';

export interface SeasonRow {
  name: string;
  points: number;
  games: number;
  wins: number;
  asX: number;
}

/** Totals for game night: points, games, wins and turns as Mr. X, best first. */
export function seasonTotals(records: GameRecord[]): SeasonRow[] {
  const m = new Map<string, SeasonRow>();
  const row = (n: string) => m.get(n) ?? (m.set(n, { name: n, points: 0, games: 0, wins: 0, asX: 0 }), m.get(n)!);
  for (const r of records) {
    const people = [r.mrx, ...r.detectives];
    for (const n of people) {
      const e = row(n);
      e.games += 1;
      e.points += r.points?.[n] ?? 0;
      const won = n === r.mrx ? r.winner === 'mrx' : r.winner === 'detectives';
      if (won) e.wins += 1;
      if (n === r.mrx) e.asX += 1;
    }
  }
  return [...m.values()].sort((a, b) => b.points - a.points || b.wins - a.wins || a.games - b.games);
}

/** Game-night standings. */
export function SeasonBoard({ records, seasonGames, title = 'Game night standings' }: { records: GameRecord[]; seasonGames: number; title?: string }) {
  const rows = seasonTotals(records);
  if (!rows.length) return null;
  return (
    <div className="panel-dark p-3">
      <div className="flex items-baseline justify-between">
        <div className="eyebrow">{title}</div>
        {seasonGames > 0 && (
          <div className="text-xs font-bold text-brass-2">
            {Math.min(records.length, seasonGames)} of {seasonGames} games played
          </div>
        )}
      </div>
      <table className="mt-2 w-full text-sm">
        <thead className="text-left text-xs text-slate">
          <tr>
            <th className="py-1">#</th>
            <th>Player</th>
            <th className="text-right">Points</th>
            <th className="text-right">Wins</th>
            <th className="text-right">As Mr. X</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.name} className="border-t border-line-dark">
              <td className="py-1.5 text-slate">{i + 1}</td>
              <td className="font-semibold text-ivory">{r.name}</td>
              <td className="text-right font-bold text-brass-2">{r.points}</td>
              <td className="text-right">
                {r.wins}/{r.games}
              </td>
              <td className="text-right">{r.asX || '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[11px] leading-snug text-slate">Points: Mr. X earns 1 per four rounds survived and 3 for escaping. Detectives earn 2 for the arrest and the one who makes it earns 1 more.</p>
    </div>
  );
}

/** The end of a season: a podium and the champion's name. */
export function Champion({ records, onNewSeason, onClose }: { records: GameRecord[]; onNewSeason?: () => void; onClose: () => void }) {
  const rows = seasonTotals(records);
  useEffect(() => {
    sfx.win();
    fun.fanfare();
    haptic('win');
  }, []);
  const [first, second, third] = rows;
  const step = (r: (typeof rows)[number] | undefined, place: number, h: number) =>
    r ? (
      <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.4 + (3 - place) * 0.35, type: 'spring', stiffness: 120, damping: 16 }} className="flex w-32 flex-col items-center md:w-44">
        <div className="mb-1 text-center">
          <div className="truncate text-lg font-extrabold md:text-2xl">{r.name}</div>
          <div className="text-sm font-bold text-brass-2">{r.points} points</div>
        </div>
        <div className="flex w-full items-start justify-center rounded-t-lg border-2 border-b-0 border-brass bg-brass/20 pt-2 display text-4xl md:text-6xl" style={{ height: h }}>
          {place}
        </div>
      </motion.div>
    ) : (
      <div className="w-32 md:w-44" />
    );
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[55] flex flex-col items-center justify-center bg-[radial-gradient(circle_at_50%_30%,var(--color-night-4),var(--color-night)_75%)] p-6 text-center">
      <div className="eyebrow">Game night complete</div>
      <motion.div initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 14 }} className="mt-1 flex items-center gap-3">
        <Icon name="badge" size={44} className="text-brass" />
        <h1 className="display magic-text text-5xl md:text-7xl">{first ? `${first.name} is the champion` : 'No games yet'}</h1>
      </motion.div>
      <div className="mt-10 flex items-end justify-center gap-2 md:gap-4">
        {step(second, 2, 120)}
        {step(first, 1, 170)}
        {step(third, 3, 90)}
      </div>
      <div className="mt-8 flex flex-wrap justify-center gap-2">
        {onNewSeason && (
          <button className="btn btn-primary" onClick={onNewSeason}>
            <Icon name="restart" /> Start a new season
          </button>
        )}
        <button className="btn btn-outline" onClick={onClose}>
          Back to the scoreboard
        </button>
      </div>
    </motion.div>
  );
}
