import type { ReactNode } from 'react';

const INK = '#16110a';
const CREAM = '#f6efdc';

/** Each emote is a little printed sticker: a coloured disc, a cream rim and a hand-inked picture. */
const ART: Record<string, { bg: string; draw: ReactNode }> = {
  cheer: {
    bg: '#f7c61c',
    draw: (
      <g fill={CREAM} stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        <path d="M14 22l14 4-4 18-8 2z" transform="rotate(-8 20 34)" />
        <path d="M50 22l-14 4 4 18 8 2z" transform="rotate(8 44 34)" />
        <path d="M26 12l1 5M32 9v6M38 12l-1 5" fill="none" />
      </g>
    ),
  },
  gasp: {
    bg: '#ff8a5c',
    draw: (
      <g stroke={INK} strokeWidth="3" strokeLinecap="round">
        <circle cx="22" cy="26" r="6" fill={CREAM} />
        <circle cx="42" cy="26" r="6" fill={CREAM} />
        <circle cx="22" cy="27" r="2.2" fill={INK} stroke="none" />
        <circle cx="42" cy="27" r="2.2" fill={INK} stroke="none" />
        <ellipse cx="32" cy="45" rx="6" ry="8" fill={INK} />
        <path d="M13 15q5-5 11-3M51 15q-5-5-11-3" fill="none" />
      </g>
    ),
  },
  laugh: {
    bg: '#46d08a',
    draw: (
      <g stroke={INK} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M15 22q5-6 10 0M39 22q5-6 10 0" fill="none" />
        <path d="M16 36q16 18 32 0z" fill={CREAM} />
        <path d="M22 40h20" fill="none" />
        <path d="M9 30q-2 6 1 9M55 30q2 6-1 9" fill="none" />
      </g>
    ),
  },
  clap: {
    bg: '#5aa2ff',
    draw: (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        <path d="M22 34l-6 18 8-4 4 6 4-17z" fill="#e8483c" />
        <path d="M42 34l6 18-8-4-4 6-4-17z" fill="#e8483c" />
        <path d="M32 10l5.5 11 12 1.7-8.7 8.4 2 12L32 37.5 21.2 43.100l2-12-8.700-8.400 12-1.700z" fill="#f7c61c" transform="translate(0 -1) scale(.95) translate(1.6 0)" />
      </g>
    ),
  },
  oops: {
    bg: '#d9a35b',
    draw: (
      <g stroke={INK} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 46h30q8 0 8-8" fill="none" />
        <path d="M12 46q-2-6 4-6h22" fill={CREAM} />
        <circle cx="34" cy="30" r="13" fill={CREAM} />
        <path d="M34 30m-6 0a6 6 0 1 1 6 6 3 3 0 1 1 3-3" fill="none" />
        <path d="M13 40l-4-8M18 40l-1-9" fill="none" />
      </g>
    ),
  },
  nice: {
    bg: '#e8483c',
    draw: (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        <path d="M16 44h32" fill="none" />
        <rect x="21" y="14" width="22" height="30" rx="2" fill="#2a2318" />
        <path d="M21 36h22" stroke="#f7c61c" strokeWidth="5" fill="none" />
        <path d="M12 46q20 8 40 0" fill="none" />
      </g>
    ),
  },
  gotcha: {
    bg: '#8fe0c8',
    draw: (
      <g stroke={INK} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="28" cy="28" r="13" fill={CREAM} />
        <path d="M37 38l14 14" fill="none" strokeWidth="5" />
        <path d="M18 28q10-9 20 0q-10 9-20 0z" fill="none" strokeWidth="2.6" />
        <circle cx="28" cy="28" r="3" fill={INK} />
      </g>
    ),
  },
  tea: {
    bg: '#f4a6c0',
    draw: (
      <g stroke={INK} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 30h28v8q0 10-14 10t-14-10z" fill={CREAM} />
        <path d="M42 33q10-2 8 5t-10 5" fill="none" />
        <path d="M10 52h36" fill="none" />
        <path d="M22 24q-4-5 0-9M30 24q-4-5 0-9M38 24q-4-5 0-9" fill="none" />
      </g>
    ),
  },
  fire: {
    bg: '#ffb22e',
    draw: (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        <path d="M32 9c3 9 14 13 14 27a14 14 0 0 1-28 0c0-6 3-9 6-12 0 5 3 7 5 7-2-8 0-15 3-22z" fill="#e8483c" />
        <path d="M32 30c2 5 7 7 7 13a7 7 0 0 1-14 0c0-4 4-6 7-13z" fill="#ffe27a" />
      </g>
    ),
  },
  fog: {
    bg: '#b8c4d6',
    draw: (
      <g stroke={INK} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 34a9 9 0 0 1 4-16 11 11 0 0 1 21 3 8 8 0 0 1 1 13z" fill={CREAM} />
        <path d="M14 42h30M20 49h30" fill="none" />
      </g>
    ),
  },
  brolly: {
    bg: '#2f7ae0',
    draw: (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        <path d="M9 32q3-20 23-21 20 1 23 21-7-6-12 0-6-6-11 0-5-6-11 0-6-6-12 0z" fill="#e8483c" />
        <path d="M32 32v17q0 6-6 5" fill="none" />
      </g>
    ),
  },
  crown: {
    bg: '#7b5cd6',
    draw: (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        <path d="M13 44l-3-22 13 10 9-16 9 16 13-10-3 22z" fill="#f7c61c" />
        <path d="M13 50h38" fill="none" />
        <circle cx="32" cy="38" r="2.6" fill="#e8483c" stroke="none" />
      </g>
    ),
  },
  taunt: { bg: '#9aa3a0', draw: <g stroke={INK} strokeWidth="3" fill={CREAM}><circle cx="32" cy="30" r="12" /><path d="M22 52q10-8 20 0" fill="none" /></g> },
};

export function EmoteArt({ kind, size = 44 }: { kind: string; size?: number }) {
  const a = ART[kind] ?? ART.cheer;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="shrink-0" style={{ filter: 'drop-shadow(0 3px 3px rgb(0 0 0 / .35))' }}>
      <defs>
        <pattern id={`ht-${kind}`} width="4" height="4" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r=".8" fill="#0000001f" />
        </pattern>
      </defs>
      <circle cx="32" cy="32" r="30" fill={CREAM} />
      <circle cx="32" cy="32" r="27" fill={a.bg} />
      <circle cx="32" cy="32" r="27" fill={`url(#ht-${kind})`} />
      <circle cx="32" cy="32" r="24.5" fill="none" stroke={INK} strokeOpacity=".5" strokeWidth="1" strokeDasharray="2 3" />
      {a.draw}
    </svg>
  );
}
