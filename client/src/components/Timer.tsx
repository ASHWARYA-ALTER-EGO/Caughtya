import { useEffect, useState } from 'react';
import { Icon } from './icons';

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

export function Countdown({ deadline, serverTime, pausedAt, warning, size = 'md', dark }: { deadline: number | null; serverTime: number; pausedAt: number | null; warning: number; size?: 'sm' | 'md' | 'lg'; dark?: boolean }) {
  const left = useCountdown(deadline, serverTime, pausedAt);
  if (left === null) return null;
  const tone = left <= 5 ? 'text-bus' : left <= warning ? 'text-taxi' : dark ? 'text-ivory' : 'text-charcoal';
  const cls = size === 'lg' ? 'text-4xl' : size === 'sm' ? 'text-base' : 'text-2xl';
  return (
    <span className={`inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums ${cls} ${tone}`} aria-live="polite">
      <Icon name="history" size={size === 'lg' ? 26 : size === 'sm' ? 14 : 18} /> {fmt(left)}
    </span>
  );
}
