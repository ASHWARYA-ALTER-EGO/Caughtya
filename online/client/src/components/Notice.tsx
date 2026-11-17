import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { SITE_NAME } from '../lib/config';

const KEY = 'sy.notice.v2';
const OPEN_PATHS = ['/privacy', '/terms', '/safety', '/support'];

/** First-visit welcome: age confirmation and a plain-language privacy summary. Nothing in the game runs until it is accepted. */
export function PrivacyNotice() {
  const { pathname } = useLocation();
  const [ok, setOk] = useState(() => {
    try {
      return localStorage.getItem(KEY) === '1';
    } catch {
      return false;
    }
  });
  const [age, setAge] = useState(false);
  if (ok || OPEN_PATHS.includes(pathname)) return null;
  const accept = () => {
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      /* storage blocked: the notice returns next visit */
    }
    setOk(true);
  };
  return (
    <div role="dialog" aria-modal="true" aria-label="Welcome" className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 p-3 sm:items-center">
      <div className="w-full max-w-md border-[4px] border-[#11100f] bg-[#fffaf0] p-5 text-[#11100f] shadow-[8px_8px_0_#ffd600]">
        <h2 className="display text-3xl">Welcome to {SITE_NAME}</h2>
        <p className="mt-2 text-sm font-semibold leading-relaxed">
          No ads and no tracking. We only save your nickname, seat and settings on this device so the game works, and rooms are deleted soon after everyone leaves. Read the <Link to="/privacy" className="underline">privacy page</Link>, <Link to="/terms" className="underline">terms</Link> and <Link to="/safety" className="underline">safety tips</Link>.
        </p>
        <label className="mt-4 flex items-start gap-3 text-sm font-bold">
          <input type="checkbox" className="mt-0.5 h-6 w-6 shrink-0" checked={age} onChange={(e) => setAge(e.target.checked)} />
          <span>I am 13 or older, or I am playing with a parent or guardian, and I agree to the terms.</span>
        </label>
        <button className="btn btn-primary mt-4 w-full !min-h-[52px] text-lg" disabled={!age} onClick={accept}>
          Agree and play
        </button>
      </div>
    </div>
  );
}
