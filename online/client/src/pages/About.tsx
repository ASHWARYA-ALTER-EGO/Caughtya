import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ABOUT } from '../lib/about';
import { Icon } from '../components/icons';
import { hasSecret, unlockSecret } from '../lib/secret';
import { haptic } from '../lib/haptics';

/** A round picture that falls back to initials when the file is missing, so the page never shows a broken image. */
function Face({ src, name, size }: { src: string; name: string; size: number }) {
  const [bad, setBad] = useState(false);
  return (
    <span className="about-face" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {bad ? name.slice(0, 1).toUpperCase() : <img src={src} alt={name} width={size} height={size} onError={() => setBad(true)} draggable={false} />}
    </span>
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
          <Face src={ABOUT.photo} name={ABOUT.name} size={176} />
          <div className="eyebrow mt-4">About the maker</div>
          <h1 className="display">{ABOUT.name}</h1>
          <p className="about-role">{ABOUT.role}</p>
          <p className="about-bio">{ABOUT.bio}</p>
          <a className="btn btn-outline mt-2" href={ABOUT.link} target="_blank" rel="noopener noreferrer">
            See the project
          </a>
        </motion.div>

        {ABOUT.contributors.length > 0 && (
          <motion.section initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="about-crew">
            <div className="eyebrow">With help from</div>
            <ul>
              {ABOUT.contributors.map((c) => (
                <li key={c.name}>
                  <Face src={c.photo} name={c.name} size={56} />
                  <b>{c.name}</b>
                  <small>{c.role}</small>
                </li>
              ))}
            </ul>
          </motion.section>
        )}

        <p className="about-fine">Made in London colours. Thank you for playing.</p>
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
