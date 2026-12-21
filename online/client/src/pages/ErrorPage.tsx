import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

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

/** Shown at /play when nobody is seated: an empty chair, a waiting hat, and three clear ways in. */
export function EmptySeat() {
  return (
    <main className="err-page">
      <div className="err-card es-card">
        <svg className="es-art" viewBox="0 0 320 190" aria-hidden>
          <ellipse cx="160" cy="170" rx="110" ry="10" fill="#000" opacity=".35" />
          <rect x="98" y="104" width="124" height="14" rx="7" fill="#f2c230" />
          <rect x="106" y="116" width="10" height="50" rx="4" fill="#d4b36f" />
          <rect x="204" y="116" width="10" height="50" rx="4" fill="#d4b36f" />
          <path d="M108 104 C108 60 118 40 160 40 C202 40 212 60 212 104" fill="none" stroke="#f2c230" strokeWidth="10" strokeLinecap="round" />
          <g className="es-hat">
            <ellipse cx="160" cy="22" rx="46" ry="8" fill="#0a110f" stroke="#eee9d7" strokeWidth="3" />
            <path d="M132 20 C134 -6 186 -6 188 20 Z" fill="#0a110f" stroke="#eee9d7" strokeWidth="3" />
            <rect x="133" y="12" width="54" height="7" fill="#f2c230" />
          </g>
          <g className="es-q" fill="#eee9d7"><text x="148" y="92" fontSize="40" fontWeight="800" fontFamily="Barlow Condensed, sans-serif">?</text></g>
        </svg>
        <p className="err-code">No seat yet</p>
        <h1 className="display">This chair is empty</h1>
        <p className="err-text">Join a friend with their room code, or open your own table and send them the link.</p>
        <div className="err-actions es-actions">
          <Link to="/join" className="pop-cta yellow">Join with a code</Link>
          <Link to="/host" className="btn btn-outline">Start a game</Link>
          <Link to="/learn" className="btn btn-outline">Learn on your own</Link>
        </div>
      </div>
    </main>
  );
}
