import { useSyncExternalStore } from 'react';

/** Small localStorage-backed preference store shared by every screen (theme, text size, easy map). */
const listeners = new Set<() => void>();

const DEFAULTS = {
  'sy.theme': 'london',
  'sy.size': 'normal',
  'sy.contrast': 'off',
  'sy.easy': 'on',
  'sy.map': 'illustrated',
} as const;

export type PrefKey = keyof typeof DEFAULTS;

function read(key: PrefKey): string {
  try {
    return localStorage.getItem(key) ?? DEFAULTS[key];
  } catch {
    return DEFAULTS[key];
  }
}

export function setPref(key: PrefKey, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable: the preference lasts until reload */
    memory[key] = value;
  }
  applyPrefs();
  listeners.forEach((l) => l());
}

const memory: Partial<Record<PrefKey, string>> = {};
function get(key: PrefKey): string {
  return memory[key] ?? read(key);
}

/** Puts the theme and text size on <html> so CSS can react. Called at startup and on every change. */
export function applyPrefs() {
  const root = document.documentElement;
  // One look for everyone: the night map. Older saved choices are simply ignored.
  root.dataset.theme = 'midnight';
  root.dataset.size = get('sy.size');
  root.dataset.contrast = get('sy.contrast');
}

if (typeof window !== 'undefined') {
  // Another tab changed a preference: follow it.
  window.addEventListener('storage', () => {
    applyPrefs();
    listeners.forEach((l) => l());
  });
}

export function usePref(key: PrefKey): [string, (v: string) => void] {
  const v = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => get(key),
  );
  return [v, (next) => setPref(key, next)];
}
