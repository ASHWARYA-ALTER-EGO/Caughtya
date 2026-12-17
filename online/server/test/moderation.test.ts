import { describe, expect, it } from 'vitest';
import { cleanChat, hasContactInfo, isRude } from '../src/security.js';

const blocked = (t: string) => {
  const r = cleanChat(t);
  return !r.ok || r.text.includes('*');
};

describe('chat moderation', () => {
  it('lets ordinary play talk through untouched', () => {
    for (const t of ['I am on it', 'cover the underground', 'Mr. X is near 116', 'Class dismissed, see you at Dickens Inn', 'sky\'s the limit', 'torpedo!', 'swanky move', 'assassin spotted', 'cockpit view']) {
      expect(cleanChat(t)).toEqual({ ok: true, text: t });
    }
  });
  it('stars out rude words, including common disguises', () => {
    for (const t of ['fuck', 'FUUUUCK', 'f u c k', 'f.u.c.k', 'sh1t', 'b!tch', '$hit', 'fսck'.replace('ս', 'u'), 'fu\u200bck', 'fúck', 'ѕhit', 'what the fuck', 'you are an ass', 'stfu', 'kys']) {
      expect(blocked(t), t).toBe(true);
    }
  });
  it('refuses links, e-mail addresses, phone numbers and handles', () => {
    for (const t of ['join discord.gg/abc', 'go to evil.com', 'http://x.y', 'mail me bob@gmail.com', 'bob (at) gmail . com', 'call 555 123 4567', '9 8 7 6 5 4 3 2 1 0', 'snap: bob99', 'www.site']) {
      expect(cleanChat(t).ok, t).toBe(false);
      expect(hasContactInfo(t) || cleanChat(t).ok === false).toBe(true);
    }
  });
  it('trims shouting runs and controls', () => {
    const r = cleanChat('yesssssssss\u0000 ok');
    expect(r).toEqual({ ok: true, text: 'yesss ok' });
  });
  it('catches rude usernames', () => {
    expect(isRude('Fuck_You99')).toBe(true);
    expect(isRude('Sherlock')).toBe(false);
  });
});
