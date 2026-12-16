/**
 * Drawing for the things a player unlocks: the hat on their pin, the ring around their badge, and the
 * line their route leaves behind. All of it is drawn here, so the board, the lobby and the wardrobe
 * always show the same thing.
 */
import type { ReactNode } from 'react';
import { UNLOCK_BY_ID } from '@sy/shared';

export function hatColor(hat: string): string {
  return UNLOCK_BY_ID.get(hat)?.value ?? '#8a5a2b';
}

/** The detective's hat, used as a pin on the board and as the wardrobe's preview. */
export function HatMark({ hat, size = 32, title }: { hat: string; size?: number; title?: string }) {
  const c = hatColor(hat);
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role={title ? 'img' : 'presentation'} aria-label={title} style={{ display: 'block' }}>
      {title && <title>{title}</title>}
      <ellipse cx="24" cy="34" rx="20" ry="5.5" fill="#11100f" opacity="0.18" />
      <path d="M4 31c0-2.4 9-4.2 20-4.2S44 28.6 44 31s-9 4.4-20 4.4S4 33.4 4 31z" fill={c} stroke="#11100f" strokeWidth="2.4" />
      <path d="M12 29V18c0-6 5.4-10 12-10s12 4 12 10v11z" fill={c} stroke="#11100f" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M12 24h24v4H12z" fill="#11100f" opacity="0.55" />
      <path d="M15 14c2.6-3 6-4.4 9-4.4" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity="0.4" fill="none" />
    </svg>
  );
}

/** The ring drawn around a player's photo or badge. */
export function FrameRing({ frame, size = 64, children }: { frame: string; size?: number; children: ReactNode }) {
  const pad = 5;
  const inner = size - pad * 2;
  const base: React.CSSProperties = { width: size, height: size, borderRadius: '50%', display: 'grid', placeItems: 'center', boxSizing: 'border-box' };
  const styles: Record<string, React.CSSProperties> = {
    frame_none: { ...base, border: '3px solid #11100f', background: '#fffaf0' },
    frame_rope: { ...base, border: `${pad}px dashed #8a5a2b`, background: '#fffaf0' },
    frame_brass: { ...base, border: `${pad}px solid #c9a227`, background: '#fffaf0', boxShadow: 'inset 0 0 0 2px #11100f, 0 0 0 2px #11100f' },
    frame_neon: { ...base, border: `${pad}px solid #ff3d7f`, background: '#fffaf0', boxShadow: '0 0 10px #ff3d7f, inset 0 0 6px #ff3d7f' },
    frame_cuffs: { ...base, border: `${pad}px double #4a5568`, background: '#fffaf0', boxShadow: '0 0 0 2px #11100f' },
    frame_smoke: { ...base, border: `${pad}px solid #9aa5b1`, background: 'radial-gradient(circle, #fffaf0 60%, #c9d2da 100%)', boxShadow: '0 0 12px rgba(154,165,177,0.9)' },
  };
  return (
    <span style={styles[frame] ?? styles.frame_none}>
      <span style={{ width: inner, height: inner, display: 'grid', placeItems: 'center' }}>{children}</span>
    </span>
  );
}

/** A short sample of the route line, for the wardrobe. */
export function TrailMark({ trail }: { trail: string }) {
  const stroke = '#ff3d7f';
  const dash = trail === 'trail_dots' ? '2 6' : trail === 'trail_steps' ? '1 9' : undefined;
  return (
    <svg width="46" height="22" viewBox="0 0 46 22" role="presentation" style={{ display: 'block' }}>
      {trail === 'trail_fog' && <path d="M3 11h40" stroke="#c9d2da" strokeWidth="9" strokeLinecap="round" opacity="0.8" />}
      <path d="M3 11h40" stroke={stroke} strokeWidth={trail === 'trail_steps' ? 5 : 3.5} strokeLinecap="round" strokeDasharray={dash} fill="none" />
    </svg>
  );
}

/** The dash pattern the board uses for a player's route. */
export function trailDash(trail: string): string | undefined {
  if (trail === 'trail_dots') return '3 7';
  if (trail === 'trail_steps') return '1 11';
  return undefined;
}
