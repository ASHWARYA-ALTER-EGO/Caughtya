import { Component, useState, type ErrorInfo, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';

/** A dead-end route: the game's own way of saying a page is missing or something broke. */
function DeadEnd() {
  return (
    <svg className="err-route" viewBox="0 0 320 120" aria-hidden>
      <path d="M10 88 C60 88 70 30 120 30 S190 90 230 70" fill="none" stroke="#f2c230" strokeWidth="6" strokeLinecap="round" />
      <path d="M230 70 L262 54" fill="none" stroke="#f2c230" strokeWidth="6" strokeLinecap="round" strokeDasharray="2 12" />
      {[ [10, 88], [120, 30], [230, 70] ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="9" fill="#0a110f" stroke="#eee9d7" strokeWidth="3" />
      ))}
      <g transform="translate(268 44)" stroke="#ff5547" strokeWidth="5" strokeLinecap="round">
        <path d="M-9 -9 L9 9 M9 -9 L-9 9" />
      </g>
    </svg>
  );
}

export function ErrorScreen({ title, text, code, onRetry }: { title: string; text: string; code?: string; onRetry?: () => void }) {
  return (
    <main className="err-page" role="alert">
      <div className="err-card">
        <DeadEnd />
        {code && <p className="err-code">{code}</p>}
        <h1 className="display">{title}</h1>
        <p className="err-text">{text}</p>
        <div className="err-actions">
          {onRetry ? (
            <button type="button" className="pop-cta yellow" onClick={onRetry}>Reload the page</button>
          ) : (
            <Link to="/host" className="pop-cta yellow">Start a game</Link>
          )}
          <a href="/" className="btn btn-outline">Back to home</a>
        </div>
      </div>
    </main>
  );
}

/** Shown for any address the game does not have. */
export function NotFound() {
  return <ErrorScreen code="Error 404" title="Wrong turn" text="That page is not on the map. The link may be old or mistyped." />;
}

/** Catches a crash while drawing a screen, so people see a way out instead of a blank page. */
export class CrashGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    try {
      void fetch('/api/client-error', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: String(error?.message ?? error), where: 'render', stack: String(info.componentStack ?? '').slice(0, 1500) }), keepalive: true });
    } catch {
      /* nothing more to do */
    }
  }
  render() {
    if (this.state.failed) {
      return <ErrorScreen code="Error" title="Something went wrong" text="The game hit a problem drawing this screen. Your seat in a room is kept, so reloading usually puts you back." onRetry={() => window.location.reload()} />;
    }
    return this.props.children;
  }
}

/** Shown at /play when nobody is seated: the way in is a ticket stub you fill with a room code. */
export function EmptySeat() {
  const nav = useNavigate();
  const [code, setCode] = useState('');
  const go = (e: FormEvent) => {
    e.preventDefault();
    if (code.length >= 4) nav(`/join/${code}`);
  };
  return (
    <main className="es-page">
      <div className="es-wrap">
        <svg className="es-art" viewBox="0 0 320 230" aria-hidden>
          <defs>
            <linearGradient id="es-beam" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#f2c230" stopOpacity=".34" />
              <stop offset="1" stopColor="#f2c230" stopOpacity=".02" />
            </linearGradient>
            <linearGradient id="es-wood" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#a8742f" />
              <stop offset=".5" stopColor="#d2a257" />
              <stop offset="1" stopColor="#8d5f26" />
            </linearGradient>
            <linearGradient id="es-cush" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#f6cf4a" />
              <stop offset="1" stopColor="#d9a514" />
            </linearGradient>
            <linearGradient id="es-felt" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#2a3a33" />
              <stop offset="1" stopColor="#101a16" />
            </linearGradient>
          </defs>
          <polygon points="150,0 170,0 262,205 58,205" fill="url(#es-beam)" />
          <ellipse cx="160" cy="205" rx="104" ry="12" fill="#f2c230" opacity=".16" />
          <ellipse cx="160" cy="206" rx="70" ry="7" fill="#000" opacity=".4" />
          {/* back legs and uprights */}
          <rect x="104" y="64" width="9" height="142" rx="4.5" fill="url(#es-wood)" />
          <rect x="207" y="64" width="9" height="142" rx="4.5" fill="url(#es-wood)" />
          {/* curved top rail and slats */}
          <path d="M100 70 Q160 38 220 70 L220 82 Q160 52 100 82 Z" fill="url(#es-wood)" />
          <rect x="128" y="64" width="6" height="64" rx="3" fill="#b98439" />
          <rect x="157" y="58" width="6" height="70" rx="3" fill="#b98439" />
          <rect x="186" y="64" width="6" height="64" rx="3" fill="#b98439" />
          {/* seat, front legs */}
          <rect x="116" y="158" width="9" height="48" rx="4.5" fill="url(#es-wood)" />
          <rect x="195" y="158" width="9" height="48" rx="4.5" fill="url(#es-wood)" />
          <rect x="96" y="128" width="128" height="14" rx="5" fill="#8d5f26" />
          <rect x="92" y="114" width="136" height="22" rx="10" fill="url(#es-cush)" />
          <path d="M104 120 Q160 112 216 120" stroke="#fff" strokeOpacity=".35" strokeWidth="2" fill="none" strokeLinecap="round" />
          {/* the hat waiting on the seat */}
          <g className="es-hat">
            <ellipse cx="160" cy="112" rx="50" ry="9" fill="url(#es-felt)" stroke="#eee9d7" strokeOpacity=".5" strokeWidth="1.5" />
            <path d="M128 110 C126 78 142 70 160 72 C178 70 194 78 192 110 Z" fill="url(#es-felt)" stroke="#eee9d7" strokeOpacity=".5" strokeWidth="1.5" />
            <path d="M146 74 Q160 84 174 74" stroke="#000" strokeOpacity=".5" strokeWidth="2.5" fill="none" strokeLinecap="round" />
            <path d="M128 105 Q160 114 192 105 L192 98 Q160 107 128 98 Z" fill="#f2c230" />
          </g>
          {/* a magnifying glass leaning on the chair */}
          <g className="es-lens" transform="translate(236 150) rotate(18)">
            <circle cx="0" cy="0" r="17" fill="#9ad6e422" stroke="#eee9d7" strokeWidth="4" />
            <path d="M-8 -6 Q-3 -11 3 -9" stroke="#fff" strokeOpacity=".7" strokeWidth="2.5" fill="none" strokeLinecap="round" />
            <rect x="-3.5" y="17" width="7" height="34" rx="3.5" fill="url(#es-wood)" />
          </g>
        </svg>
        <p className="es-eyebrow">Seat 00</p>
        <h1 className="es-title">No seat at the table</h1>
        <p className="es-text">Somebody has to deal you in. Type the room code they sent you.</p>
        <form className="es-ticket" onSubmit={go}>
          <span className="es-tape" aria-hidden />
          <label htmlFor="es-code" className="es-label">Room code</label>
          <input
            id="es-code"
            className="es-input"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
            placeholder="K7M2QX"
            inputMode="text"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            maxLength={6}
          />
          <div className="es-perf" aria-hidden />
          <button type="submit" className="es-go" disabled={code.length < 4}>Take the seat</button>
        </form>
        <p className="es-alt">
          No code? <Link to="/host">Open your own table</Link> or <Link to="/learn">practise alone</Link>.
        </p>
      </div>
    </main>
  );
}
