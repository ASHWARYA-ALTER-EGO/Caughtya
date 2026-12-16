import { Link } from 'react-router-dom';
import { SITE_NAME } from '../lib/config';
import { useSiteInfo } from '../lib/siteInfo';

/** A thank-you page for the "buy me a coffee" link. Set VITE_SUPPORT_URL when you build and the button goes live. */
export default function Support() {
  // Set SUPPORT_URL on the server and this button goes live without a rebuild.
  const { supportUrl } = useSiteInfo();
  return (
    <div className="min-h-dvh bg-[#fffaf0] px-5 py-8 text-[#11100f]">
      <div className="mx-auto max-w-xl">
        <Link to="/" className="text-sm font-extrabold uppercase underline">
          Back to the game
        </Link>
        <div className="mt-6 border-[4px] border-[#11100f] bg-[#ffe500] p-6 shadow-[8px_8px_0_#11100f]">
          <div className="text-5xl" aria-hidden>
            ☕
          </div>
          <h1 className="display mt-2 text-4xl">Thank you for playing</h1>
          <p className="mt-3 text-lg font-semibold leading-relaxed">
            {SITE_NAME} is made by one person who loves board game nights and wanted friends and family far apart to share them. It is free, with no ads and no tracking, and it stays that way.
          </p>
          <p className="mt-3 text-lg font-semibold leading-relaxed">
            If it gave you a good evening, a coffee helps pay for the servers and the time to keep adding things. It is never expected, and the game is exactly the same for everyone. Telling a friend about it helps just as much.
          </p>
          {supportUrl ? (
            <a className="pop-cta mt-5 inline-flex" href={supportUrl} target="_blank" rel="noopener noreferrer">
              ☕ Buy me a coffee
            </a>
          ) : (
            <p className="mt-5 inline-block border-[3px] border-[#11100f] bg-[#fffaf0] px-3 py-2 text-sm font-extrabold uppercase">Coffee link coming soon. Thank you for the thought!</p>
          )}
        </div>
        <p className="mt-4 text-sm font-semibold opacity-80">Payments are handled by an outside service. We never see or store your card details.</p>
      </div>
    </div>
  );
}
