import { Link } from 'react-router-dom';
import { SITE_NAME } from '../lib/config';
import { useSiteInfo } from '../lib/siteInfo';

/** A thank-you page for the "buy me a coffee" link. Set SUPPORT_URL on the server and the button goes live. */
export default function Support() {
  const { supportUrl } = useSiteInfo();
  return (
    <main className="page">
      <div className="page-in max-w-2xl">
        <header className="page-head">
          <h1 className="display">Thank you for playing</h1>
          <p>
            {SITE_NAME} is made by one person who loves board game nights and wanted friends and family far apart to share them. It is free, with no ads and no tracking.
          </p>
          <p>A coffee helps pay for the servers. It is never expected, and the game is the same for everyone. Telling a friend helps just as much.</p>
        </header>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          {supportUrl ? (
            <a className="btn btn-primary" href={supportUrl} target="_blank" rel="noopener noreferrer">
              Buy me a coffee
            </a>
          ) : (
            <p className="text-slate">The coffee link is not set up yet. Thank you for the thought.</p>
          )}
          <Link to="/" className="btn btn-outline">
            Back to the game
          </Link>
        </div>
        <p className="mt-6 text-sm text-slate">Payments go through an outside service. We never see or store card details.</p>
      </div>
    </main>
  );
}
