import { Link } from 'react-router-dom';
import { ABOUT } from '../lib/about';
import { GAME_NAME } from '../lib/brand';
import { Seal, Wordmark } from '../components/Scenery';
import { Footprints, Ticker } from '../components/Flare';
import '../styles/yard.css';
import '../styles/skin.css';

/** Who made the game, where the idea came from, and an optional way to say thanks. */
export default function About() {
  return (
    <div className="pop pop-page syk">
      <Ticker />
      <Footprints />
      <div className="pop-content mx-auto w-full max-w-2xl px-5 pb-24 pt-7">
        <div className="flex items-center justify-between">
          <span className="syk-mark"><Wordmark /></span>
          <Link to="/menu" className="nav-link">
            Back
          </Link>
        </div>

        <h1 className="page-title">About this game</h1>
        <div className="syk-slash" aria-hidden="true" />

        <section className="panel mt-6 p-6">
          <h2 className="eyebrow !text-[12px] !text-[#00503a]">Why it exists</h2>
          <p className="mt-2 text-lg leading-relaxed">{ABOUT.story}</p>
        </section>

        <section className="panel mt-6 p-6">
          <h2 className="eyebrow !text-[12px] !text-[#00503a]">Where the idea comes from</h2>
          <p className="mt-2 text-lg leading-relaxed">
            It is inspired by the 1983 board game <i>Scotland Yard</i>, published by Ravensburger, which won the Spiel des Jahres that year. One player is Mr. X, a fugitive who moves in secret across London and only shows himself every few rounds. The others are detectives who share a limited supply of taxi, bus and underground tickets and have to close the net together.
          </p>
          <p className="mt-3 text-base italic text-[#4a463d]">{GAME_NAME} is an independent, fan-made game. It is not made, licensed or endorsed by Ravensburger or anyone connected with the original.</p>
        </section>

        <section className="panel mt-6 p-6">
          <h2 className="eyebrow !text-[12px] !text-[#00503a]">Who made it</h2>
          <p className="mt-2 text-lg leading-relaxed">{ABOUT.maker}.</p>
          {ABOUT.tools && <p className="mt-2 text-base italic text-[#4a463d]">{ABOUT.tools}</p>}
          {ABOUT.contact && (
            <p className="mt-2 text-base">
              Feedback and bug reports:{' '}
              <a className="underline" href={`mailto:${ABOUT.contact}`}>
                {ABOUT.contact}
              </a>
            </p>
          )}
        </section>

        <section className="panel mt-6 flex items-start gap-5 p-6">
          <Seal className="hidden h-16 w-16 shrink-0 sm:block" letter="C" />
          <div>
            <h2 className="eyebrow !text-[12px] !text-[#00503a]">If it gave you a good evening</h2>
            <p className="mt-2 text-base leading-relaxed">The game is free to play, with no ads and no tracking. If you want to say thanks, you can buy me a coffee. It is never expected, and the game is exactly the same for everyone. Telling a friend helps just as much.</p>
            {ABOUT.supportUrl ? (
              <a className="pop-cta mt-4 !min-h-[48px] !px-6 !text-sm" href={ABOUT.supportUrl} target="_blank" rel="noopener noreferrer">
                Buy me a coffee
              </a>
            ) : (
              <p className="mt-4 inline-block border border-dashed border-[#11100f] px-3 py-2 text-sm italic">The coffee link is not set up yet. Thank you for the thought.</p>
            )}
            <p className="mt-3 text-sm italic text-[#4a463d]">Payments go through an outside service. This game never sees your card details.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
