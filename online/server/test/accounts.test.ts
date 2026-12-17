import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_LOADOUT, levelFromXp, xpForGame } from '@sy/shared';
import { Accounts, checkPassword, checkUsername, recoveryCode } from '../src/accounts';

let dir = '';
let acc: Accounts;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'sy-acc-'));
  acc = new Accounts(dir);
});
afterAll(() => {
  acc.stop();
  rmSync(dir, { recursive: true, force: true });
});

const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => {
  expect(r.ok, 'error' in r ? String((r as { error?: string }).error) : '').toBe(true);
  return r as Extract<T, { ok: true }>;
};

describe('what a username may be', () => {
  it('accepts a plain one and keeps how it was typed', () => {
    const r = ok(checkUsername('NanaDetective'));
    expect(r.username).toBe('nanadetective');
    expect(r.display).toBe('NanaDetective');
  });
  it('refuses the too short, the too long and the odd characters', () => {
    for (const bad of ['ab', 'a'.repeat(17), 'has space', 'hé', 'semi;colon', '']) expect(checkUsername(bad).ok).toBe(false);
  });
  it('refuses reserved names and anything that is not a string', () => {
    for (const bad of ['admin', 'MODERATOR', 'system', 'guest']) expect(checkUsername(bad).ok).toBe(false);
    for (const bad of [null, 42, {}, []]) expect(checkUsername(bad).ok).toBe(false);
  });
});

describe('what a password may be', () => {
  it('needs 8 characters and refuses the most guessed ones', () => {
    expect(checkPassword('short1', 'nana').ok).toBe(false);
    expect(checkPassword('password123', 'nana').ok).toBe(false);
    expect(checkPassword('aaaaaaaaaa', 'nana').ok).toBe(false);
    expect(checkPassword('nanaDetective', 'nanaDetective').ok).toBe(false);
    expect(checkPassword('a-good-one-42', 'nana').ok).toBe(true);
  });
});

describe('signing up and in', () => {
  it('creates an account, hands out a session and a recovery code', async () => {
    const r = ok(await acc.signUp('Nana', 'hunting-mister-x', 'iPhone · Safari'));
    expect(r.token.length).toBeGreaterThan(20);
    expect(r.recoveryCode).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(acc.public(r.account).level).toBe(1);
    expect(acc.public(r.account).loadout).toEqual(DEFAULT_LOADOUT);
  });

  it('refuses the same username again, whatever the capitals', async () => {
    const r = await acc.signUp('NANA', 'another-password-1', 'x');
    expect(r.ok).toBe(false);
  });

  it('signs in with the right password and not with the wrong one', async () => {
    ok(await acc.signIn('nana', 'hunting-mister-x', 'Mac · Chrome'));
    expect((await acc.signIn('nana', 'hunting-mister-y', 'x')).ok).toBe(false);
    expect((await acc.signIn('nobody-at-all', 'hunting-mister-x', 'x')).ok).toBe(false);
  });

  it('gives the same answer for a wrong password and a username that does not exist', async () => {
    const a = await acc.signIn('nana', 'wrong-password-here', 'x');
    const b = await acc.signIn('ghost_user', 'wrong-password-here', 'x');
    expect(a.ok).toBe(false);
    expect(b.ok).toBe(false);
    expect((a as { error: string }).error).toBe((b as { error: string }).error);
  });
});

describe('sessions', () => {
  it('finds the player again from the token, and not from a forged one', async () => {
    const r = ok(await acc.signUp('grandpa', 'bus-tickets-please', 'Android · Chrome'));
    expect(acc.session(r.token)?.username).toBe('grandpa');
    expect(acc.session(`${r.token}x`)).toBeNull();
    expect(acc.session('')).toBeNull();
    expect(acc.session(null)).toBeNull();
  });

  it('keeps several devices signed in at once', async () => {
    const one = ok(await acc.signIn('grandpa', 'bus-tickets-please', 'iPad · Safari'));
    const two = ok(await acc.signIn('grandpa', 'bus-tickets-please', 'Windows · Edge'));
    expect(acc.session(one.token)?.id).toBe(acc.session(two.token)?.id);
  });

  it('signing out drops only that device', async () => {
    const phone = ok(await acc.signIn('grandpa', 'bus-tickets-please', 'phone'));
    const laptop = ok(await acc.signIn('grandpa', 'bus-tickets-please', 'laptop'));
    acc.signOut(phone.token);
    expect(acc.session(phone.token)).toBeNull();
    expect(acc.session(laptop.token)).not.toBeNull();
  });

  it('changing the password signs the other devices out but keeps this one', async () => {
    const here = ok(await acc.signIn('grandpa', 'bus-tickets-please', 'here'));
    const elsewhere = ok(await acc.signIn('grandpa', 'bus-tickets-please', 'elsewhere'));
    ok(await acc.changePassword(here.account, 'bus-tickets-please', 'new-bus-tickets-2', here.token));
    expect(acc.session(elsewhere.token)).toBeNull();
    expect(acc.session(here.token)).not.toBeNull();
    expect((await acc.changePassword(here.account, 'not-the-password', 'another-one-99', here.token)).ok).toBe(false);
  });
});

describe('the recovery code', () => {
  it('lets them back in, then stops working', async () => {
    const made = ok(await acc.signUp('lost_soul', 'forgot-this-one-1', 'x'));
    const code = made.recoveryCode!;
    const back = ok(await acc.recover('lost_soul', code, 'a-brand-new-one-7', 'x'));
    expect(back.recoveryCode).toBeTruthy();
    expect(back.recoveryCode).not.toBe(code);
    expect((await acc.recover('lost_soul', code, 'yet-another-one-8', 'x')).ok).toBe(false);
    ok(await acc.signIn('lost_soul', 'a-brand-new-one-7', 'x'));
  });

  it('reads the code back however it is typed', async () => {
    const made = ok(await acc.signUp('typo_king', 'the-first-password', 'x'));
    const messy = made.recoveryCode!.toLowerCase().replace(/-/g, ' ');
    ok(await acc.recover('typo_king', messy, 'the-second-password', 'x'));
  });

  it('refuses a wrong code and signs every device out when one is used', async () => {
    const made = ok(await acc.signUp('safety_first', 'original-password-1', 'x'));
    const other = ok(await acc.signIn('safety_first', 'original-password-1', 'other device'));
    expect((await acc.recover('safety_first', 'AAAA-BBBB-CCCC-DDDD', 'changed-password-2', 'x')).ok).toBe(false);
    ok(await acc.recover('safety_first', made.recoveryCode!, 'changed-password-2', 'x'));
    expect(acc.session(other.token)).toBeNull();
  });
});

describe('what is written to disk', () => {
  it('never contains the password, the code or a live session token', async () => {
    const r = ok(await acc.signUp('paper_trail', 'secret-on-disk-42', 'x'));
    acc.save();
    const raw = readFileSync(join(dir, 'accounts.json'), 'utf8');
    expect(raw).not.toContain('secret-on-disk-42');
    expect(raw).not.toContain(r.recoveryCode!.replace(/-/g, ''));
    expect(raw).not.toContain(r.token);
  });

  it('brings everybody back after a restart, still signed in', async () => {
    const r = ok(await acc.signUp('comes_back', 'still-here-tomorrow', 'x'));
    acc.save();
    const again = new Accounts(dir);
    expect(again.session(r.token)?.username).toBe('comes_back');
    ok(await again.signIn('comes_back', 'still-here-tomorrow', 'x'));
    again.stop();
  });
});

describe('levels and unlocks', () => {
  it('gives experience for a game and levels the player up', async () => {
    const r = ok(await acc.signUp('climber', 'up-and-up-and-up', 'x'));
    const gain = acc.award(r.account, xpForGame({ won: true, role: 'detective', rounds: 14, humans: 4 }), { games: 1, wins: 1, detectiveWins: 1, captures: 1 });
    expect(gain.xp).toBeGreaterThan(0);
    expect(gain.level).toBe(levelFromXp(gain.xp));
    expect(gain.newUnlocks).toContain('title_rookie');
  });

  it('refuses to wear something that is not unlocked', async () => {
    const r = ok(await acc.signUp('dresser', 'looking-good-today', 'x'));
    const worn = acc.setLoadout(r.account, { hat: 'hat_gold', title: 'title_shadow' });
    expect(worn.hat).toBe('hat_classic');
    expect(worn.title).toBe('title_none');
  });

  it('refuses an item of the wrong kind, or one that does not exist', async () => {
    const r = ok(await acc.signUp('mixer', 'wrong-slot-entirely', 'x'));
    acc.grant(r.account, 'badge_founder');
    const worn = acc.setLoadout(r.account, { hat: 'badge_founder', frame: 'made_up_thing' });
    expect(worn.hat).toBe('hat_classic');
    expect(worn.frame).toBe('frame_none');
  });

  it('counts each person met only once', async () => {
    const r = ok(await acc.signUp('sociable', 'meeting-new-people', 'x'));
    acc.award(r.account, 0, {}, ['friend-a', 'friend-b', 'friend-a', r.account.id]);
    acc.award(r.account, 0, {}, ['friend-a', 'friend-c']);
    expect(r.account.deeds.friendsPlayed).toBe(3);
  });

  it('caps what one game can be worth', async () => {
    const r = ok(await acc.signUp('cheater', 'trying-it-on-here', 'x'));
    acc.award(r.account, 99_999, { wins: 9_999 });
    expect(r.account.xp).toBeLessThanOrEqual(500 + 400); // one game's worth, plus the one-off achievement bonuses it unlocked
    expect(r.account.deeds.wins).toBeLessThanOrEqual(50);
  });
});

describe('erasing an account', () => {
  it('removes it and every session with it', async () => {
    const r = ok(await acc.signUp('goodbye_now', 'delete-me-please-1', 'x'));
    acc.erase(r.account);
    expect(acc.session(r.token)).toBeNull();
    expect(acc.taken('goodbye_now')).toBe(false);
    ok(await acc.signUp('goodbye_now', 'the-name-is-free-1', 'x'));
  });
});

describe('recovery codes themselves', () => {
  it('leave out the characters people misread', () => {
    for (let i = 0; i < 50; i++) expect(recoveryCode()).not.toMatch(/[01IO]/);
  });
});
