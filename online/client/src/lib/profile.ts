import type { Role } from '@sy/shared';

/** What a friend's phone remembers, so joining is one tap. */
export interface Profile {
  name: string;
  avatar: string;
  color: string;
  role?: Role;
}

const KEY = 'sy.profile.v1';

export function loadProfile(): Profile | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Profile>;
      if (p.name && p.avatar && p.color) return { name: p.name, avatar: p.avatar, color: p.color, role: p.role === 'mrx' || p.role === 'detective' ? p.role : undefined };
    }
    // Older versions only remembered the name.
    const legacy = localStorage.getItem('sy.name');
    return legacy ? null : null;
  } catch {
    return null;
  }
}

export function saveProfile(p: Profile) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
    localStorage.setItem('sy.name', p.name);
  } catch {
    /* storage blocked: the profile just is not remembered */
  }
}

export function forgetProfile() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
