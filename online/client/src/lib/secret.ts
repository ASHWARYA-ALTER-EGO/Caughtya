import type { IconName } from '../components/icons';
import { AVATARS, SECRET_AVATAR } from '@sy/shared';

const KEY = 'sy.secret.v1';
export const hasSecret = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};
export const unlockSecret = () => {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    /* private mode: it just will not be remembered */
  }
};
/** The badges on offer when picking a look: the secret one appears only once it has been found. */
export const pickerAvatars = (): IconName[] => (hasSecret() ? [...AVATARS, SECRET_AVATAR] as IconName[] : [...AVATARS]);
