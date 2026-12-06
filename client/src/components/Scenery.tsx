import { Link } from 'react-router-dom';
import { GAME_NAME } from '../lib/brand';

/** Small deterministic generator so the map is drawn the same way every time. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const R = rng(7);
// Streets: a loose web of short and long lines, drawn once.
const STREETS = Array.from({ length: 74 }, () => {
  const x = R() * 1600;
  const y = R() * 1000;
  const a = R() * Math.PI;
  const len = 120 + R() * 380;
  return { x1: x, y1: y, x2: x + Math.cos(a) * len, y2: y + Math.sin(a) * len, w: 0.7 + R() * 1.3 };
});
const SPOKES = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2 + 0.2;
  return { x2: 800 + Math.cos(a) * 1100, y2: 520 + Math.sin(a) * 1100 };
});
const TICKS = Array.from({ length: 38 }, (_, i) => i * 40);
const RIVER = 'M-60 650 C140 600 250 710 420 665 S650 520 770 565 S910 710 1050 645 S1250 470 1410 525 S1570 605 1700 545';

/** An antique map of the city, drawn as one static SVG: river, parks, streets, railways, labels and route pins. */
export function MapDrawing() {
  return (
    <svg className="map-drawing" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <g fill="#304C3B" fillOpacity="0.2" stroke="#304C3B" strokeOpacity="0.45" strokeWidth="1.2">
        <path d="M180 250 Q260 190 400 215 Q470 260 430 330 Q330 380 220 345 Q150 310 180 250Z" />
        <path d="M900 170 Q990 140 1070 185 Q1100 240 1030 270 Q940 285 890 240 Q870 200 900 170Z" />
        <path d="M560 470 Q620 440 690 470 Q700 520 650 540 Q580 540 560 470Z" />
        <path d="M1180 700 Q1260 660 1350 700 Q1380 770 1300 800 Q1210 800 1180 700Z" />
      </g>
      <g stroke="#795137" strokeLinecap="round" fill="none" opacity="0.3">
        {SPOKES.map((s, i) => (
          <line key={i} x1="800" y1="520" x2={s.x2} y2={s.y2} strokeWidth="0.8" />
        ))}
        {STREETS.map((s, i) => (
          <line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} strokeWidth={s.w} />
        ))}
        <circle cx="800" cy="520" r="190" strokeDasharray="3 6" />
        <circle cx="800" cy="520" r="360" strokeDasharray="3 6" />
        <circle cx="800" cy="520" r="560" strokeDasharray="3 6" />
      </g>
      <path d={RIVER} fill="none" stroke="#273B50" strokeOpacity="0.3" strokeWidth="40" strokeLinecap="round" />
      <path d={RIVER} fill="none" stroke="#E8D3AA" strokeOpacity="0.35" strokeWidth="26" strokeLinecap="round" />
      <path d={RIVER} fill="none" stroke="#273B50" strokeOpacity="0.4" strokeWidth="1" strokeDasharray="14 10" strokeLinecap="round" />
      <g fill="none" stroke="#762D32" strokeOpacity="0.7">
        {['M-40 380 C300 360 520 430 800 390 S1300 300 1650 340', 'M300 -20 C380 260 520 380 760 520 S1060 840 1180 1030', 'M1480 -20 C1390 200 1240 330 1090 450 S880 560 680 880'].map((d) => (
          <g key={d}>
            <path d={d} strokeWidth="1.6" />
            <path d={d} strokeWidth="7" strokeDasharray="1.6 9" />
          </g>
        ))}
      </g>
      <path d="M270 780 Q520 600 800 520 T1330 330" fill="none" stroke="#762D32" strokeWidth="2.6" strokeDasharray="1 8" strokeLinecap="round" />
      <g fill="#762D32" fillOpacity="0.85">
        {[
          [270, 780],
          [800, 520],
          [1330, 330],
          [1030, 760],
        ].map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            <ellipse cx="3" cy="3" rx="9" ry="3.5" fill="#000" fillOpacity="0.25" />
            <circle cx="0" cy="-12" r="8" />
            <path d="M-3 -6 L0 6 L3 -6Z" />
            <circle cx="-2.5" cy="-15" r="2.3" fill="#fff" fillOpacity="0.45" />
          </g>
        ))}
      </g>
      <g fontFamily="'IM Fell English', Georgia, serif" fill="#4a2f1d" fillOpacity="0.7" fontStyle="italic" letterSpacing="5">
        <text x="940" y="600" fontSize="22" transform="rotate(-14 940 600)">
          River Thames
        </text>
        <text x="250" y="300" fontSize="19">
          Hyde Park
        </text>
        <text x="1010" y="225" fontSize="19">
          Regent&apos;s Park
        </text>
        <text x="380" y="830" fontSize="18">
          Southwark
        </text>
        <text x="520" y="1010" fontSize="16" letterSpacing="9">
          METROPOLITAN DISTRICT
        </text>
      </g>
      <g stroke="#795137" strokeOpacity="0.6" strokeWidth="1">
        <rect x="26" y="26" width="1548" height="948" fill="none" />
        <rect x="38" y="38" width="1524" height="924" fill="none" strokeOpacity="0.4" />
        {TICKS.map((x) => (
          <g key={x}>
            <line x1={x + 40} y1="26" x2={x + 40} y2="38" />
            <line x1={x + 40} y1="962" x2={x + 40} y2="974" />
          </g>
        ))}
      </g>
    </svg>
  );
}

/** Brass compass: shaded ring, engraved ticks, a rose in the house colours and a needle. */
export function Compass({ className = '' }: { className?: string }) {
  const ticks = Array.from({ length: 72 }, (_, i) => i);
  return (
    <svg className={`compass ${className}`} viewBox="0 0 220 220" aria-hidden>
      <defs>
        <linearGradient id="brass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6dc94" />
          <stop offset="0.35" stopColor="#b58a43" />
          <stop offset="0.7" stopColor="#8a6428" />
          <stop offset="1" stopColor="#d9b569" />
        </linearGradient>
        <linearGradient id="brass2" x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e9c978" />
          <stop offset="0.5" stopColor="#7c5a22" />
          <stop offset="1" stopColor="#c99f52" />
        </linearGradient>
        <radialGradient id="face" cx="0.4" cy="0.35" r="0.8">
          <stop offset="0" stopColor="#f3e4bf" />
          <stop offset="1" stopColor="#d9bf8a" />
        </radialGradient>
      </defs>
      <ellipse cx="116" cy="124" rx="100" ry="94" fill="#000" opacity="0.28" />
      <circle cx="110" cy="110" r="102" fill="url(#brass)" />
      <circle cx="110" cy="110" r="92" fill="url(#brass2)" />
      <circle cx="110" cy="110" r="84" fill="url(#face)" stroke="#6b4a1d" strokeWidth="1.5" />
      <g stroke="#4a2f1d">
        {ticks.map((i) => {
          const a = (i / 72) * Math.PI * 2;
          const major = i % 18 === 0;
          const mid = i % 9 === 0;
          const r2 = major ? 70 : mid ? 74 : 78;
          return <line key={i} x1={110 + Math.sin(a) * 84} y1={110 - Math.cos(a) * 84} x2={110 + Math.sin(a) * r2} y2={110 - Math.cos(a) * r2} strokeWidth={major ? 1.8 : 0.8} />;
        })}
      </g>
      <path d="M110 22 L120 100 L110 110 L100 100Z" fill="#762D32" />
      <path d="M110 198 L100 120 L110 110 L120 120Z" fill="#273B50" />
      <path d="M22 110 L100 100 L110 110 L100 120Z" fill="#273B50" />
      <path d="M198 110 L120 120 L110 110 L120 100Z" fill="#762D32" />
      <path d="M48 48 L104 98 L110 110 L98 104Z M172 48 L122 98 L110 110 L116 98Z M48 172 L98 122 L110 110 L104 122Z M172 172 L122 122 L110 110 L122 116Z" fill="#B58A43" stroke="#6b4a1d" strokeWidth="0.6" />
      <g fontFamily="'Playfair Display', Georgia, serif" fontWeight="800" fontSize="14" textAnchor="middle" fill="#3b2415">
        <text x="110" y="45">N</text>
        <text x="110" y="185">S</text>
        <text x="40" y="115">W</text>
        <text x="180" y="115">E</text>
      </g>
      <circle cx="110" cy="110" r="7" fill="url(#brass)" stroke="#6b4a1d" />
      <circle cx="110" cy="110" r="2.2" fill="#3b2415" />
      <ellipse cx="82" cy="66" rx="46" ry="22" fill="#fff" opacity="0.14" transform="rotate(-28 82 66)" />
    </svg>
  );
}

/** A crown over a quartered shield, flanked by laurel. An original design, not a copy of any real coat of arms. */
export function Crest({ className = '' }: { className?: string }) {
  return (
    <svg className={`crest ${className}`} viewBox="0 0 160 170" aria-hidden>
      <defs>
        <linearGradient id="cgold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f0d48a" />
          <stop offset="0.5" stopColor="#b58a43" />
          <stop offset="1" stopColor="#8a6428" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="#304C3B" strokeWidth="3" strokeLinecap="round">
        <path d="M30 150 Q8 110 24 66" />
        <path d="M130 150 Q152 110 136 66" />
      </g>
      <g fill="#304C3B">
        {[
          [22, 128],
          [14, 108],
          [14, 88],
          [20, 70],
        ].map(([x, y], i) => (
          <g key={i}>
            <ellipse cx={x} cy={y} rx="9" ry="4.5" transform={`rotate(-40 ${x} ${y})`} />
            <ellipse cx={160 - x} cy={y} rx="9" ry="4.5" transform={`rotate(40 ${160 - x} ${y})`} />
          </g>
        ))}
      </g>
      <path d="M46 40 L52 18 L66 32 L80 10 L94 32 L108 18 L114 40Z" fill="url(#cgold)" stroke="#6b4a1d" strokeWidth="1.2" />
      <rect x="46" y="40" width="68" height="12" rx="2" fill="#762D32" stroke="#6b4a1d" strokeWidth="1.2" />
      <g fill="#f3e4bf">
        <circle cx="52" cy="17" r="3" />
        <circle cx="80" cy="9" r="3.4" />
        <circle cx="108" cy="17" r="3" />
        <circle cx="60" cy="46" r="2.2" />
        <circle cx="80" cy="46" r="2.2" />
        <circle cx="100" cy="46" r="2.2" />
      </g>
      <path d="M36 62 H124 V108 Q124 144 80 162 Q36 144 36 108Z" fill="#E8D3AA" stroke="url(#cgold)" strokeWidth="5" />
      <path d="M40 66 H80 V158 Q40 142 40 108Z" fill="#762D32" />
      <path d="M80 66 H120 V108 Q120 142 80 158Z" fill="#273B50" />
      <path d="M40 98 H120 M80 66 V158" stroke="url(#cgold)" strokeWidth="3" />
      <g fill="none" stroke="#f3e4bf" strokeWidth="3" strokeLinecap="round">
        <circle cx="60" cy="82" r="8" />
        <path d="M66 88 L74 96" />
        <circle cx="100" cy="80" r="5.5" strokeWidth="2.6" />
        <path d="M100 86 V104 M100 96 H106 M100 102 H105" strokeWidth="2.6" />
        <path d="M92 114 H108 V134 H92Z" strokeWidth="2.4" />
      </g>
      <path d="M54 126 L60 114 L66 126 L72 114 L74 130 H52Z" fill="#B58A43" />
    </svg>
  );
}

/** A burgundy wax seal with a raised ring and an initial. */
export function Seal({ letter, className = '' }: { letter?: string; className?: string }) {
  const pts = Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * Math.PI * 2;
    const r = 44 + (i % 2 ? 4 : -1) + Math.sin(i * 1.7) * 3;
    return `${(50 + Math.cos(a) * r).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}`;
  }).join(' ');
  return (
    <svg className={`seal ${className}`} viewBox="0 0 100 100" aria-hidden>
      <defs>
        <radialGradient id="wax" cx="0.35" cy="0.3" r="0.9">
          <stop offset="0" stopColor="#a8434a" />
          <stop offset="0.6" stopColor="#762D32" />
          <stop offset="1" stopColor="#4d1a1f" />
        </radialGradient>
      </defs>
      <polygon points={pts} fill="#000" opacity="0.3" transform="translate(3 4)" />
      <polygon points={pts} fill="url(#wax)" />
      <circle cx="50" cy="50" r="31" fill="none" stroke="#4d1a1f" strokeWidth="2.5" />
      <text x="50" y="63" textAnchor="middle" fontFamily="'Playfair Display', Georgia, serif" fontWeight="900" fontSize="38" fill="#4d1a1f" stroke="#c16a70" strokeWidth="0.6" strokeOpacity="0.6">
        {(letter ?? GAME_NAME[0] ?? 'S').toUpperCase()}
      </text>
    </svg>
  );
}

/** A thin rule with a diamond in the middle. */
export function Ornament({ className = '' }: { className?: string }) {
  return (
    <div className={`ornament ${className}`} aria-hidden>
      <i />
      <b />
      <i />
    </div>
  );
}

/** The desk behind every menu screen: the map, ageing at the edges, a brass compass in the corner. */
export function PopBackdrop() {
  return (
    <div className="pop-backdrop" aria-hidden>
      <MapDrawing />
      <div className="paper-age" />
      <Compass className="desk-compass" />
    </div>
  );
}

/** The game's name as a small engraved line with a seal. Links home. */
export function Wordmark() {
  return (
    <Link to="/" className="wm-collage" aria-label={`${GAME_NAME}, home`}>
      Scotland <span>Yard</span>
    </Link>
  );
}

/** The title block: crest, the name, a rule and the tagline. */
export function TitleBlock({ tagline = 'A multiplayer detective chase' }: { tagline?: string }) {
  return (
    <div className="title-block">
      <Crest />
      <h1 className="main-title">{GAME_NAME}</h1>
      <Ornament />
      <p className="tagline">{tagline}</p>
    </div>
  );
}
