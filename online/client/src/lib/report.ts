/** Sends uncaught browser errors to the server log so problems are noticed (no personal data, rate limited on the server). */
export function installErrorReporting() {
  let sent = 0;
  const send = (message: string, where = '', stack = '') => {
    if (sent++ >= 5) return;
    try {
      void fetch('/api/client-error', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message, where, stack }), keepalive: true });
    } catch {
      /* nothing more to do */
    }
  };
  window.addEventListener('error', (e) => send(e.message, `${e.filename}:${e.lineno}`, e.error?.stack ?? ''));
  window.addEventListener('unhandledrejection', (e) => send(String((e.reason as Error)?.message ?? e.reason), 'promise', (e.reason as Error)?.stack ?? ''));
}
