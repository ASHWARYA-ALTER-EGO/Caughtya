let ctx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(v: boolean) {
  enabled = v;
  try {
    localStorage.setItem('sy.sound', v ? '1' : '0');
  } catch {
    /* ignore */
  }
}
export function soundEnabled(): boolean {
  try {
    const v = localStorage.getItem('sy.sound');
    if (v !== null) enabled = v === '1';
  } catch {
    /* ignore */
  }
  return enabled;
}

function ac(): AudioContext | null {
  if (!enabled) return null;
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.08, when = 0) {
  const c = ac();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, c.currentTime + when);
  g.gain.exponentialRampToValueAtTime(gain, c.currentTime + when + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + when + dur);
  o.connect(g).connect(c.destination);
  o.start(c.currentTime + when);
  o.stop(c.currentTime + when + dur + 0.05);
}

export const sfx = {
  move: () => tone(520, 0.12, 'triangle', 0.05),
  yourTurn: () => {
    tone(660, 0.1, 'sine', 0.07);
    tone(880, 0.16, 'sine', 0.07, 0.12);
  },
  hidden: () => tone(180, 0.25, 'sawtooth', 0.03),
  reveal: () => {
    tone(220, 0.5, 'sawtooth', 0.05);
    tone(330, 0.5, 'sawtooth', 0.05, 0.08);
    tone(440, 0.8, 'triangle', 0.07, 0.16);
  },
  join: () => {
    tone(740, 0.08, 'sine', 0.05);
    tone(988, 0.14, 'sine', 0.05, 0.09);
  },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', 0.07, i * 0.13)),
  lose: () => [392, 349, 311, 262].forEach((f, i) => tone(f, 0.4, 'sawtooth', 0.04, i * 0.18)),
};
