import { useEffect, useState } from 'react';
import { HomeLink } from '../components/ui';
import { Link, useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { publicJoinUrl } from '../lib/format';
import { ComfortSettings } from '../components/Comfort';
import { Icon } from '../components/icons';
import { useSavedRoom } from '../lib/useSavedRoom';
import london from '../assets/london.jpg';
import { Stamps, Footprints, Ticker } from '../components/Flare';
import '../styles/yard.css';

/** The main menu: stacked parchment buttons for everything you can do before a game starts. */
export default function Menu() {
  const nav = useNavigate();
  const { session, saved, where } = useSavedRoom();
  const [joining, setJoining] = useState(false);
  const [settings, setSettings] = useState(false);
  const [code, setCode] = useState('');
  const [joinUrl, setJoinUrl] = useState('');
  useEffect(() => {
    fetch('/api/info')
      .then((r) => r.json())
      .then((j) => setJoinUrl(publicJoinUrl(`${String(j.joinBase).replace(/\/$/, '')}/join`)))
      .catch(() => setJoinUrl(`${window.location.origin}/join`));
  }, []);

  const go = () => {
    const c = code.trim().toUpperCase();
    if (c.length === 4) nav(`/join/${c}`);
  };

  return (
    <div className="sy">
      <header className="sy-top">
        <HomeLink className="sy-brand">
          Scotland <span>Yard</span>
        </HomeLink>
        <Link to="/" className="sy-link">
          Back
        </Link>
      </header>

      <Ticker />

      <Footprints />

      <main className="sy-main sy-menu">
        <div className="sy-menu-head">
          <div className="sy-burst" aria-hidden="true" />
          <div className="sy-poster" aria-hidden="true">
            <img src={london} alt="" />
            <Stamps />
          </div>
          <div className="sy-kicker">Choose your move</div>
          <h1 className="sy-page-title">The Detective&apos;s Desk</h1>
          <div className="sy-slash" />
        </div>

        <nav className="sy-stack sy-side-l" aria-label="Play">
          {session && saved && (
            <Link to={where} className="sy-item sy-pink">
              <span className="sy-item-title">Continue the case</span>
              <span className="sy-item-sub">
                {saved.name}, room {session.code}, {saved.players} player{saved.players === 1 ? '' : 's'}
              </span>
              <Icon name="play" size={18} />
            </Link>
          )}
          <Link to="/host" className="sy-item sy-yellow">
            <span className="sy-item-title">Host a game</span>
            <span className="sy-item-sub">On this laptop, for the TV</span>
            <Icon name="tv" size={20} />
          </Link>
          <button type="button" className="sy-item" aria-expanded={joining} onClick={() => setJoining((j) => !j)}>
            <span className="sy-item-title">Join a game</span>
            <span className="sy-item-sub">With the room code from the TV</span>
            <Icon name="qr" size={20} />
          </button>
          {joining && (
            <form
              className="sy-sub"
              onSubmit={(e) => {
                e.preventDefault();
                go();
              }}
            >
              <div className="sy-join">
                <input autoFocus maxLength={4} className="sy-input" placeholder="ABCD" aria-label="Room code" autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.replace(/[^a-z0-9]/gi, '').toUpperCase())} />
                <button type="submit" className="sy-join-btn" disabled={code.length !== 4}>
                  Join
                </button>
              </div>
              <div className="sy-qr">
                <div className="sy-qr-frame">{joinUrl ? <QRCodeSVG value={joinUrl} size={84} bgColor="#fff9ed" fgColor="#11100f" level="M" /> : <div style={{ width: 84, height: 84 }} />}</div>
                <p>On the same Wi-Fi, scan this with your phone camera, then type the code shown on the TV.</p>
              </div>
            </form>
          )}
        </nav>

        <nav className="sy-stack sy-side-r" aria-label="More">
          <Link to="/learn" className="sy-item">
            <span className="sy-item-title">Practice game</span>
            <span className="sy-item-sub">Learn the ropes against the computer</span>
            <Icon name="detective" size={20} />
          </Link>
          <button type="button" className="sy-item" aria-expanded={settings} onClick={() => setSettings((s) => !s)}>
            <span className="sy-item-title">Settings</span>
            <span className="sy-item-sub">Text size, contrast, sound and vibration</span>
            <Icon name="settings" size={20} />
          </button>
          {settings && (
            <div className="sy-sub">
              <ComfortSettings />
            </div>
          )}
          <Link to="/about" className="sy-item">
            <span className="sy-item-title">About and support</span>
            <span className="sy-item-sub">Who made it, and where the idea came from</span>
            <Icon name="expand" size={20} />
          </Link>
        </nav>
      </main>
    </div>
  );
}
