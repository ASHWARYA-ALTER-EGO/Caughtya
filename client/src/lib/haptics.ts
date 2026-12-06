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
  turn: [400, 150, 400, 150, 700],
  reveal: [120, 60, 120, 60, 280],
  warn: [260, 120, 260, 120, 260],
  tick: [90],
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
      label.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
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

export type Strength = 'gentle' | 'normal' | 'strong';
const STRENGTH_KEY = 'sy.haptics.strength';
const FACTOR: Record<Strength, number> = { gentle: 0.6, normal: 1, strong: 1.7 };
export function hapticStrength(): Strength {
  try {
    const v = localStorage.getItem(STRENGTH_KEY);
    if (v === 'gentle' || v === 'normal' || v === 'strong') return v;
  } catch {
    /* ignore */
  }
  return 'normal';
}
export function setHapticStrength(v: Strength) {
  try {
    localStorage.setItem(STRENGTH_KEY, v);
  } catch {
    /* ignore */
  }
}

export function hapticsSupported(): boolean {
  return typeof navigator !== 'undefined' && (typeof navigator.vibrate === 'function' || /iPhone|iPad/.test(navigator.userAgent));
}

/** Why vibration may not be working, in plain words. Null when the phone looks capable. */
export function hapticsHelp(): string | null {
  if (typeof navigator === 'undefined') return null;
  if (typeof matchMedia === 'function' && !matchMedia('(pointer: coarse)').matches) return null; // laptops: nothing to explain
  if (/iPhone|iPad/.test(navigator.userAgent)) return 'iPhones give a light tap only (Safari does not allow full vibration). Make sure Settings, Sounds and Haptics, System Haptics is on and Low Power Mode is off.';
  if (typeof navigator.vibrate !== 'function') return 'This browser does not allow vibration. On Android, try Chrome.';
  return 'If you feel nothing: turn off silent or Do Not Disturb, check the phone Vibration setting is on, and try Strong.';
}

/** Plays a haptic pattern. Safe to call anywhere; does nothing where it is unsupported or switched off. */
export function haptic(kind: Haptic) {
  if (!hapticsEnabled()) return;
  const pattern = PATTERNS[kind];
  try {
    if (typeof navigator.vibrate === 'function') {
      const f = FACTOR[hapticStrength()];
      navigator.vibrate(pattern.map((ms, i) => (i % 2 === 0 ? Math.round(ms * f) : ms)));
      return;
    }
  } catch {
    /* blocked until the first tap */
  }
  // iPhone: one tap at the start of each "on" segment.
  if (/iPhone|iPad/.test(navigator.userAgent)) {
    let t = 0;
    pattern.forEach((ms, i) => {
      // Safari only plays the tap inside the touch itself, so the first one must be synchronous.
      if (i % 2 === 0) { if (t === 0) iosTap(); else window.setTimeout(iosTap, t); }
      t += ms;
    });
  }
}
