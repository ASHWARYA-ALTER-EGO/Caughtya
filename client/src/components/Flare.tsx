/** Purely decorative pieces for the paper-collage theme. No state, no behaviour. */
export function Ticker() {
  const line = 'Taxi ✦ Bus ✦ Underground ✦ Where is Mr. X? ✦ Follow the tickets ✦ ';
  return (
    <div className="sy-ticker" aria-hidden="true">
      <div>
        <span>{line.repeat(3)}</span>
        <span>{line.repeat(3)}</span>
      </div>
    </div>
  );
}

export function Stamps() {
  return (
    <div className="sy-stamps" aria-hidden="true">
      <span className="sy-stamp sy-yellow">
        <svg viewBox="0 0 48 32"><path d="M20 3h8v4h6l5 9h4a2 2 0 012 2v8H3v-8a2 2 0 012-2h4l5-9h6zM16 10l-3 6h10v-6zm9 0v6h10l-3-6z" fillRule="evenodd" /><circle cx="12" cy="26" r="5" /><circle cx="36" cy="26" r="5" /></svg>
      </span>
      <span className="sy-stamp sy-pink">
        <svg viewBox="0 0 48 32"><path d="M5 2h38v24H5zM9 6v6h8V6zm11 0v6h8V6zm11 0v6h8V6zM9 16v6h8v-6zm11 0v6h8v-6zm11 0v6h8v-6z" fillRule="evenodd" /><circle cx="13" cy="27" r="4" /><circle cx="35" cy="27" r="4" /></svg>
      </span>
      <span className="sy-stamp sy-green">
        <svg viewBox="0 0 48 32"><path d="M14 1h20a4 4 0 014 4v18a4 4 0 01-4 4H14a4 4 0 01-4-4V5a4 4 0 014-4zm1 6v8h18V7zm1 12v4h4v-4zm12 0v4h4v-4z" fillRule="evenodd" /><path d="M15 27l-5 5h5l4-5zm18 0l5 5h-5l-4-5z" /></svg>
      </span>
    </div>
  );
}

/** Mr. X's footprints: a trail of shoe prints that walks across the page, fades, and starts again somewhere else. */
export function Footprints({ className = '' }: { className?: string }) {
  const steps = Array.from({ length: 14 }, (_, i) => i);
  return (
    <div className={`sy-feet ${className}`} aria-hidden="true">
      {[0, 1].map((trail) => (
        <div key={trail} className={`sy-feet-trail t${trail}`}>
          {steps.map((i) => (
            <svg key={i} viewBox="0 0 20 34" className="sy-foot" style={{ ['--i' as string]: i, left: `${i * 7.2}%`, top: `${(i % 2 ? 0 : 22) + Math.sin(i / 2.4) * 30}px` }}>
              <path d="M10 1c5 0 8 5 8 12 0 6-3 9-8 9s-8-3-8-9C2 6 5 1 10 1zM5 25h10a3 3 0 013 3v1c0 3-4 4-8 4s-8-1-8-4v-1a3 3 0 013-3z" />
            </svg>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Four big letter tiles over one real input, so typing, pasting and the phone keyboard all just work. */
export function CodeTiles({ value, onChange, autoFocus = false, label = 'Room code' }: { value: string; onChange: (v: string) => void; autoFocus?: boolean; label?: string }) {
  return (
    <label className="sy-tiles">
      <span className="sr-only">{label}</span>
      <input
        value={value}
        maxLength={4}
        autoFocus={autoFocus}
        inputMode="text"
        autoCapitalize="characters"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => onChange(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4))}
      />
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className={`sy-tile ${value[i] ? 'is-full' : ''} ${i === Math.min(value.length, 3) ? 'is-next' : ''}`} aria-hidden="true">
          {value[i] ? <b key={value[i] + i}>{value[i]}</b> : null}
        </span>
      ))}
    </label>
  );
}

/** A rubber stamp that thumps onto the screen: used when you join a game. */
export function StampBurst({ text, sub }: { text: string; sub?: string }) {
  return (
    <div className="sy-stampburst" role="status">
      <div className="sy-stampburst-ink">
        <b>{text}</b>
        {sub && <small>{sub}</small>}
      </div>
    </div>
  );
}

/** Little paper shards that burst from wherever you tap on the menu screens. One listener, no React renders. */
export function installTapSparks() {
  if (typeof window === 'undefined' || (window as unknown as { __sySparks?: boolean }).__sySparks) return;
  (window as unknown as { __sySparks?: boolean }).__sySparks = true;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['#ffe500', '#ff287f', '#00503a', '#11100f'];
  window.addEventListener(
    'pointerdown',
    (e) => {
      const t = e.target as HTMLElement | null;
      if (!t?.closest?.('.sy, .syk') || t.closest('.map-stage, input, textarea, select')) return;
      const root = document.createElement('div');
      root.className = 'sy-sparks';
      root.style.left = `${e.clientX}px`;
      root.style.top = `${e.clientY}px`;
      for (let i = 0; i < 7; i++) {
        const s = document.createElement('i');
        const a = (Math.PI * 2 * i) / 7 + Math.random() * 0.5;
        const d = 26 + Math.random() * 22;
        s.style.setProperty('--dx', `${Math.cos(a) * d}px`);
        s.style.setProperty('--dy', `${Math.sin(a) * d}px`);
        s.style.setProperty('--r', `${Math.random() * 360}deg`);
        s.style.background = colors[i % colors.length];
        root.appendChild(s);
      }
      document.body.appendChild(root);
      window.setTimeout(() => root.remove(), 650);
    },
    { passive: true },
  );
}
