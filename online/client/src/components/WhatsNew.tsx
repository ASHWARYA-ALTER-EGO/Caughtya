import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

const KEY = 'sy.seenNew';
const VERSION = 'daily-modes-friends';

/** A one-time note about what changed since the last visit. Bump VERSION to show a new one. */
export function WhatsNew() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let seen = '';
    try {
      seen = localStorage.getItem(KEY) ?? '';
    } catch {
      /* storage blocked */
    }
    if (seen === VERSION) return;
    const t = window.setTimeout(() => setOpen(true), 2500);
    return () => clearTimeout(t);
  }, []);
  const close = () => {
    setOpen(false);
    try {
      localStorage.setItem(KEY, VERSION);
    } catch {
      /* storage blocked */
    }
  };
  if (!open) return null;
  return (
    <div role="status" className="whatsnew">
      <b>New</b>
      <ul>
        <li>Daily case: hunt the computer, or be Mr. X and fool it</li>
        <li>Five special game modes on the Create page</li>
        <li>Friend invite links in your Friends tab</li>
      </ul>
      <div className="whatsnew-row">
        <Link to="/daily" onClick={close} className="whatsnew-go">Try the daily case</Link>
        <button type="button" onClick={close}>Dismiss</button>
      </div>
    </div>
  );
}
