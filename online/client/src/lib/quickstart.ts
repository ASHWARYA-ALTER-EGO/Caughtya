import { useCallback, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { activeMap, AVATARS, PLAYER_COLORS, defaultRules } from '@sy/shared';
import { emitAck, useGame } from '../socket';
import { useAccount } from './account';
import { loadProfile, saveProfile, type Profile } from './profile';
import { captchaRequired } from '../components/Turnstile';
import { haptic } from './haptics';
import { sfx } from './sound';

const BIRDS = ['Sparrow', 'Kestrel', 'Raven', 'Lark', 'Magpie', 'Robin', 'Wren', 'Finch', 'Swift', 'Heron', 'Starling', 'Plover', 'Jay', 'Owl', 'Rook', 'Linnet'];
/** Room names for a new private room; the host can rename it in the lobby. */
export const ROOM_NAMES = ['Fog over Soho', 'The Baker Street Caper', 'Midnight at Paddington', 'Tea and Treachery', 'The Thames Gambit', 'A Brolly Too Far', 'Last Bus to Mayfair', 'The Mudlark Mystery', 'Cab for Mr. X', 'The Great Tube Escape', 'Westminster Whispers', 'The Lamplighters', 'Hounds of Camden', 'The Marylebone Mix-up', 'Quiet Night in Kings Cross', 'The Crumpet Conspiracy', 'Greenwich Time Trial'];
const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)]!;

/** A friendly name for someone who has not picked one yet, like "Kestrel 27". They can change it in the lobby. */
export function guestName(): string {
  return `${pick(BIRDS)} ${10 + Math.floor(Math.random() * 90)}`;
}

/** Who this phone plays as: the player card when signed in, else the saved profile, else a fresh guest. */
export function currentProfile(display?: string): Profile {
  const saved = loadProfile();
  return {
    name: display ?? saved?.name ?? guestName(),
    avatar: saved?.avatar ?? pick(AVATARS),
    color: saved?.color ?? pick(PLAYER_COLORS),
  };
}

/**
 * One tap into a game. playNow drops the player into the fullest public game (or opens one, which computer
 * detectives keep warm), playWithFriends opens a private room with sensible settings. Everything else
 * (map, move time, privacy, colour) is changed in the lobby.
 */
export function useQuickStart() {
  const nav = useNavigate();
  const { setSession, connected, toast } = useGame();
  const { token: accountToken, account } = useAccount();
  const [busy, setBusy] = useState<'' | 'public' | 'private' | string>('');
  const captcha = useRef('');
  const onCaptcha = useCallback((t: string) => {
    captcha.current = t;
  }, []);

  // The quiet check usually finishes before anyone taps; if not, wait a few seconds for it.
  const captchaToken = async () => {
    if (!captchaRequired) return '';
    for (let i = 0; i < 40 && !captcha.current; i++) await new Promise((r) => setTimeout(r, 200));
    return captcha.current;
  };

  const enter = (r: Record<string, unknown>, me: Profile) => {
    sfx.join();
    haptic('success');
    if (!account) saveProfile(me);
    setSession({ kind: 'player', code: String(r.code), playerId: String(r.playerId), token: String(r.token), name: me.name });
    nav('/play', { replace: true });
  };

  const playNow = async (code?: string) => {
    if (busy) return;
    haptic('confirm');
    setBusy(code ?? 'public');
    const me = currentProfile(account?.display);
    const r = await emitAck('quick:play', { ...me, captcha: await captchaToken(), accountToken, code });
    setBusy('');
    if (!r.ok) {
      haptic('error');
      return toast('error', r.error);
    }
    try {
      localStorage.setItem('sy.map', activeMap);
    } catch {
      /* storage blocked */
    }
    enter(r, me);
  };

  const playWithFriends = async () => {
    if (busy) return;
    haptic('confirm');
    setBusy('private');
    const me = currentProfile(account?.display);
    const base = defaultRules();
    const timer = { ...base.timer, detectiveSeconds: 45, mrxSeconds: 45, doubleMoveSeconds: 45 };
    const r = await emitAck('online:create', { roomName: pick(ROOM_NAMES), ...me, mapId: activeMap, rules: { timer }, isPublic: false, accountToken });
    setBusy('');
    if (!r.ok) {
      haptic('error');
      return toast('error', r.error);
    }
    enter(r, me);
  };

  return { playNow, playWithFriends, busy, connected, onCaptcha };
}
