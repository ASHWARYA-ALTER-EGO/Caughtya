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

export function hapticsSupported(): boolean {
  return typeof navigator !== 'undefined' && (typeof navigator.vibrate === 'function' || /iPhone|iPad/.test(navigator.userAgent));
}

/** Plays a haptic pattern. Safe to call anywhere; does nothing where it is unsupported or switched off. */
export function haptic(kind: Haptic) {
  if (!hapticsEnabled()) return;
  const pattern = PATTERNS[kind];
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
      return;
    }
  } catch {
    /* blocked until the first tap */
  }
  // iPhone: one tap at the start of each "on" segment.
  if (/iPhone|iPad/.test(navigator.userAgent)) {
    let t = 0;
    pattern.forEach((ms, i) => {
      if (i % 2 === 0) window.setTimeout(iosTap, t);
      t += ms;
    });
  }
}
