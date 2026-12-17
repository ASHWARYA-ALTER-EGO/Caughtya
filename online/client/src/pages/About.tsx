import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ABOUT, type Person } from '../lib/about';
import { Icon } from '../components/icons';
import { hasSecret, unlockSecret } from '../lib/secret';
import { haptic } from '../lib/haptics';

/** A round picture that falls back to the person's initial when the file is missing. */
export function Face({ src, name, size }: { src?: string; name: string; size: number }) {
  const [bad, setBad] = useState(!src);
  return (
    <span className="about-face about-photo" style={{ width: size, height: Math.round(size * 1.25), fontSize: size * 0.4 }}>
      {bad ? name.slice(0, 1).toUpperCase() : <img src={src} alt={name} width={size} height={size} onError={() => setBad(true)} draggable={false} />}
    </span>
  );
}

export function PersonChip({ p, size }: { p: Person; size: number }) {
  const inner = (
    <>
      <Face src={p.photo} name={p.name} size={size} />
      <b>{p.name}</b>
      <small>{p.role}</small>
    </>
  );
  return p.link ? (
    <a href={p.link} target="_blank" rel="noopener noreferrer">{inner}</a>
  ) : (
    <div>{inner}</div>
  );
}

export default function About() {
  const [params] = useSearchParams();
  const found = params.get('found') === '1';
  const [fresh] = useState(() => found && !hasSecret());
  useEffect(() => {
    if (found) {
      unlockSecret();
      if (fresh) haptic('win');
    }
  }, [found, fresh]);
  return (
    <div className="about">
      <div className="about-wrap">
        <Link to="/" className="about-back" aria-label="Back to home">
          <Icon name="home" size={20} /> Home
        </Link>
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 140, damping: 20 }} className="about-card">
          <img className="about-tape" src="/art/s/tape.webp" alt="" draggable={false} />
          <Face src={ABOUT.maker.photo} name={ABOUT.maker.name} size={260} />
          
          <h1 className="display">{ABOUT.maker.name}</h1>
          {ABOUT.maker.role && <p className="about-role">{ABOUT.maker.role}</p>}
          {ABOUT.bio && <p className="about-bio">{ABOUT.bio}</p>}
          <div className="about-actions">
            {ABOUT.email && (
              <a className="btn btn-primary" href={`mailto:${ABOUT.email}`}>
                <Icon name="chat" size={18} /> Write to us
              </a>
            )}
            {ABOUT.maker.link && (
              <a className="btn btn-outline" href={ABOUT.maker.link} target="_blank" rel="noopener noreferrer">
                See the project
              </a>
            )}
          </div>
          {ABOUT.email && <p className="about-mail">{ABOUT.email}</p>}
        </motion.div>

        {ABOUT.crew.length > 0 && (
          <motion.section initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="about-crew">
            <div className="eyebrow">Contributors</div>
            <ul>
              {ABOUT.crew.map((c) => (
                <li key={c.name}>
                  <PersonChip p={c} size={112} />
                </li>
              ))}
            </ul>
          </motion.section>
        )}
      </div>

      <AnimatePresence>
        {fresh && (
          <motion.div className="egg-found" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={(e) => e.currentTarget.remove()} role="dialog" aria-label="Secret found">
            <motion.div initial={{ scale: 0.6, rotate: -8, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 14 }} className="egg-card">
              <motion.span animate={{ rotate: [0, -6, 6, 0] }} transition={{ repeat: Infinity, duration: 2.4 }} className="egg-badge">
                <Icon name="secret" size={64} />
              </motion.span>
              <h2 className="display">You found the secret</h2>
              <p>A golden egg badge is now yours. Pick it when you choose your badge on Start a game or Join.</p>
              <span className="egg-tap">Tap anywhere to close</span>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
