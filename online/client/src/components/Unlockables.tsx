/**
 * Drawing for the things a player unlocks: the hat on their pin, the ring around their badge, and the
 * line their route leaves behind. All of it is drawn here, so the board, the lobby and the wardrobe
 * always show the same thing.
 */
import type { ReactNode } from 'react';
import { UNLOCK_BY_ID } from '@sy/shared';

const HAT_EXTRA = new Set(['hat_silver', 'hat_emerald', 'hat_royal', 'hat_platinum', 'hat_navy', 'hat_crimson']);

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
      {HAT_EXTRA.has(hat) && <path d="M12 21h24v2.6H12z" fill={hat === 'hat_royal' || hat === 'hat_platinum' ? '#ffd95a' : '#fff'} opacity="0.9" />}
      {hat === 'hat_tophat' && (
        <>
          <rect x="13" y="3" width="22" height="26" rx="2" fill={c} stroke="#11100f" strokeWidth="2.4" />
          <rect x="13" y="20" width="22" height="5" fill="#b3122e" stroke="#11100f" strokeWidth="1.6" />
        </>
      )}
      {hat === 'hat_fedora' && <path d="M12 26c0-8 3-14 12-14s12 6 12 14" fill="none" stroke="#11100f" strokeWidth="2" opacity="0.5" />}
      {hat === 'hat_deerstalker' && (
        <>
          <path d="M9 27c-3 0-5-3-4-6 3 0 5 2 5 4zM39 27c3 0 5-3 4-6-3 0-5 2-5 4z" fill={c} stroke="#11100f" strokeWidth="2" />
          <path d="M16 14h16" stroke="#11100f" strokeWidth="1.6" opacity="0.5" />
        </>
      )}
      {hat === 'hat_crown' && <path d="M10 22l4-12 6 7 4-10 4 10 6-7 4 12z" fill="#ffd24a" stroke="#11100f" strokeWidth="2.2" strokeLinejoin="round" />}
      {(hat === 'hat_royal' || hat === 'hat_platinum' || hat === 'hat_crimson') && <path d="M17 8l3-4 4 3 4-3 3 4z" fill="#ffd95a" stroke="#11100f" strokeWidth="1.6" strokeLinejoin="round" />}
      {(hat === 'hat_ember' || hat === 'hat_rose') && <path d="M34 12c4-1 5-5 3-7-1 3-4 3-5 5z" fill="#fff" stroke="#11100f" strokeWidth="1.4" opacity="0.95" />}
    </svg>
  );
}

const SPIN = new Set(['frame_aurora', 'frame_inferno', 'frame_galaxy', 'frame_glitch']);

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
    frame_gold: { ...base, border: `${pad}px solid #ffd95a`, background: '#fffaf0', boxShadow: '0 0 0 2px #7a5b00, 0 0 12px rgba(255,217,90,0.8)' },
    frame_laurel: { ...base, border: `${pad}px double #3c8d4f`, background: '#fffaf0', boxShadow: '0 0 0 2px #1f5a2e' },
    frame_diamond: { ...base, border: `${pad}px solid #9fe8ff`, background: '#fffaf0', boxShadow: '0 0 14px #9fe8ff, inset 0 0 6px #fff' },
    frame_flame: { ...base, border: `${pad}px solid #ff7a1a`, background: '#fffaf0', boxShadow: '0 0 14px #ff5a00, inset 0 0 6px #ffcf5a' },
    frame_royal: { ...base, border: `${pad}px solid #6a47d6`, background: '#fffaf0', boxShadow: '0 0 0 2px #ffd95a, 0 0 16px rgba(106,71,214,0.9)' },
    frame_booth: { ...base, border: `${pad}px solid #d2232a`, background: '#fffaf0', boxShadow: '0 0 0 2px #ffd95a, 0 0 0 4px #7a1015, 0 0 16px rgba(255,217,90,0.9)' },
    frame_aurora: { ...base, border: `${pad}px solid transparent`, background: 'linear-gradient(#fffaf0,#fffaf0) padding-box, conic-gradient(from 0deg,#3df5b0,#4aa8ff,#b06bff,#ff6bd6,#3df5b0) border-box', boxShadow: '0 0 14px rgba(120,200,255,0.6)' },
    frame_glitch: { ...base, border: `${pad}px solid #11100f`, background: '#fffaf0', boxShadow: '-3px 0 0 #ff2d6f, 3px 0 0 #19e6ff' },
    frame_galaxy: { ...base, border: `${pad}px solid #2a1a5e`, background: '#fffaf0', boxShadow: '0 0 0 2px #b06bff, 0 0 18px #6a47d6, inset 0 0 8px #b06bff' },
    frame_phantom: { ...base, border: `${pad}px solid #3b4252`, background: 'radial-gradient(circle,#fffaf0 55%,#aeb8c6 100%)', boxShadow: '0 0 0 2px #11100f, 0 0 20px rgba(60,70,90,0.9)' },
    frame_inferno: { ...base, border: `${pad}px solid transparent`, background: 'linear-gradient(#fffaf0,#fffaf0) padding-box, conic-gradient(from 0deg,#ff3b00,#ffb400,#ff3b00,#b3122e,#ff3b00) border-box', boxShadow: '0 0 18px #ff5a00' },
    frame_smoke: { ...base, border: `${pad}px solid #9aa5b1`, background: 'radial-gradient(circle, #fffaf0 60%, #c9d2da 100%)', boxShadow: '0 0 12px rgba(154,165,177,0.9)' },
  };
  return (
    <span className={SPIN.has(frame) ? `ring-spin ring-${frame}` : undefined} style={styles[frame] ?? styles.frame_none}>
      <span style={{ width: inner, height: inner, display: 'grid', placeItems: 'center' }}>{children}</span>
    </span>
  );
}

/** A short sample of the route line, for the wardrobe. */
export function TrailMark({ trail }: { trail: string }) {
  const stroke = '#ff3d7f';
  const dash = trail === 'trail_dots' ? '2 6' : trail === 'trail_steps' ? '1 9' : trail === 'trail_dashes' ? '9 5' : trail === 'trail_comet' ? '14 3 2 3' : trail === 'trail_ticker' ? '5 3' : trail === 'trail_royal' ? '10 4 2 4' : undefined;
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
  if (trail === 'trail_dashes') return '14 8';
  if (trail === 'trail_comet') return '18 4 3 4';
  if (trail === 'trail_ticker') return '7 5';
  if (trail === 'trail_royal') return '16 6 3 6';
  return undefined;
}

const CARD_STICKER: Record<string, string> = {
  card_blueprint: 'map',
  card_fog: 'skyline',
  card_wanted: 'fingerprint',
  card_noir: 'magnifier',
  card_neon: 'taxi',
  card_gold: 'crown',
  card_holo: 'roundel',
  card_crown: 'crown',
};

/** The CSS class that dresses a whole player card. */
export function cardClass(id: string | undefined): string {
  return id && id !== 'card_plain' ? id.replace('card_', 'pcard-') : '';
}

/** A cut-out pinned to the corner of a styled player card. */
export function CardSticker({ id }: { id: string | undefined }) {
  const f = id ? CARD_STICKER[id] : undefined;
  if (!f) return null;
  return <img className="pcard-sticker" src={`/art/s/${f}.webp`} alt="" draggable={false} />;
}
