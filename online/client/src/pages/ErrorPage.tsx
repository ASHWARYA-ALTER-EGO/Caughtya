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
