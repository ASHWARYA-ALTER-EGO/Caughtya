import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ABOUT } from '../lib/about';
import { Icon } from '../components/icons';
import { Face, PersonChip } from './About';
import { hasBooth, unlockBooth } from '../lib/secret';
import { call, useAccount } from '../lib/account';
import { haptic } from '../lib/haptics';

/** The second secret: found by tapping the red telephone box. Everyone who helped, on one page. */
export default function Crew() {
  const [params] = useSearchParams();
  const found = params.get('found') === '1';
  const [fresh] = useState(() => found && !hasBooth());
  const { token } = useAccount();
  const [gift, setGift] = useState<'none' | 'given' | 'needs-card'>('none');
  useEffect(() => {
    if (!found) return;
    unlockBooth();
    if (fresh) haptic('win');
    if (!token) {
      setGift('needs-card');
      return;
    }
    void call('/api/secret/booth', {}, token).then((r) => setGift(r.ok ? 'given' : 'needs-card'));
  }, [found, fresh, token]);
  const everyone = [ABOUT.maker, ...ABOUT.crew];
  return (
    <div className="about">
      <div className="about-wrap">
        <Link to="/" className="about-back">
          <Icon name="home" size={20} /> Home
        </Link>
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} className="about-card">
          <img className="about-tape" src="/art/s/booth.webp" alt="" draggable={false} style={{ width: 70, top: -50 }} />
          <div className="eyebrow">You rang? Here is the crew</div>
          <h1 className="display">The people behind Caughtya</h1>
          <ul className="crew-grid">
            {everyone.map((p, i) => (
              <motion.li key={p.name} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 + i * 0.07, type: 'spring', stiffness: 260, damping: 18 }}>
                <PersonChip p={p} size={i === 0 ? 150 : 110} />
              </motion.li>
            ))}
          </ul>
          {found && gift === 'given' && (
            <div className="booth-prize" role="status">
              <b>Exclusive unlocked</b>
              <span>The Telephone box frame and the title "Line to the Yard". Wear them from Profile, then Wardrobe. Only people who find this have them.</span>
            </div>
          )}
          {found && gift === 'needs-card' && (
            <div className="booth-prize" role="status">
              <b>You found it</b>
              <span>Make a free player card, then ring the telephone box again to claim the exclusive Telephone box frame and "Line to the Yard" title.</span>
              <Link className="btn btn-primary mt-2" to="/account">Make my player card</Link>
            </div>
          )}
          {fresh && gift !== 'needs-card' && (
            <p className="about-bio">
              <Face name="B" size={40} /> A telephone box badge is also yours to pick when you choose your badge.
            </p>
          )}
        </motion.div>
      </div>
    </div>
  );
}
