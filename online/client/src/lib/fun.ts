import { audioReady, noise, playClip, soundEnabled, sweep, tone, unlockAudio } from './sound';
import { haptic } from './haptics';

const PENTA = [523.25, 587.33, 659.25, 784, 880, 1046.5, 1174.66, 1318.5];
const pickNote = () => PENTA[Math.floor(Math.random() * PENTA.length)];
const rnd = () => PENTA[(Math.random() * PENTA.length) | 0];

/** Small, playful effects for individual interactions. */
export const fun = {
  pop: () => sweep(300, 900, 0.09, 'sine', 0.06),
  bloop: () => sweep(700, 260, 0.14, 'sine', 0.06),
  bell: () => {
    if (playClip('bell')) return;
    const f = pickNote();
    tone(f, 0.35, 'sine', 0.05);
    tone(f * 2.01, 0.25, 'sine', 0.02);
  },
  blip: () => tone(pickNote(), 0.07, 'square', 0.025),
  pluck: () => {
    const f = pickNote() / 2;
    tone(f, 0.25, 'triangle', 0.07);
    tone(f * 3, 0.12, 'sine', 0.025);
  },
  hover: () => {
    if (!playClip('hover')) tone(1400 + Math.random() * 400, 0.03, 'sine', 0.012);
  },
  sparkle: () => {
    for (let i = 0; i < 5; i++) tone(rnd() * 2, 0.12, 'sine', 0.03, i * 0.045);
  },
  whoosh: () => {
    if (!playClip('whoosh')) noise(0.35, 0, 0.05, 400, 3200, 0.6);
  },
  /** A soft air swish that rises as you zoom in and falls as you zoom out. Quiet, with no click at the start. */
  zoom: (inward = true) => {
    const [a, b] = inward ? [600, 2200] : [2200, 600];
    noise(0.3, 0, 0.022, a, b, 0.45, 'bandpass');
    noise(0.3, 0.02, 0.012, a * 0.6, b * 0.6, 0.35, 'lowpass');
    sweep(a / 4, b / 4, 0.26, 'sine', 0.006);
  },
  pause: () => {
    if (!playClip('pause')) fun.bloop();
  },
  toggleOn: () => {
    if (playClip('toggle-on')) return;
    tone(660, 0.07, 'triangle', 0.05);
    tone(990, 0.1, 'triangle', 0.05, 0.06);
  },
  toggleOff: () => {
    if (playClip('toggle-off')) return;
    tone(660, 0.07, 'triangle', 0.045);
    tone(440, 0.1, 'triangle', 0.045, 0.06);
  },
  confirm: () => {
    if (!playClip('confirm')) [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.06, i * 0.06));
  },
  select: () => {
    if (!playClip('select')) fun.pluck();
  },
  error: () => {
    if (!playClip('error')) sweep(300, 120, 0.25, 'sawtooth', 0.05);
  },
  tick: () => {
    tickSide = !tickSide;
    if (!playClip(tickSide ? 'tick' : 'tock')) tone(1800, 0.025, 'square', 0.03);
  },
  warn: () => {
    if (playClip('warn')) return;
    tone(880, 0.09, 'square', 0.05);
    tone(880, 0.09, 'square', 0.05, 0.16);
  },
  reel: () => {
    if (!playClip('reel')) tone(300 + Math.random() * 500, 0.03, 'square', 0.02);
  },
  lock: () => {
    if (playClip('lock')) return;
    tone(196, 0.2, 'triangle', 0.08);
    tone(784, 0.3, 'sine', 0.05, 0.04);
    for (let i = 0; i < 4; i++) tone(rnd() * 2, 0.15, 'sine', 0.03, 0.08 + i * 0.05);
  },
  fanfare: () => {
    if (playClip('fanfare')) return;
    [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, 'triangle', 0.06, i * 0.09));
    tone(1047, 0.8, 'sawtooth', 0.025, 0.5);
  },
  magic: () => {
    if (playClip('magic')) return;
    sweep(300, 2400, 0.7, 'sine', 0.04);
    for (let i = 0; i < 8; i++) tone(PENTA[i] * 2, 0.2, 'sine', 0.025, 0.15 + i * 0.06);
  },
};

let tickSide = false;
const CLICKS = [fun.pop, fun.bloop, fun.bell, fun.blip, fun.pluck];
let clickIx = 0;
/** Ordinary buttons rotate through the four recorded taps, never the same one twice in a row. */
function tap() {
  const n = 1 + ((clickIx + 1 + ((Math.random() * 3) | 0)) % 4);
  clickIx = n - 1;
  if (!playClip(`click${n}`)) CLICKS[(Math.random() * CLICKS.length) | 0]();
}
let lastHover = 0;

/** One global listener: every button, chip and toggle makes a sound, and the first gesture unlocks audio. */
export function installGlobalSfx() {
  const w = window as unknown as { __sfx?: boolean };
  if (w.__sfx) return;
  w.__sfx = true;
  const unlock = () => {
    soundEnabled();
    unlockAudio();
    if (audioReady()) ['pointerdown', 'touchend', 'keydown'].forEach((t) => document.removeEventListener(t, unlock, true));
  };
  ['pointerdown', 'touchend', 'keydown'].forEach((t) => document.addEventListener(t, unlock, true));
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) unlockAudio();
  });
  const sel = 'button, a, [role="button"], [role="switch"], [role="tab"], select, input[type="checkbox"], label';
  document.addEventListener(
    'click',
    (e) => {
      soundEnabled();
      const t = (e.target as Element | null)?.closest?.(sel) as HTMLElement | null;
      if (!t || (t as HTMLButtonElement).disabled || t.dataset.sfx === 'none') return;
      if (t.hasAttribute('aria-pressed') || t.getAttribute('role') === 'switch' || t.getAttribute('role') === 'radio') haptic('toggle');
      else haptic(t.classList.contains('btn-primary') ? 'success' : 'tap');
      if (t.classList.contains('btn-primary')) return fun.confirm();
      if (t.hasAttribute('aria-pressed') || t.getAttribute('role') === 'switch') {
        // State is read after the click handler flips it on the next frame.
        const before = t.getAttribute('aria-pressed') ?? t.getAttribute('aria-checked');
        return before === 'true' ? fun.toggleOff() : fun.toggleOn();
      }
      tap();
    },
    true,
  );
  document.addEventListener(
    'pointerover',
    (e) => {
      if ((e as PointerEvent).pointerType !== 'mouse') return;
      const t = (e.target as Element | null)?.closest?.('button, [role="button"], [role="switch"]');
      if (!t || (t as HTMLButtonElement).disabled) return;
      if (e.relatedTarget && t.contains(e.relatedTarget as Node)) return;
      const n = performance.now();
      if (n - lastHover < 90) return;
      lastHover = n;
      soundEnabled();
      fun.hover();
    },
    true,
  );
}

/** Sound for each table-talk sticker, played on the TV (and for the sender). */
export function reactionSfx(kind: string) {
  if (playClip(`react-${kind}`)) return;
  switch (kind) {
    case 'cheer':
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.2, 'triangle', 0.06, i * 0.07));
      noise(0.9, 0.1, 0.05, 1500, 4000, 0.4);
      break;
    case 'gasp':
      noise(0.45, 0, 0.09, 500, 2600, 0.7);
      break;
    case 'laugh':
      [620, 560, 500, 440].forEach((f, i) => tone(f, 0.09, 'square', 0.04, i * 0.13));
      break;
    case 'clap':
      for (let i = 0; i < 7; i++) noise(0.06, i * 0.11, 0.09, 2500, 1800, 0.8);
      break;
    case 'oops':
      sweep(520, 140, 0.55, 'sawtooth', 0.05);
      break;
    case 'nice':
      [784, 988, 1175].forEach((f, i) => tone(f, 0.3, 'sine', 0.06, i * 0.1));
      break;
    case 'gotcha':
      tone(196, 0.25, 'sawtooth', 0.06);
      tone(247, 0.25, 'sawtooth', 0.05);
      tone(392, 0.5, 'sawtooth', 0.05, 0.12);
      break;
    case 'taunt':
      sweep(260, 150, 0.35, 'sawtooth', 0.06);
      sweep(150, 330, 0.45, 'sawtooth', 0.06, 0.38);
      break;
  }
}
