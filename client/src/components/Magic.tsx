import { useEffect, useRef } from 'react';

interface P {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  r: number;
  hue: number;
  tw: number;
}

const HUES = [44, 52, 170, 188, 30, 280];
let spawn: ((x: number, y: number, n: number, power: number) => void) | null = null;

/** Sparkle burst at a viewport point. Safe to call anywhere. */
export function burst(x: number, y: number, n = 14, power = 1) {
  spawn?.(x, y, n, power);
}
export function burstCentre(n = 60) {
  burst(window.innerWidth / 2, window.innerHeight / 2, n, 2.4);
}

/** One full-screen canvas: drifting motes in the background and sparks on clicks. */
export function MagicLayer() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext('2d')!;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let w = 0;
    let h = 0;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const size = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      cv.width = w * dpr;
      cv.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    window.addEventListener('resize', size);

    const motes: P[] = [];
    const sparks: P[] = [];
    const mote = (init = false): P => ({
      x: Math.random() * w,
      y: init ? Math.random() * h : h + 10,
      vx: (Math.random() - 0.5) * 8,
      vy: -(6 + Math.random() * 14),
      life: 0,
      max: 10 + Math.random() * 14,
      r: 0.8 + Math.random() * 1.8,
      hue: HUES[(Math.random() * HUES.length) | 0],
      tw: Math.random() * 6.28,
    });
    const count = reduce ? 0 : Math.min(34, Math.round((w * h) / 52000));
    for (let i = 0; i < count; i++) motes.push(mote(true));

    spawn = (x, y, n, power) => {
      if (reduce) return;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = (40 + Math.random() * 150) * power;
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: 0, max: 0.5 + Math.random() * 0.7, r: 1.2 + Math.random() * 2.4, hue: HUES[(Math.random() * HUES.length) | 0], tw: 0 });
      }
    };
    const onClick = (e: MouseEvent) => {
      const t = e.target as Element | null;
      if (t?.closest?.('.map-stage') && !t.closest('button')) return;
      burst(e.clientX, e.clientY, t?.closest?.('.btn-primary') ? 26 : 12);
    };
    document.addEventListener('click', onClick, true);

    let last = performance.now();
    let raf = 0;
    const dot = (x: number, y: number, r: number, fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 6.283);
      ctx.fill();
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (document.hidden) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < motes.length; i++) {
        const p = motes[i];
        p.life += dt;
        p.x += p.vx * dt + Math.sin(p.life * 0.8 + p.tw) * 6 * dt;
        p.y += p.vy * dt;
        if (p.life > p.max || p.y < -10) {
          motes[i] = mote();
          continue;
        }
        const a = Math.max(0, Math.sin((p.life / p.max) * Math.PI)) * (0.3 + 0.2 * Math.sin(p.life * 3 + p.tw));
        dot(p.x, p.y, p.r * 2.2, `hsla(${p.hue},95%,70%,${a * 0.5})`);
        dot(p.x, p.y, p.r * 0.7, `hsla(${p.hue},100%,88%,${a})`);
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.life += dt;
        if (p.life > p.max) {
          sparks.splice(i, 1);
          continue;
        }
        p.vy += 160 * dt;
        p.vx *= 0.985;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const a = 1 - p.life / p.max;
        dot(p.x, p.y, p.r * 2.4, `hsla(${p.hue},100%,68%,${a * 0.5})`);
        dot(p.x, p.y, p.r * 0.8, `hsla(${p.hue},100%,92%,${a})`);
      }
      ctx.globalCompositeOperation = 'source-over';
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('resize', size);
      spawn = null;
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="magic-canvas pointer-events-none fixed inset-0 z-[70] h-full w-full" />;
}
