/**
 * Drawing for the things a player unlocks: the hat on their pin, the ring around their badge, and the
 * line their route leaves behind. All of it is drawn here, so the board, the lobby and the wardrobe
 * always show the same thing.
 */
import type { ReactNode } from 'react';
import { UNLOCK_BY_ID } from '@sy/shared';

const INK = '#0c1220';
const GOLD = '#f2c46b';

type Shape = 'deerstalker' | 'bowler' | 'flatcap' | 'tophat' | 'fedora' | 'beret' | 'captain' | 'cloche' | 'trilby' | 'tricorn';

/** Every hat is its own shape, not the same hat in another colour. */
const HAT_SHAPE: Record<string, Shape> = {
  hat_classic: 'deerstalker',
  hat_tweed: 'deerstalker',
  hat_red: 'bowler',
  hat_silver: 'bowler',
  hat_teal: 'flatcap',
  hat_violet: 'tophat',
  hat_mono: 'tophat',
  hat_platinum: 'tophat',
  hat_royal: 'tophat',
  hat_gold: 'fedora',
  hat_ember: 'fedora',
  hat_fog: 'fedora',
  hat_mint: 'beret',
  hat_navy: 'captain',
  hat_rose: 'cloche',
  hat_emerald: 'trilby',
  hat_crimson: 'tricorn',
};

export function hatColor(hat: string): string {
  return UNLOCK_BY_ID.get(hat)?.value ?? '#8a5a2b';
}

const line = { stroke: INK, strokeWidth: 2.2, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

function HatShape({ shape, c }: { shape: Shape; c: string }) {
  switch (shape) {
    case 'deerstalker':
      return (
        <>
          <path d="M5 30c4-2 8-2.6 11-2.4L19 33c-6 .4-11-.6-14-3zM43 30c-4-2-8-2.6-11-2.4L29 33c6 .4 11-.6 14-3z" fill={c} {...line} />
          <path d="M12 30c0-10 5-17 12-17s12 7 12 17c-4 2-20 2-24 0z" fill={c} {...line} />
          <path d="M14 29l-2 8 4-1 1-6M34 29l2 8-4-1-1-6" fill={c} {...line} />
          <path d="M24 13v17M18 15c-1 4-1 10 0 15M30 15c1 4 1 10 0 15" stroke={INK} strokeWidth="1.2" opacity="0.45" fill="none" />
          <circle cx="24" cy="12" r="2.2" fill={c} {...line} />
        </>
      );
    case 'bowler':
      return (
        <>
          <path d="M5 33c2-3 10-4.5 19-4.5S41 30 43 33c-3 2-11 3-19 3S8 35 5 33z" fill={c} {...line} />
          <path d="M11 31c0-11 5.6-18 13-18s13 7 13 18c-5 1.6-21 1.6-26 0z" fill={c} {...line} />
          <path d="M11.4 27c5 1.4 20 1.4 25.2 0" stroke={INK} strokeWidth="3.4" opacity="0.6" fill="none" />
          <path d="M16 19c2-3 4.6-4 7-4.4" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity="0.35" fill="none" />
        </>
      );
    case 'flatcap':
      return (
        <>
          <path d="M8 30c0-8 7-13 16-13 9 0 15 4 16 10l-3 5c-10 0-21 .5-29-2z" fill={c} {...line} />
          <path d="M37 27c3 0 6 1.4 7 3.4-2 1.6-6 2.4-10 2" fill={c} {...line} />
          <path d="M14 20c5 1 12 1 22 6" stroke={INK} strokeWidth="1.3" opacity="0.4" fill="none" />
        </>
      );
    case 'tophat':
      return (
        <>
          <path d="M6 34c3-2 10-3 18-3s15 1 18 3c-3 2-10 3-18 3s-15-1-18-3z" fill={c} {...line} />
          <path d="M14 33V9c3-1.4 7-2 10-2s7 .6 10 2v24c-6 1.4-14 1.4-20 0z" fill={c} {...line} />
          <path d="M14 26c6 1.4 14 1.4 20 0v4c-6 1.4-14 1.4-20 0z" fill={INK} opacity="0.6" />
          <path d="M18 11v12" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity="0.3" />
        </>
      );
    case 'fedora':
      return (
        <>
          <path d="M4 32c4-3 11-4 20-4s16 1 20 4c-2 2-10 3.6-20 3.6S6 34 4 32z" fill={c} {...line} />
          <path d="M12 30c0-9 3-16 6-17 2 2 4 2 6 2s4 0 6-2c3 1 6 8 6 17-6 1.6-18 1.6-24 0z" fill={c} {...line} />
          <path d="M18 14c2 3 10 3 12 0" stroke={INK} strokeWidth="1.4" opacity="0.5" fill="none" />
          <path d="M12.4 26c6 1.4 17 1.4 23.2 0v3.4c-6 1.4-17 1.4-23.2 0z" fill={INK} opacity="0.6" />
        </>
      );
    case 'beret':
      return (
        <>
          <path d="M6 26c0-7 8-12 18-12s18 5 18 11c0 4-6 6-18 6S6 30 6 26z" fill={c} {...line} />
          <path d="M11 30c4 2.4 22 2.4 26 0v3c-4 2.4-22 2.4-26 0z" fill={c} {...line} />
          <path d="M24 14v-4" {...line} fill="none" />
        </>
      );
    case 'captain':
      return (
        <>
          <path d="M8 22c0-6 7-9 16-9s16 3 16 9l-4 6H12z" fill="#eee6d4" {...line} />
          <path d="M12 27h24v5H12z" fill={c} {...line} />
          <path d="M12 32c4 4 18 4 24 0-2 4-6 5.4-12 5.4S14 36 12 32z" fill={INK} {...line} />
          <circle cx="24" cy="29.4" r="2" fill={GOLD} />
        </>
      );
    case 'cloche':
      return (
        <>
          <path d="M10 33c0-12 6-19 14-19s14 7 14 19c-2 2-6 3-14 3s-12-1-14-3z" fill={c} {...line} />
          <path d="M11 28c6 2 20 2 26 0" stroke={INK} strokeWidth="1.6" opacity="0.5" fill="none" />
          <circle cx="33" cy="26" r="3" fill="#eee6d4" {...line} />
        </>
      );
    case 'trilby':
      return (
        <>
          <path d="M6 31c3-2 10-3 18-3 7 0 13 1 18 3-1 2-3 2.6-6 2.6H12c-3 0-5-.6-6-2.6z" fill={c} {...line} />
          <path d="M13 29c0-8 3-13 11-14 8 1 11 6 11 14z" fill={c} {...line} />
          <path d="M13.4 25h21.4v3.6H13.4z" fill={INK} opacity="0.55" />
        </>
      );
    case 'tricorn':
      return (
        <>
          <path d="M4 22c6 2 12 2 20-6 8 8 14 8 20 6-2 8-8 12-20 12S6 30 4 22z" fill={c} {...line} />
          <path d="M8 25c6 4 26 4 32 0" stroke={GOLD} strokeWidth="2.2" fill="none" />
        </>
      );
  }
}

/** The detective's hat, used as a pin on the board and as the wardrobe's preview. */
export function HatMark({ hat, size = 32, title }: { hat: string; size?: number; title?: string }) {
  // Ink black would vanish on the night background, so it is drawn a shade lighter with a paper band.
  const c = hat === 'hat_mono' ? '#2b3550' : hatColor(hat);
  const shape = HAT_SHAPE[hat] ?? 'deerstalker';
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role={title ? 'img' : 'presentation'} aria-label={title} style={{ display: 'block' }}>
      {title && <title>{title}</title>}
      <ellipse cx="24" cy="38" rx="18" ry="4" fill="#000" opacity="0.22" />
      <HatShape shape={shape} c={c} />
      {hat === 'hat_mono' && <path d="M14 26c6 1.4 14 1.4 20 0" stroke="#eee6d4" strokeWidth="1.6" fill="none" />}
      {hat === 'hat_tweed' && <path d="M15 22h18M15 26h18M20 16v14M28 16v14" stroke={INK} strokeWidth="1" opacity="0.35" />}
      {hat === 'hat_silver' && <path d="M11.4 27c5 1.4 20 1.4 25.2 0" stroke="#eee6d4" strokeWidth="2" fill="none" />}
      {hat === 'hat_gold' && <path d="M4 32c4-3 11-4 20-4s16 1 20 4" stroke={GOLD} strokeWidth="2.4" fill="none" />}
      {hat === 'hat_ember' && <path d="M33 26c5-6 9-8 11-14-4 2-9 5-12 12z" fill="#f2c46b" {...line} />}
      {hat === 'hat_platinum' && <path d="M24 15l1.6 3.2 3.5.5-2.5 2.5.6 3.5-3.2-1.7-3.2 1.7.6-3.5-2.5-2.5 3.5-.5z" fill={INK} opacity="0.7" />}
      {hat === 'hat_royal' && <path d="M15 8l3-5 3 3 3-4 3 4 3-3 3 5z" fill={GOLD} {...line} />}
    </svg>
  );
}

/** The ring drawn around a player's photo or badge. */
export function FrameRing({ frame, size = 64, children }: { frame: string; size?: number; children: ReactNode }) {
  const pad = 5;
  const inner = size - pad * 2;
  const base: React.CSSProperties = { width: size, height: size, borderRadius: '50%', display: 'grid', placeItems: 'center', boxSizing: 'border-box' };
  const styles: Record<string, React.CSSProperties> = {
    frame_none: { ...base, border: '3px solid #0c1220', background: '#18223a' },
    frame_rope: { ...base, border: `${pad}px dashed #8a5a2b`, background: '#18223a' },
    frame_brass: { ...base, border: `${pad}px solid #c9a227`, background: '#18223a', boxShadow: 'inset 0 0 0 2px #0c1220, 0 0 0 2px #0c1220' },
    frame_neon: { ...base, border: `${pad}px solid #ff3d7f`, background: '#18223a', boxShadow: '0 0 10px #ff3d7f, inset 0 0 6px #ff3d7f' },
    frame_cuffs: { ...base, border: `${pad}px double #4a5568`, background: '#18223a', boxShadow: '0 0 0 2px #0c1220' },
    frame_gold: { ...base, border: `${pad}px solid #ffd95a`, background: '#18223a', boxShadow: '0 0 0 2px #7a5b00, 0 0 12px rgba(255,217,90,0.8)' },
    frame_laurel: { ...base, border: `${pad}px double #3c8d4f`, background: '#18223a', boxShadow: '0 0 0 2px #1f5a2e' },
    frame_diamond: { ...base, border: `${pad}px solid #9fe8ff`, background: '#18223a', boxShadow: '0 0 14px #9fe8ff, inset 0 0 6px #fff' },
    frame_flame: { ...base, border: `${pad}px solid #ff7a1a`, background: '#18223a', boxShadow: '0 0 14px #ff5a00, inset 0 0 6px #ffcf5a' },
    frame_royal: { ...base, border: `${pad}px solid #6a47d6`, background: '#18223a', boxShadow: '0 0 0 2px #ffd95a, 0 0 16px rgba(106,71,214,0.9)' },
    frame_booth: { ...base, border: `${pad}px solid #d2232a`, background: '#18223a', boxShadow: '0 0 0 2px #ffd95a, 0 0 0 4px #7a1015, 0 0 16px rgba(255,217,90,0.9)' },
    frame_smoke: { ...base, border: `${pad}px solid #9aa5b1`, background: 'radial-gradient(circle, #18223a 60%, #3a4660 100%)', boxShadow: '0 0 12px rgba(154,165,177,0.9)' },
  };
  return (
    <span style={styles[frame] ?? styles.frame_none}>
      <span style={{ width: inner, height: inner, display: 'grid', placeItems: 'center' }}>{children}</span>
    </span>
  );
}

/** A short sample of the route line, for the wardrobe. */
export function TrailMark({ trail }: { trail: string }) {
  const stroke = '#eee6d4';
  const dash = trail === 'trail_dots' ? '2 6' : trail === 'trail_steps' ? '1 9' : trail === 'trail_dashes' ? '9 5' : trail === 'trail_comet' ? '14 3 2 3' : trail === 'trail_ticker' ? '5 3' : trail === 'trail_royal' ? '10 4 2 4' : undefined;
  return (
    <svg width="46" height="22" viewBox="0 0 46 22" role="presentation" style={{ display: 'block' }}>
      {trail === 'trail_fog' && <path d="M3 11h40" stroke="#3a4660" strokeWidth="9" strokeLinecap="round" opacity="0.8" />}
      <path d="M3 11h40" stroke={stroke} strokeWidth={trail === 'trail_steps' ? 5 : 3.5} strokeLinecap="round" strokeDasharray={dash} fill="none" />
    </svg>
  );
}

/** The dash pattern the board uses for a player's route. */
export function trailDash(trail: string): string | undefined {
  if (trail === 'trail_dots') return '3 7';
  if (trail === 'trail_steps') return '1 11';
  if (trail === 'trail_dashes') return '14 8';
  if (trail === 'trail_comet') return '18 4 3 4';
  if (trail === 'trail_ticker') return '7 5';
  if (trail === 'trail_royal') return '16 6 3 6';
  return undefined;
}
