/**
 * Settings the server tells the browser at run time.
 *
 * The coffee link and the contact address used to be baked into the build, which meant a rebuild and a
 * redeploy every time one changed. They now come from /api/info, so they can be set as environment
 * variables on the host and take effect on the next page load. The values in config.ts are the fallback
 * for local play and while this is still loading.
 */
import { useEffect, useState } from 'react';
import { CONTACT_EMAIL, SUPPORT_URL } from './config';

export interface SiteInfo {
  supportUrl: string;
  contactEmail: string;
  accountsRequiredForPublic: boolean;
}

let cached: SiteInfo | null = null;
let inFlight: Promise<SiteInfo> | null = null;

const fallback: SiteInfo = { supportUrl: SUPPORT_URL, contactEmail: CONTACT_EMAIL, accountsRequiredForPublic: false };

export function fetchSiteInfo(): Promise<SiteInfo> {
  if (cached) return Promise.resolve(cached);
  inFlight ??= fetch('/api/info')
    .then((r) => r.json())
    .then((j: Partial<SiteInfo>) => {
      cached = {
        // An empty value from the server means "not set", so fall back rather than showing a blank link.
        supportUrl: j.supportUrl || fallback.supportUrl,
        contactEmail: j.contactEmail || fallback.contactEmail,
        accountsRequiredForPublic: j.accountsRequiredForPublic === true,
      };
      return cached;
    })
    .catch(() => fallback);
  return inFlight;
}

export function useSiteInfo(): SiteInfo {
  const [info, setInfo] = useState<SiteInfo>(cached ?? fallback);
  useEffect(() => {
    let live = true;
    void fetchSiteInfo().then((i) => live && setInfo(i));
    return () => {
      live = false;
    };
  }, []);
  return info;
}
