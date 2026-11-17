import { Link } from 'react-router-dom';
import { ABOUT } from '../lib/about';

/** Who made the game, where the idea came from, and an optional way to say thanks. Plain on purpose. */
export default function About() {
  return (
    <div className="min-h-dvh bg-[#fffaf0] px-5 py-8 text-[#11100f]">
      <div className="mx-auto max-w-2xl">
        <Link to="/" className="text-sm font-extrabold underline">
          Back to the game
        </Link>

        <h1 className="display mt-5 text-4xl sm:text-5xl">About this game</h1>

        <section className="mt-6">
          <h2 className="text-xl font-black">Why it exists</h2>
          <p className="mt-2 text-lg leading-relaxed">{ABOUT.story}</p>
        </section>

        <section className="mt-8">
          <h2 className="text-xl font-black">Where the idea comes from</h2>
          <p className="mt-2 text-lg leading-relaxed">
            It is inspired by the 1983 board game <i>Scotland Yard</i>, published by Ravensburger, which won the Spiel des Jahres that year. One player is Mr. X, a fugitive who moves in secret across London and only shows himself every few rounds. The others are detectives who share a limited supply of taxi, bus and underground tickets and have to close the net together. That idea of one hidden player against a team has been copied by many games since, and this is one more.
          </p>
          <p className="mt-3 text-base leading-relaxed text-[#11100f]/80">This is an independent, fan-made game. It is not made, licensed or endorsed by Ravensburger or anyone connected with the original.</p>
        </section>

        <section className="mt-8">
          <h2 className="text-xl font-black">Who made it</h2>
          <p className="mt-2 text-lg leading-relaxed">{ABOUT.maker}.</p>
          {ABOUT.tools && <p className="mt-2 text-base leading-relaxed text-[#11100f]/80">{ABOUT.tools}</p>}
          {ABOUT.contact && (
            <p className="mt-2 text-base">
              Feedback and bug reports:{' '}
              <a className="underline" href={`mailto:${ABOUT.contact}`}>
                {ABOUT.contact}
              </a>
            </p>
          )}
        </section>

        <section className="mt-10 border-[3px] border-[#11100f] bg-[#ffe500] p-5 shadow-[6px_6px_0_#11100f]">
          <h2 className="text-xl font-black">If it gave you a good evening</h2>
          <p className="mt-2 text-base leading-relaxed">
            The game is free to play, with no ads and no tracking. If you want to say thanks, you can buy me a coffee. It is never expected, and the game is exactly the same for everyone. Telling a friend helps just as much.
          </p>
          {ABOUT.supportUrl ? (
            <a className="mt-4 inline-block border-[3px] border-[#11100f] bg-[#fffaf0] px-4 py-2 text-base font-black shadow-[4px_4px_0_#11100f]" href={ABOUT.supportUrl} target="_blank" rel="noopener noreferrer">
              Buy me a coffee
            </a>
          ) : (
            <p className="mt-4 inline-block border-[3px] border-[#11100f] bg-[#fffaf0] px-3 py-2 text-sm font-bold">The coffee link is not set up yet. Thank you for the thought.</p>
          )}
          <p className="mt-3 text-sm">Payments go through an outside service. This game never sees your card details.</p>
        </section>
      </div>
    </div>
  );
}
