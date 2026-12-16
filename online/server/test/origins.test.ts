import { afterEach, describe, expect, it } from 'vitest';
import { allowedOrigins, joinBase, publicOrigin } from '../src/index';

const KEYS = ['PUBLIC_URL', 'ALLOWED_ORIGIN', 'RAILWAY_PUBLIC_DOMAIN', 'RENDER_EXTERNAL_HOSTNAME', 'FLY_APP_NAME_DOMAIN'] as const;
const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));

afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

const clear = () => KEYS.forEach((k) => delete process.env[k]);

describe('public address', () => {
  it('uses PUBLIC_URL first and drops a trailing slash', () => {
    clear();
    process.env.PUBLIC_URL = 'https://play.example.com/';
    process.env.RAILWAY_PUBLIC_DOMAIN = 'other.up.railway.app';
    expect(publicOrigin()).toBe('https://play.example.com');
    expect(joinBase()).toBe('https://play.example.com');
  });

  it('falls back to the domain the host gave the container', () => {
    clear();
    process.env.RAILWAY_PUBLIC_DOMAIN = 'chase-production.up.railway.app';
    expect(publicOrigin()).toBe('https://chase-production.up.railway.app');
  });

  it('is undefined when nothing is set, so local play uses the LAN address', () => {
    clear();
    expect(publicOrigin()).toBeUndefined();
    expect(joinBase().startsWith('http://')).toBe(true);
  });
});

describe('which sites may open a game connection', () => {
  it('honours ALLOWED_ORIGIN, trimmed, over everything else', () => {
    clear();
    process.env.PUBLIC_URL = 'https://play.example.com';
    process.env.ALLOWED_ORIGIN = ' https://a.example.com , https://b.example.com/ ';
    expect(allowedOrigins()).toEqual(['https://a.example.com', 'https://b.example.com']);
  });

  it('locks to our own https address when ALLOWED_ORIGIN was forgotten', () => {
    clear();
    process.env.RAILWAY_PUBLIC_DOMAIN = 'chase-production.up.railway.app';
    expect(allowedOrigins()).toEqual(['https://chase-production.up.railway.app']);
  });

  it('allows anything only when there is no public address at all (local play)', () => {
    clear();
    expect(allowedOrigins()).toBeNull();
  });

  it('does not lock to a plain http address, which only happens on a home network', () => {
    clear();
    process.env.PUBLIC_URL = 'http://192.168.1.45:3001';
    expect(allowedOrigins()).toBeNull();
  });
});
