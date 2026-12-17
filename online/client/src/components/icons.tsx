import type { CSSProperties } from 'react';

/**
 * Consistent line-icon system: 24x24 viewBox, 1.75 stroke, round joins, currentColor.
 * Paths are plain data so the same glyphs can be embedded inside the board SVG.
 */
export type IconName =
  | 'taxi' | 'bus' | 'underground' | 'ferry' | 'mrx' | 'detective' | 'ticket' | 'double' | 'black'
  | 'zoomIn' | 'zoomOut' | 'fit' | 'reset' | 'locate' | 'fullscreen' | 'exitFullscreen' | 'collapse' | 'expand'
  | 'confirm' | 'cancel' | 'history' | 'settings' | 'legend' | 'sound' | 'soundOff' | 'pause' | 'play' | 'undo'
  | 'skip' | 'stop' | 'restart' | 'users' | 'wheel' | 'qr' | 'wifi' | 'camera' | 'edit' | 'check' | 'tv' | 'phone' | 'eye' | 'map'
  // avatars
  | 'hat' | 'magnifier' | 'badge' | 'pipe' | 'umbrella' | 'key' | 'compass' | 'lantern' | 'mask' | 'cab' | 'tube' | 'fox' | 'owl' | 'cat' | 'violin' | 'share' | 'chat' | 'secret' | 'home' | 'smile' | 'exit' | 'booth';

export const ICON_PATHS: Record<IconName, string[]> = {
  taxi: ['M5 11l1.5-4.5A1 1 0 0 1 7.5 6h9a1 1 0 0 1 1 .5L19 11', 'M4 11h16a1 1 0 0 1 1 1v4h-2a2 2 0 0 1-4 0H9a2 2 0 0 1-4 0H3v-4a1 1 0 0 1 1-1z', 'M9 6V4h6v2', 'M7 13.5h.01M17 13.5h.01'],
  bus: ['M5 4h14a1 1 0 0 1 1 1v12H4V5a1 1 0 0 1 1-1z', 'M4 10h16', 'M6 17v2M18 17v2', 'M7 13.5h.01M17 13.5h.01', 'M8 7h8'],
  underground: ['M12 3a9 9 0 1 0 0 18', 'M12 3a9 9 0 1 1 0 18', 'M4 12h16', 'M12 7.5v9'],
  ferry: ['M4 15l1.5 3h13L20 15', 'M4 15h16', 'M6 15V9h12v6', 'M12 9V5h4', 'M3 20c2 0 2 1 4 1s2-1 4-1 2 1 4 1 2-1 4-1'],
  mrx: ['M7 7l10 10M17 7L7 17', 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z'],
  detective: ['M4 14h16', 'M6 14V9a6 6 0 0 1 12 0v5', 'M9 14v3a3 3 0 0 0 6 0v-3', 'M5 20h14'],
  ticket: ['M4 8a2 2 0 0 0 2-2V5h12v1a2 2 0 0 0 2 2v8a2 2 0 0 0-2 2v1H6v-1a2 2 0 0 0-2-2z', 'M9 5v14'],
  double: ['M4 7l5 5-5 5', 'M12 7l5 5-5 5', 'M19 7v10'],
  black: ['M4 8a2 2 0 0 0 2-2V5h12v1a2 2 0 0 0 2 2v8a2 2 0 0 0-2 2v1H6v-1a2 2 0 0 0-2-2z', 'M8 9l8 6M16 9l-8 6'],
  zoomIn: ['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', 'M20 20l-4-4', 'M11 8v6M8 11h6'],
  zoomOut: ['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', 'M20 20l-4-4', 'M8 11h6'],
  fit: ['M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', 'M9 9h6v6H9z'],
  reset: ['M4 12a8 8 0 1 0 2.3-5.6', 'M4 4v5h5'],
  locate: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', 'M12 1v4M12 19v4M1 12h4M19 12h4'],
  fullscreen: ['M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5'],
  exitFullscreen: ['M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5'],
  collapse: ['M15 5l-7 7 7 7', 'M4 4v16'],
  expand: ['M9 5l7 7-7 7', 'M20 4v16'],
  confirm: ['M5 12l5 5L20 7'],
  cancel: ['M6 6l12 12M18 6L6 18'],
  history: ['M4 12a8 8 0 1 0 2.3-5.6', 'M4 4v5h5', 'M12 8v4l3 2'],
  settings: ['M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', 'M19 12a7 7 0 0 0-.1-1l2-1.5-2-3.5-2.4 1a7 7 0 0 0-1.7-1L14 3h-4l-.8 2.6a7 7 0 0 0-1.7 1L5 5.6 3 9l2 1.5a7 7 0 0 0 0 2L3 14l2 3.5 2.4-1a7 7 0 0 0 1.7 1L10 21h4l.8-2.6a7 7 0 0 0 1.7-1l2.4 1 2-3.5-2-1.5c.1-.4.1-.8.1-1z'],
  legend: ['M4 6h4M4 12h4M4 18h4', 'M11 6h9M11 12h9M11 18h9'],
  sound: ['M4 10v4h3l5 4V6l-5 4z', 'M15 9a4 4 0 0 1 0 6', 'M18 6a8 8 0 0 1 0 12'],
  soundOff: ['M4 10v4h3l5 4V6l-5 4z', 'M16 9l5 6M21 9l-5 6'],
  pause: ['M8 5v14M16 5v14'],
  play: ['M7 4l13 8-13 8z'],
  undo: ['M9 14L4 9l5-5', 'M4 9h10a6 6 0 0 1 0 12h-3'],
  skip: ['M5 5l10 7-10 7z', 'M19 5v14'],
  stop: ['M6 6h12v12H6z'],
  restart: ['M20 12a8 8 0 1 1-2.3-5.6', 'M20 4v5h-5'],
  users: ['M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M2 21a7 7 0 0 1 14 0', 'M16 3.5a4 4 0 0 1 0 7.5', 'M17 14a7 7 0 0 1 5 7'],
  wheel: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4', 'M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z'],
  qr: ['M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z', 'M14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z'],
  wifi: ['M2 9a15 15 0 0 1 20 0', 'M5.5 12.5a10 10 0 0 1 13 0', 'M9 16a5 5 0 0 1 6 0', 'M12 19.5h.01'],
  camera: ['M4 8h3l2-3h6l2 3h3v11H4z', 'M12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z'],
  edit: ['M4 20h4l10-10-4-4L4 16z', 'M13 7l4 4'],
  check: ['M5 12l5 5L20 7'],
  tv: ['M3 5h18v12H3z', 'M8 21h8M12 17v4'],
  phone: ['M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z', 'M11 18h2'],
  eye: ['M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'],
  map: ['M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z', 'M9 4v14M15 6v14'],
  share: ['M12 3v12', 'M7.5 7.5L12 3l4.5 4.5', 'M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7'],
  chat: ['M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-8l-5 4v-4H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z', 'M8 10h8M8 13h5'],
  home: ['M3 11l9-8 9 8', 'M5 10v10h5v-6h4v6h5V10'],
  smile: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M8.5 14.5q3.5 3.5 7 0', 'M9 9.5h.01M15 9.5h.01'],
  exit: ['M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4', 'M16 8l4 4-4 4', 'M20 12H9'],
  booth: ['M6 21V6a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v15', 'M4 21h16', 'M9 7h6M9 11h6M9 15h6M12 7v8'],
  secret: ['M12 3c4 0 7 6 7 11a7 7 0 0 1-14 0c0-5 3-11 7-11z', 'M12 8l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4z'],
  // avatars
  hat: ['M4 16h16', 'M6 16V9h12v7', 'M9 9V5h6v4', 'M4 16a8 3 0 0 0 16 0'],
  magnifier: ['M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12z', 'M20 20l-5.5-5.5'],
  badge: ['M12 2l3 3h4v4l3 3-3 3v4h-4l-3 3-3-3H5v-4l-3-3 3-3V5h4z', 'M12 8l1.3 2.7 3 .4-2.2 2 .6 3-2.7-1.5L9.3 16l.6-3-2.2-2 3-.4z'],
  pipe: ['M4 10h10v4a4 4 0 0 1-8 0v-4z', 'M14 10l6-4', 'M14 12h4'],
  umbrella: ['M3 12a9 9 0 0 1 18 0z', 'M12 3v1', 'M12 12v6a2 2 0 0 0 4 0'],
  key: ['M8 10a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M11 14l9-9', 'M17 8l2 2M14 11l2 2'],
  compass: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M15.5 8.5l-2 5-5 2 2-5z'],
  lantern: ['M9 5h6', 'M8 7h8l1 10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z', 'M12 3v2', 'M12 10v5'],
  mask: ['M3 8c3-2 6-2 9-1 3-1 6-1 9 1v4c0 4-3 7-6 7-2 0-3-1-3-2 0 1-1 2-3 2-3 0-6-3-6-7z', 'M7 12h3M14 12h3'],
  cab: ['M5 11l1.5-4.5A1 1 0 0 1 7.5 6h9a1 1 0 0 1 1 .5L19 11', 'M4 11h16a1 1 0 0 1 1 1v4h-2a2 2 0 0 1-4 0H9a2 2 0 0 1-4 0H3v-4a1 1 0 0 1 1-1z', 'M9 6V4h6v2'],
  tube: ['M12 3a9 9 0 1 0 0 18', 'M12 3a9 9 0 1 1 0 18', 'M4 12h16'],
  fox: ['M4 4l4 5h8l4-5v8c0 5-4 8-8 8s-8-3-8-8z', 'M9 13h.01M15 13h.01', 'M12 16l-1.5 1.5h3z'],
  owl: ['M12 3c-5 0-8 4-8 9s3 9 8 9 8-4 8-9-3-9-8-9z', 'M9 10a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM15 10a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z', 'M12 14l-1 2h2z', 'M5 5l3 3M19 5l-3 3'],
  cat: ['M5 4l3 4h8l3-4v9c0 4-3 7-7 7s-7-3-7-7z', 'M9 12h.01M15 12h.01', 'M3 14h4M17 14h4', 'M12 15l-1 1h2z'],
  violin: ['M10 3h4v6l2 2v3a4 4 0 0 1-8 0v-3l2-2z', 'M12 3v2', 'M12 14v6', 'M8 20h8', 'M20 2l-8 8'],
};

export function Icon({ name, size = 20, className = '', style, label, strokeWidth = 1.75 }: { name: IconName; size?: number; className?: string; style?: CSSProperties; label?: string; strokeWidth?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
      role={label ? 'img' : 'presentation'}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {ICON_PATHS[name].map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}

/** A glyph for embedding inside another SVG, centred at (x, y) with the given pixel size. */
export function Glyph({ name, x, y, size, color = 'currentColor', strokeWidth = 1.9 }: { name: IconName; x: number; y: number; size: number; color?: string; strokeWidth?: number }) {
  const s = size / 24;
  return (
    <g transform={`translate(${x - size / 2} ${y - size / 2}) scale(${s})`} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none">
      {ICON_PATHS[name].map((d, i) => (
        <path key={i} d={d} />
      ))}
    </g>
  );
}

export function Avatar({ id, size = 40, className = '', tone = 'light', photo }: { id: string; size?: number; className?: string; photo?: string; tone?: 'light' | 'dark' | 'brass' }) {
  const name = (id in ICON_PATHS ? id : 'detective') as IconName;
  const cls = tone === 'dark' ? 'bg-[#0a0a0a] text-brass border border-brass/60' : tone === 'brass' ? 'bg-brass text-[#1a1407]' : 'bg-night-3 text-ivory border border-line-dark';
  if (photo) return <img src={photo} alt="" width={size} height={size} draggable={false} className={`inline-block shrink-0 rounded-full object-cover ${className}`} style={{ width: size, height: size }} />;
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full ${cls} ${className}`} style={{ width: size, height: size }}>
      <Icon name={name} size={Math.round(size * 0.55)} />
    </span>
  );
}
