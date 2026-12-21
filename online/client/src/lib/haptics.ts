/**
 * Phone haptics. Android browsers vibrate with patterns. iPhones do not allow web vibration, but Safari plays a light
 * tap when a hidden switch control is toggled during a touch, so patterns are played as a series of those taps.
 */
export type Haptic =
  | 'tap' // any button
  | 'toggle' // a switch or option
  | 'select' // a station chosen on the map
  | 'step' // a small notch (zoom, scrubbing, reel ticks)
  | 'confirm' // a move sent
  | 'success'
  | 'error'
  | 'turn' // it is now your turn
  | 'reveal' // Mr. X has been shown
  | 'warn' // clock warning, a detective is close
  | 'tick' // last seconds
  | 'danger' // a detective can reach Mr. X
  | 'heartbeat' // holding the secret role card
  | 'message' // a teammate wrote something
  | 'move' // a pin moved on the board
  | 'zoom' // map zoom notch
  | 'win'
  | 'lose';

// [vibrate, pause, vibrate, ...] in milliseconds.
const PATTERNS: Record<Haptic, number[]> = {
  tap: [9],
  toggle: [12, 26, 18],
  select: [16],
  step: [6],
  confirm: [22, 40, 36],
  success: [18, 34, 30],
  error: [60, 40, 60],
  turn: [45, 70, 45, 70, 110],
  reveal: [120, 60, 120, 60, 280],
  warn: [70, 60, 70],
  tick: [18],
  danger: [90, 50, 90, 50, 90, 50, 200],
  heartbeat: [30, 90, 55, 600],
  message: [14, 60, 14, 60, 30],
  move: [16, 34, 30],
  zoom: [8],
  win: [40, 50, 40, 50, 40, 50, 220],
  lose: [320, 100, 170],
};

const KEY = 'sy.haptics';
let on = true;

export function hapticsEnabled(): boolean {
  try {
    const v = localStorage.getItem(KEY);
    if (v !== null) on = v === '1';
  } catch {
    /* ignore */
  }
  return on;
}
export function setHapticsEnabled(v: boolean) {
  on = v;
  try {
    localStorage.setItem(KEY, v ? '1' : '0');
  } catch {
    /* ignore */
  }
}

let iosSwitch: HTMLLabelElement | null = null;
function iosTap() {
  try {
    if (!iosSwitch) {
      const label = document.createElement('label');
      label.setAttribute('aria-hidden', 'true');
      // Kept inside the screen: Safari only buzzes for a switch it believes is really there.
      label.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0.01;pointer-events:none;overflow:hidden';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.setAttribute('switch', '');
      label.appendChild(input);
      document.body.appendChild(label);
      iosSwitch = label;
    }
    iosSwitch.click();
  } catch {
    /* no haptics on this device */
  }
}

export function hapticsSupported(): boolean {
  return typeof navigator !== 'undefined' && (typeof navigator.vibrate === 'function' || /iPhone|iPad|iPod/.test(navigator.userAgent));
}

let lastAt = 0;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1);

/** Plays a haptic pattern. Safe to call anywhere; does nothing where it is unsupported or switched off. */
let lastKind: Haptic | null = null;
export function haptic(kind: Haptic) {
  if (!hapticsEnabled()) return;
  // Two parts of the screen announcing the same thing at once (your turn, a move sent) should buzz once, not restart the motor.
  if (kind === lastKind && Date.now() - lastAt < 120 && kind !== 'tick' && kind !== 'step') return;
  lastKind = kind;
  lastAt = Date.now();
  // A little stronger than the raw pattern, so it is felt through a phone case.
  const pattern = PATTERNS[kind].map((n, i) => (i % 2 === 0 ? Math.round(n * 1.5) + 4 : n));
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
      return;
    }
  } catch {
    /* blocked until the first tap */
  }
  // iPhone cannot vibrate from a web page, but it ticks when a switch control is toggled. Longer "on" parts become a quick burst of ticks.
  if (isIOS()) {
    let t = 0;
    pattern.forEach((ms, i) => {
      if (i % 2 === 0) {
        const taps = Math.max(1, Math.min(5, Math.round(ms / 26)));
        for (let k = 0; k < taps; k++) window.setTimeout(iosTap, t + k * 22);
      }
      t += ms;
    });
  }
}

/** A buzz whose strength you choose (0 to 1): used where the feel should build, like the hidden pull at the bottom of the home page. */
export function hapticPulse(strength: number) {
  if (!hapticsEnabled()) return;
  lastAt = Date.now();
  const s = Math.max(0, Math.min(1, strength));
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(Math.round(8 + s * 70));
      return;
    }
  } catch {
    /* ignore */
  }
  if (isIOS()) {
    const taps = 1 + Math.round(s * 5);
    for (let k = 0; k < taps; k++) window.setTimeout(iosTap, k * 24);
  }
}

/** Every button and tab gives a small tap, unless something more specific already buzzed for the same press. */
export function installTapHaptics() {
  const w = window as unknown as { __tapHaptics?: boolean };
  if (w.__tapHaptics) return;
  w.__tapHaptics = true;
  document.addEventListener(
    'click',
    (e) => {
      const el = (e.target as HTMLElement | null)?.closest?.('button, a, [role="tab"], [role="radio"], summary');
      if (!el || (el as HTMLButtonElement).disabled || (el as HTMLElement).dataset.haptic === 'none') return;
      // Runs after the button's own handler (bubble phase) and inside the same tap, which is what iPhone needs
      // before it will give a haptic. If that handler already buzzed, this one stays quiet.
      if (Date.now() - lastAt > 60) haptic('tap');
    },
    false,
  );
}
