import { Link } from 'react-router-dom';
import { useSiteInfo } from '../lib/siteInfo';

/** A clear "buy me a coffee" button. It opens the support link when one is set, otherwise the thank-you page. */
export function SupportButton() {
  const { supportUrl } = useSiteInfo();
  const inner = (
    <>
      <span aria-hidden className="sb-cup">☕</span> Buy me a coffee <span aria-hidden className="sb-heart">♥</span>
    </>
  );
  const about = (
    <Link className="about-btn" to="/about">
      About
    </Link>
  );
  return supportUrl ? (
    <>
    <a className="support-btn" href={supportUrl} target="_blank" rel="noopener noreferrer">
      {inner}
    </a>
    {about}
    </>
  ) : (
    <>
    <Link className="support-btn" to="/support">
      {inner}
    </Link>
    {about}
    </>
  );
}
