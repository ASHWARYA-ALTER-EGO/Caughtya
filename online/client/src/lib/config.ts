/** Everything you will want to change when you rename the game or set up your own accounts. */
export const SITE_NAME = 'Caughtya';
/** Where players write to you (privacy requests, reports, takedowns). Set VITE_CONTACT_EMAIL when you build. */
export const CONTACT_EMAIL: string = (import.meta.env.VITE_CONTACT_EMAIL as string | undefined) || 'pradhanashwarya2122@gmail.com';
/** Your Buy Me a Coffee (or Ko-fi, Patreon) page. Leave empty until you have one: the support page then says "coming soon". */
export const SUPPORT_URL: string = (import.meta.env.VITE_SUPPORT_URL as string | undefined) || 'https://buymeacoffee.com/ashwarya';
/** Cloudflare Turnstile site key. Empty means no CAPTCHA widget (local play). */
export const TURNSTILE_SITEKEY: string = (import.meta.env.VITE_TURNSTILE_SITEKEY as string | undefined) || '';
/** The person or company responsible for the service, shown in the privacy policy. */
export const OPERATOR: string = (import.meta.env.VITE_OPERATOR_NAME as string | undefined) || 'Ashwarya Pradhan';
export const LAST_UPDATED = '2026-11-17';
