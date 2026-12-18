import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './icons';
import { fun } from '../lib/fun';
import { haptic } from '../lib/haptics';

/** Plays a warning pair at the threshold and a tick for each of the last five seconds. */
function useTimerSounds(left: number | null, on: boolean, warning: number, paused: boolean) {
  const prev = useRef<number | null>(null);
  useEffect(() => {
    if (left === null || !on || paused || prev.current === left) {
      prev.current = left;
      return;
    }
    prev.current = left;
    if (left === warning) {
      fun.warn();
      haptic('warn');
    } else if (left > 0 && left <= 5) {
      fun.tick();
      haptic('tick');
    }
  }, [left, on, warning, paused]);
}

/**
 * Countdown driven by the server's absolute deadline and the server clock at send time,
 * so every device shows the same number regardless of its own clock.
 */
export function useCountdown(deadline: number | null, serverTime: number, pausedAt: number | null): number | null {
  const calc = () => (deadline === null ? null : Math.max(0, Math.ceil((deadline - (pausedAt ?? Date.now() + (serverTime - Date.now()))) / 1000)));
  const [left, setLeft] = useState<number | null>(calc);
  useEffect(() => {
    // The offset between this device's clock and the server's is fixed when the state arrives.
    const off = serverTime - Date.now();
    const next = () => (deadline === null ? null : Math.max(0, Math.ceil((deadline - (pausedAt ?? Date.now() + off)) / 1000)));
    setLeft(next());
    if (deadline === null || pausedAt !== null) return;
    // Only a change of whole seconds re-renders, so the screen is not redrawn four times a second.
    const t = setInterval(() => setLeft(next()), 250);
    return () => clearInterval(t);
  }, [deadline, serverTime, pausedAt]);
  return left;
}

export function fmt(s: number): string {
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function Countdown({ deadline, serverTime, pausedAt, warning, size = 'md', dark, sound = false }: { deadline: number | null; serverTime: number; pausedAt: number | null; warning: number; size?: 'sm' | 'md' | 'lg'; dark?: boolean; sound?: boolean }) {
  const left = useCountdown(deadline, serverTime, pausedAt);
  useTimerSounds(left, sound, warning, pausedAt !== null);
  if (left === null) return null;
  const tone = left <= 5 ? 'text-alarm' : left <= warning ? 'text-taxi' : dark ? 'text-ivory' : 'text-charcoal';
  const cls = size === 'lg' ? 'text-4xl' : size === 'sm' ? 'text-base' : 'text-2xl';
  return (
    <span className={`inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums ${cls} ${tone}`} aria-live="polite">
      <Icon name="history" size={size === 'lg' ? 26 : size === 'sm' ? 14 : 18} /> {fmt(left)}
    </span>
  );
}

// ---------------------------------------------------------------- vintage clock
const ROMAN = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
const SERIF = 'Georgia, "Times New Roman", Times, serif';
// Fixed colours on purpose: it is a brass-and-ivory antique in every theme. No glow, no neon.
const BRASS = '#b08a3e';
const BRASS_DARK = '#6e5222';
const DIAL = '#f1e8d0';
const INK = '#231a0e';
const RED = '#8f1d1d';

/**
 * A plain antique wall clock counting the turn down: brass bezel, ivory dial, Roman numerals, ink ticks.
 * The long thin hand shows the seconds left, the short thick hand the minutes left, and a small plate shows the time.
 */
export function ClockRing({ deadline, serverTime, pausedAt, warning, total: _total, label, size = 120, sound = false }: { deadline: number | null; serverTime: number; pausedAt: number | null; warning: number; total: number; label: string; size?: number; sound?: boolean }) {
  void _total;
  const left = useCountdown(deadline, serverTime, pausedAt);
  useTimerSounds(left, sound, warning, pausedAt !== null);
  const geo = useMemo(() => {
    const c = size / 2;
    const rOuter = size / 2 - 1;
    const rDial = rOuter - Math.max(3, size * 0.07);
    const ticks: Array<{ d: string; w: number }> = [];
    const count = size >= 80 ? 60 : 12;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 - Math.PI / 2;
      const major = count === 12 ? i % 3 === 0 : i % 5 === 0;
      const r1 = rDial * (major ? 0.82 : 0.9);
      const r2 = rDial * 0.96;
      ticks.push({ d: `M ${(c + Math.cos(a) * r1).toFixed(1)} ${(c + Math.sin(a) * r1).toFixed(1)} L ${(c + Math.cos(a) * r2).toFixed(1)} ${(c + Math.sin(a) * r2).toFixed(1)}`, w: major ? Math.max(1.4, size * 0.016) : Math.max(0.6, size * 0.007) });
    }
    const numerals = size >= 100 ? ROMAN.map((t, i) => {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      return { t, x: c + Math.cos(a) * rDial * 0.67, y: c + Math.sin(a) * rDial * 0.67 };
    }) : [];
    return { c, rOuter, rDial, ticks, numerals };
  }, [size]);

  if (left === null) return null;
  const sec = left % 60;
  const min = Math.floor(left / 60);
  const secAngle = (sec / 60) * 360;
  const minAngle = ((min + sec / 60) / 60) * 360;
  const urgent = left <= 5;
  const fs = Math.max(9, size * 0.15);
  const plateW = size * 0.42;
  const plateH = size * 0.17;
  const hand = (angle: number, len: number, tail: number, width: number, color: string) => {
    const rad = ((angle - 90) * Math.PI) / 180;
    const x2 = geo.c + Math.cos(rad) * len;
    const y2 = geo.c + Math.sin(rad) * len;
    const x1 = geo.c - Math.cos(rad) * tail;
    const y1 = geo.c - Math.sin(rad) * tail;
    return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={width} strokeLinecap="round" />;
  };
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="timer" aria-label={`${label}: ${fmt(left)} left`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* brass bezel */}
        <circle cx={geo.c} cy={geo.c} r={geo.rOuter} fill={BRASS} stroke={BRASS_DARK} strokeWidth={Math.max(1, size * 0.012)} />
        <circle cx={geo.c} cy={geo.c} r={geo.rDial + size * 0.012} fill="none" stroke={BRASS_DARK} strokeWidth={Math.max(1, size * 0.012)} />
        {/* ivory dial */}
        <circle cx={geo.c} cy={geo.c} r={geo.rDial} fill={DIAL} />
        {geo.ticks.map((t, i) => (
          <path key={i} d={t.d} stroke={INK} strokeWidth={t.w} strokeLinecap="butt" />
        ))}
        {geo.numerals.map((n) => (
          <text key={n.t} x={n.x} y={n.y} textAnchor="middle" dominantBaseline="central" fontFamily={SERIF} fontSize={size * 0.095} fontWeight={700} fill={INK}>
            {n.t}
          </text>
        ))}
        {/* time plate */}
        <rect x={geo.c - plateW / 2} y={geo.c + size * 0.2} width={plateW} height={plateH} rx={size * 0.02} fill={DIAL} stroke={INK} strokeWidth={Math.max(0.8, size * 0.01)} />
        <text x={geo.c} y={geo.c + size * 0.2 + plateH / 2} textAnchor="middle" dominantBaseline="central" fontFamily={SERIF} fontSize={fs * 0.8} fontWeight={700} fill={urgent ? RED : INK}>
          {fmt(left)}
        </text>
        {/* hands: minutes left (short, thick) and seconds left (long, thin) */}
        {hand(minAngle, geo.rDial * 0.5, geo.rDial * 0.08, Math.max(2, size * 0.04), INK)}
        {hand(secAngle, geo.rDial * 0.82, geo.rDial * 0.16, Math.max(1, size * 0.015), urgent ? RED : INK)}
        <circle cx={geo.c} cy={geo.c} r={Math.max(2, size * 0.035)} fill={BRASS} stroke={INK} strokeWidth={Math.max(0.8, size * 0.01)} />
      </svg>
    </div>
  );
}

export function turnTotal(t: { detectiveSeconds: number; mrxSeconds: number; doubleMoveSeconds: number; graceSeconds: number }, turn: string, doubleMove: boolean, graceUsed: boolean): number {
  const base = turn === 'mrx' ? (doubleMove ? t.doubleMoveSeconds : t.mrxSeconds) : t.detectiveSeconds;
  return base + (graceUsed ? t.graceSeconds : 0);
}
