import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CONTACT_EMAIL, LAST_UPDATED, OPERATOR, SITE_NAME } from '../lib/config';

/*
 * These pages are a careful starting template, not legal advice. Before launch, have a lawyer (or a reputable
 * generator for your country) review them, fill in OPERATOR and CONTACT_EMAIL in lib/config.ts, and make sure the
 * log retention below matches how your host is really set up.
 */

function Page({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-[#fffaf0] px-5 py-8 text-[#11100f]">
      <div className="mx-auto max-w-2xl">
        <Link to="/" className="text-sm font-extrabold uppercase underline">
          Back to the game
        </Link>
        <h1 className="display mt-4 text-4xl">{title}</h1>
        <p className="mt-1 text-sm font-semibold opacity-70">Last updated {LAST_UPDATED}</p>
        <div className="mt-4 grid gap-4 text-base leading-relaxed [&_h2]:mt-3 [&_h2]:text-xl [&_h2]:font-black [&_li]:ml-5 [&_li]:list-disc [&_table]:w-full [&_td]:border [&_td]:border-black/30 [&_td]:p-2 [&_td]:align-top [&_th]:border [&_th]:border-black/30 [&_th]:bg-black/5 [&_th]:p-2 [&_th]:text-left">{children}</div>
        <p className="mt-8 border-t-2 border-black/20 pt-4 text-sm font-semibold">
          {SITE_NAME} is run by {OPERATOR}. Questions or requests: <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
        </p>
        <nav className="mt-4 flex flex-wrap gap-4 border-t-2 border-black/20 pt-4 text-sm font-bold underline" aria-label="Legal pages">
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/safety">Safety</Link>
          <Link to="/support">Support</Link>
        </nav>
      </div>
    </div>
  );
}

const mail = (
  <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>
    {CONTACT_EMAIL}
  </a>
);

export function Privacy() {
  const [cleared, setCleared] = useState(false);
  return (
    <Page title="Privacy and cookies">
      <p>
        {SITE_NAME} is a free multiplayer game run by {OPERATOR} (the "operator"). This page explains what we collect, why, how long we keep it and what your choices are. We collect as little as we can.
      </p>

      <h2>What we collect</h2>
      <table>
        <thead>
          <tr>
            <th>Data</th>
            <th>Why</th>
            <th>How long</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Nickname, badge and hat colour you choose</td>
            <td>To show you to the other players in your room</td>
            <td>While the room exists. Rooms with nobody in them are deleted within 3 hours, and every room within 24 hours of its last activity.</td>
          </tr>
          <tr>
            <td>Game moves and, if chat is on, chat messages</td>
            <td>To run the game, the recap and the replay</td>
            <td>Same as the room. Chat is kept only in memory for the last messages of a room.</td>
          </tr>
          <tr>
            <td>Reports one player makes about another</td>
            <td>To help hosts and us keep games friendly</td>
            <td>Same as the room</td>
          </tr>
          <tr>
            <td>Network (IP) address and browser type</td>
            <td>To keep the service running and block abuse and spam (rate limits)</td>
            <td>Held briefly in memory. Server error logs may keep an address for up to 30 days.</td>
          </tr>
          <tr>
            <td>Error reports from your browser (message, page, browser type)</td>
            <td>To find and fix bugs</td>
            <td>Up to 30 days</td>
          </tr>
        </tbody>
      </table>
      <p>We do not ask for your real name, email address, phone number, location or any payment details to play. We do not sell your data and we do not show advertising.</p>

      <h2>Why we are allowed to use it</h2>
      <p>To run the game you asked to play (contract), and for our legitimate interest in keeping the service secure, working and free of abuse. If we ever add something that needs your consent, we will ask first.</p>

      <h2>Cookies and storage on your device</h2>
      <p>We do not use advertising or tracking cookies. The game stores a few items in your browser's local storage so it works. These are strictly necessary or things you asked for:</p>
      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th>Purpose</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Seat and room (a random key)</td>
            <td>Lets you come back to your game after a dropped connection</td>
          </tr>
          <tr>
            <td>Profile (nickname, badge, colour)</td>
            <td>Makes joining one tap next time</td>
          </tr>
          <tr>
            <td>Settings (sound, vibration, theme, text size, hidden chat players)</td>
            <td>Remembers your choices</td>
          </tr>
          <tr>
            <td>Your answer to our welcome notice</td>
            <td>So we do not ask every time</td>
          </tr>
        </tbody>
      </table>
      <p>
        <button
          className="btn btn-outline"
          onClick={() => {
            try {
              localStorage.clear();
              sessionStorage.clear();
            } catch {
              /* ignore */
            }
            setCleared(true);
          }}
        >
          Clear everything stored on this device
        </button>
        {cleared && <span className="ml-3 font-bold">Done. You have been signed out of any room.</span>}
      </p>
      <p>If a CAPTCHA check is shown when you create a public room, it is provided by Cloudflare, which may set its own technical cookies to tell people from bots.</p>

      <h2>Who else handles data for us</h2>
      <ul>
        <li>Our hosting provider, which runs the servers.</li>
        <li>Cloudflare (if enabled), which protects the site and checks for bots.</li>
        <li>A database or cache provider (if enabled) that stores rooms temporarily.</li>
      </ul>
      <p>These providers may process data outside your country. Where the law requires it, we rely on approved safeguards such as standard contractual clauses.</p>

      <h2>Children</h2>
      <p>The game is for players aged 13 and over. Younger children may play only with a parent or guardian who has read this page and agrees to it. We do not knowingly collect personal information from children under 13 and we do not offer accounts. Chat is switched off in public rooms by default and links are blocked. Parents can ask us to delete anything about their child by writing to {mail}.</p>

      <h2>Your rights</h2>
      <p>Depending on where you live (including the UK, the EU and California) you can ask what we hold about you, ask us to correct or delete it, object to how we use it, and complain to your data-protection authority. Because we hold so little and delete it so quickly, the quickest way is usually to leave the room and clear your device data above. For anything else write to {mail}. We will answer within one month.</p>

      <h2>Security</h2>
      <p>Connections are encrypted (HTTPS), moves are checked on the server, and a player's secret information is only sent to that player. No online service is perfectly secure. Please tell us if you find a problem at {mail}.</p>

      <h2>Changes and contact</h2>
      <p>If we change this page in a way that matters, we will update the date at the top and tell you in the game. Questions: {mail}.</p>
    </Page>
  );
}

export function Terms() {
  return (
    <Page title="Terms of play">
      <p>By using {SITE_NAME} you agree to these terms. If you do not agree, please do not use the game.</p>
      <h2>Who can play</h2>
      <p>You must be 13 or older, or have a parent or guardian's permission and supervision. If you play for a group, such as a class or a club, you are responsible for making sure everyone may take part.</p>
      <h2>How to behave</h2>
      <ul>
        <li>Be kind. No harassment, bullying, hate, threats, sexual content or encouragement of self-harm, in names or chat.</li>
        <li>Do not share personal information (yours or anyone else's), and do not post links or advertising.</li>
        <li>Do not cheat, use bots or scripts, try to see other players' secret information, overload the service or probe it for weaknesses. If you find a security problem, please report it to {mail} instead.</li>
        <li>Do not impersonate other people or use a name that breaks these rules.</li>
      </ul>
      <h2>Moderation</h2>
      <p>Room hosts can remove players and turn chat on or off. Players can report each other. We may remove rooms, names or messages, and block addresses, at any time and without notice, if we think these terms were broken or the service is being misused.</p>
      <h2>The service</h2>
      <p>The game is free and provided "as is". We try to keep it running but do not promise it will always be available, error-free or that rooms will be kept. We may change or stop it at any time.</p>
      <h2>Limits of our responsibility</h2>
      <p>To the extent the law allows, the operator is not liable for indirect or consequential loss arising from your use of the game. Nothing here limits any rights you have by law that cannot be limited, including liability for death or personal injury caused by negligence or for fraud.</p>
      <h2>Ownership</h2>
      <p>The game's software, artwork and text belong to the operator or its licensors. You may play and share links to the game, but may not copy or resell it. Other brand and game names mentioned belong to their owners, and this game is not affiliated with or endorsed by them.</p>
      <h2>Takedown and complaints</h2>
      <p>To report illegal content or content that infringes your rights, write to {mail} with the room code, what you saw and why it is a problem. We will review it promptly.</p>
      <h2>Law</h2>
      <p>These terms are governed by the laws of [your country or state], and its courts have jurisdiction, except that consumers keep any rights they have to use their local courts.</p>
    </Page>
  );
}

export function Safety() {
  return (
    <Page title="Safety and reporting">
      <p>We want {SITE_NAME} to be a friendly place for families and friends.</p>
      <h2>If someone is behaving badly</h2>
      <ul>
        <li>Tap <b>Report</b> next to their name in the player list. The room host is told straight away.</li>
        <li>Tap <b>Hide</b> next to a chat message to stop seeing a player's messages on your screen.</li>
        <li>Hosts can <b>Remove</b> a player, switch <b>Chat</b> off and make a room private. If the host leaves, the room passes to another player.</li>
        <li>For anything serious, or anything illegal, write to {mail} with the room code.</li>
      </ul>
      <h2>For parents and guardians</h2>
      <ul>
        <li>Players choose a nickname. Please remind children not to use their real name or share personal details.</li>
        <li>Rooms made for friends are private and need the link or code. Public rooms (Quick play) start with chat off and block links.</li>
        <li>There are no accounts, no ads and no in-game purchases.</li>
        <li>You can wipe the game's data from a device on the <Link className="underline" to="/privacy">privacy page</Link>.</li>
      </ul>
      <h2>If you or someone else is in danger</h2>
      <p>Contact your local emergency number straight away. Online games are not an emergency service.</p>
    </Page>
  );
}

export default Privacy;
