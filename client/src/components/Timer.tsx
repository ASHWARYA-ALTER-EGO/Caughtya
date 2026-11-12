import { useEffect, useRef, useState } from 'react';
import { Icon } from './icons';
import { fun } from '../lib/fun';

/** Plays a warning pair at the threshold and a tick for each of the last five seconds. */
function useTimerSounds(left: number | null, on: boolean, warning: number, paused: boolean) {
  const prev = useRef<number | null>(null);
  useEffect(() => {
    if (left === null || !on || paused || prev.current === left) {
      prev.current = left;
      return;
    }
    prev.current = left;
    if (left === warning) fun.warn();
    else if (left > 0 && left <= 5) fun.tick();
  }, [left, on, warning, paused]);
}

/**
 * Countdown driven by the server's absolute deadline and the server clock at send time,
 * so every device shows the same number regardless of its own clock.
 */
export function useCountdown(deadline: number | null, serverTime: number, pausedAt: number | null): number | null {
  const [now, setNow] = useState(Date.now());
  const [offset, setOffset] = useState(0);
  useEffect(() => setOffset(serverTime - Date.now()), [serverTime]);
  useEffect(() => {
    if (deadline === null) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [deadline]);
  if (deadline === null) return null;
  const effectiveNow = pausedAt ?? now + offset;
  return Math.max(0, Math.ceil((deadline - effectiveNow) / 1000));
}

export function fmt(s: number): string {
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function Countdown({ deadline, serverTime, pausedAt, warning, size = 'md', dark, sound = false }: { deadline: number | null; serverTime: number; pausedAt: number | null; warning: number; size?: 'sm' | 'md' | 'lg'; dark?: boolean; sound?: boolean }) {
  const left = useCountdown(deadline, serverTime, pausedAt);
  useTimerSounds(left, sound, warning, pausedAt !== null);
  if (left === null) return null;
  const tone = left <= 5 ? 'text-bus' : left <= warning ? 'text-taxi' : dark ? 'text-ivory' : 'text-charcoal';
  const cls = size === 'lg' ? 'text-4xl' : size === 'sm' ? 'text-base' : 'text-2xl';
  return (
    <span className={`inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums ${cls} ${tone}`} aria-live="polite">
      <Icon name="history" size={size === 'lg' ? 26 : size === 'sm' ? 14 : 18} /> {fmt(left)}
    </span>
  );
}

/** Big circular turn clock. `total` is the length of this turn in seconds. */
export function ClockRing({ deadline, serverTime, pausedAt, warning, total, label, size = 120, sound = false }: { deadline: number | null; serverTime: number; pausedAt: number | null; warning: number; total: number; label: string; size?: number; sound?: boolean }) {
  const left = useCountdown(deadline, serverTime, pausedAt);
  useTimerSounds(left, sound, warning, pausedAt !== null);
  if (left === null) return null;
  const r = size / 2 - 8;
  const c = 2 * Math.PI * r;
  const frac = Math.max(0, Math.min(1, left / Math.max(1, total)));
  const color = left <= 5 ? '#ff5547' : left <= warning ? '#ffcc33' : '#1be7d6';
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="timer" aria-label={`${label}: ${fmt(left)} left`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className={left <= 5 ? 'clock-urgent' : ''}>
        <circle cx={size / 2} cy={size / 2} r={r} style={{ fill: "var(--color-night)" }} stroke="rgba(128,128,128,.25)" strokeWidth={7} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeOpacity={0.25} strokeWidth={13} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={7} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: 'stroke-dashoffset .4s linear, stroke .3s' }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="font-mono font-semibold tabular-nums text-ivory" style={{ fontSize: size * 0.27 }}>{fmt(left)}</div>
        {size >= 90 && <div className="eyebrow" style={{ fontSize: Math.max(9, size * 0.08) }}>{pausedAt !== null ? 'paused' : label}</div>}
      </div>
    </div>
  );
}

export function turnTotal(t: { detectiveSeconds: number; mrxSeconds: number; doubleMoveSeconds: number; graceSeconds: number }, turn: string, doubleMove: boolean, graceUsed: boolean): number {
  const base = turn === 'mrx' ? (doubleMove ? t.doubleMoveSeconds : t.mrxSeconds) : t.detectiveSeconds;
  return base + (graceUsed ? t.graceSeconds : 0);
}
