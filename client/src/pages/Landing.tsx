import { useState } from 'react';
import { HomeLink } from '../components/ui';
import { Link, useNavigate } from 'react-router-dom';
import { ComfortButton } from '../components/Comfort';
import { useSavedRoom } from '../lib/useSavedRoom';
import { Icon } from '../components/icons';
import detective from '../assets/detective.jpg';
import sky from '../assets/sky.jpg';
import { Stamps, Footprints, Ticker } from '../components/Flare';
import '../styles/yard.css';

/** The front page: the name, one line of atmosphere, and the way in. Everything else lives on the menu. */
export default function Landing() {
  const nav = useNavigate();
  const [help, setHelp] = useState(false);
  const { session, saved, where } = useSavedRoom();

  return (
    <div className="sy">
      <header className="sy-top">
        <HomeLink className="sy-brand">
          Scotland <span>Yard</span>
        </HomeLink>
        <nav className="sy-nav" aria-label="Main">
          <Link to="/menu" className="sy-link">
            Play
          </Link>
          <button type="button" className="sy-link" onClick={() => setHelp(true)}>
            How to play
          </button>
          <Link to="/about" className="sy-link">
            About
          </Link>
          <span className="comfort-dock">
            <ComfortButton />
          </span>
        </nav>
      </header>

      <Ticker />

      <Footprints />

      <main className="sy-main">
        <section className="sy-hero">
          <div>
            <div className="sy-kicker">London, after dark · The chase begins</div>
            <h1 className="sy-title">
              Scotland <span>Yard.</span>
            </h1>
            <div className="sy-slash" />
            <p className="sy-lede">
              One of you is slipping through the fog from station to station. The rest hold a handful of tickets, a map and a hunch. <strong>Gather round a screen and begin the chase.</strong>
            </p>

            {session && saved && (
              <Link to={where} className="sy-resume">
                <span>
                  <b>Continue: {saved.name}</b>
                  <small>
                    Room {session.code}, {saved.phase === 'lobby' ? 'in the lobby' : saved.phase === 'paused' ? 'paused' : saved.phase === 'finished' ? 'finished' : 'game in progress'}, {saved.players} player{saved.players === 1 ? '' : 's'}
                  </small>
                </span>
                <Icon name="play" size={20} />
              </Link>
            )}

            <div className="sy-actions">
              <Link to="/menu" className="sy-btn sy-yellow">
                <Icon name="play" size={20} /> Play
              </Link>
              <button type="button" className="sy-btn" onClick={() => setHelp(true)}>
                How to play
              </button>
            </div>
          </div>

          <div className="sy-stage" aria-hidden="true">
          <div className="sy-burst" />
          <div className="sy-art">
            <img className="sy-art-sky" src={sky} alt="" />
            <img className="sy-art-detective" src={detective} alt="" />
            <div className="sy-art-note">LAST SEEN: UNKNOWN</div>
          </div>
          <div className="sy-tape" />
          <div className="sy-wanted">
            Wanted
            <br />
            Mr. X
          </div>
          <Stamps />
          </div>
        </section>

        <ul className="sy-features">
          <li>
            <b>2–12 players</b>
            <small>One team. One fugitive.</small>
          </li>
          <li>
            <b>One TV, one phone each</b>
            <small>Gather round the screen</small>
          </li>
          <li>
            <b>No internet needed</b>
            <small>Play on your own Wi-Fi</small>
          </li>
          <li>
            <b>Practice game</b>
            <small>Learn against the computer</small>
          </li>
        </ul>
      </main>

      <footer className="sy-foot">
        <span>For two to twelve players. One TV, one phone each. No internet needed.</span>
      </footer>

      {help && (
        <div className="sy-backdrop" onClick={(e) => e.target === e.currentTarget && setHelp(false)}>
          <div className="sy-modal" role="dialog" aria-modal aria-label="How to play">
            <h2>How to play</h2>
            <p>One player becomes Mr. X and moves in secret. The detectives share tickets and routes and try to land on his station before the last reveal.</p>
            <p>The host opens the game on the laptop connected to the TV. Everyone else joins from a phone with the room code. New to it? Try a practice game against the computer first.</p>
            <div className="sy-modal-actions">
              <button className="sy-btn sy-yellow" onClick={() => setHelp(false)}>
                Got it
              </button>
              <button className="sy-btn" onClick={() => nav('/learn')}>
                Practice game
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
