import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { SITE_NAME } from '../lib/config';
import { Icon, type IconName } from './icons';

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
    window.dispatchEvent(new Event('sy:notice-accepted'));
  };
  return (
    <div role="dialog" aria-modal="true" aria-label="Welcome" className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 p-3 sm:items-center">
      <div className="panel w-full max-w-md p-5">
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

const WELCOME = 'sy.welcome.v1';

const SLIDES: Array<{ icon: IconName; title: string; body: string }> = [
  { icon: 'mrx', title: 'One of you is Mr. X', body: 'Mr. X slips through London and hides. Everyone else is a detective, working together to close in on him.' },
  { icon: 'phone', title: 'Everyone plays on their own screen', body: 'Start a room, send the link, and your friends join from any phone or laptop. No board and no setup.' },
  { icon: 'badge', title: 'Level up as you play', body: 'Make a free profile to earn experience, achievements and hats, frames and titles. You can also play without one.' },
];

/**
 * A short first-visit tour, shown once on the home page after the notice is accepted. It explains the game in three
 * cards and ends on the two things a new player actually wants to do.
 */
export function Welcome() {
  const { pathname } = useLocation();
  const nav = useNavigate();
  const read = () => {
    try {
      return localStorage.getItem(KEY) === '1';
    } catch {
      return false;
    }
  };
  const [consented, setConsented] = useState(read);
  const [done, setDone] = useState(() => {
    try {
      return localStorage.getItem(WELCOME) === '1';
    } catch {
      return true;
    }
  });
  const [i, setI] = useState(0);
  useEffect(() => {
    const on = () => setConsented(read());
    window.addEventListener('sy:notice-accepted', on);
    return () => window.removeEventListener('sy:notice-accepted', on);
  }, []);
  if (done || !consented || pathname !== '/') return null;
  const finish = (to?: string) => {
    try {
      localStorage.setItem(WELCOME, '1');
    } catch {
      /* ignore */
    }
    setDone(true);
    if (to) nav(to);
  };
  const last = i === SLIDES.length - 1;
  const slide = SLIDES[i];
  return (
    <div role="dialog" aria-modal="true" aria-label="How it works" className="fixed inset-0 z-[95] flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center">
      <div className="panel w-full max-w-md p-5 text-center">
        <div className="flex items-center justify-between">
          <span className="eyebrow">How it works</span>
          <button className="text-sm font-semibold text-slate underline" onClick={() => finish()}>Skip</button>
        </div>
        <div className="relative mt-4 h-52">
          <AnimatePresence mode="wait">
            <motion.div key={i} className="absolute inset-0 flex flex-col items-center" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.22 }}>
              <span className="flex h-20 w-20 items-center justify-center rounded-full bg-[var(--lc-gold,#f2c230)] text-[#1a1407]"><Icon name={slide.icon} size={38} /></span>
              <h2 className="display mt-4 text-3xl leading-tight">{slide.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate">{slide.body}</p>
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="flex justify-center gap-1.5" aria-hidden>
          {SLIDES.map((_, n) => (
            <span key={n} className={`h-1.5 rounded-full transition-all ${n === i ? 'w-6 bg-[var(--lc-gold,#f2c230)]' : 'w-1.5 bg-white/25'}`} />
          ))}
        </div>
        {last ? (
          <div className="mt-5 grid gap-2">
            <button className="btn btn-primary w-full !min-h-[52px]" onClick={() => finish('/host')}>Start a game</button>
            <button className="btn btn-outline w-full" onClick={() => finish('/join')}>I have a room code</button>
          </div>
        ) : (
          <div className="mt-5 flex gap-2">
            {i > 0 && <button className="btn btn-outline" onClick={() => setI(i - 1)}>Back</button>}
            <button className="btn btn-primary flex-1 !min-h-[52px]" onClick={() => setI(i + 1)}>Next</button>
          </div>
        )}
      </div>
    </div>
  );
}
