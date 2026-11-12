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

export function tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.08, when = 0) {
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


export function noise(dur: number, when: number, gain: number, from: number, to: number, q = 1, kind: BiquadFilterType = 'bandpass') {
  const c = ac();
  if (!c) return;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = kind;
  f.Q.value = q;
  f.frequency.setValueAtTime(from, c.currentTime + when);
  f.frequency.exponentialRampToValueAtTime(to, c.currentTime + when + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, c.currentTime + when);
  g.gain.exponentialRampToValueAtTime(gain, c.currentTime + when + dur * 0.3);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + when + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(c.currentTime + when);
}

export function sweep(from: number, to: number, dur: number, type: OscillatorType, gain: number, when = 0) {
  const c = ac();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, c.currentTime + when);
  o.frequency.exponentialRampToValueAtTime(to, c.currentTime + when + dur);
  g.gain.setValueAtTime(0.0001, c.currentTime + when);
  g.gain.exponentialRampToValueAtTime(gain, c.currentTime + when + dur * 0.15);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + when + dur);
  o.connect(g).connect(c.destination);
  o.start(c.currentTime + when);
  o.stop(c.currentTime + when + dur + 0.05);
}

export const transportSfx = {
  /** Cab: two quick honks and an engine pull-away. */
  taxi: () => {
    tone(420, 0.14, 'square', 0.035);
    tone(530, 0.14, 'square', 0.03);
    tone(420, 0.16, 'square', 0.035, 0.2);
    tone(530, 0.16, 'square', 0.03, 0.2);
    sweep(70, 150, 0.7, 'sawtooth', 0.04, 0.42);
    noise(0.7, 0.42, 0.04, 300, 900, 0.8);
  },
  /** Bus: low horn, air-brake hiss, diesel idle. */
  bus: () => {
    tone(155, 0.55, 'sawtooth', 0.05);
    tone(196, 0.55, 'sawtooth', 0.035);
    noise(0.5, 0.6, 0.07, 6000, 3000, 0.6, 'highpass');
    sweep(55, 90, 0.8, 'sawtooth', 0.045, 0.6);
  },
  /** Underground: rising rumble, door chime, whoosh. */
  underground: () => {
    tone(880, 0.2, 'sine', 0.05);
    tone(660, 0.3, 'sine', 0.05, 0.22);
    sweep(40, 120, 1.1, 'sawtooth', 0.05, 0.5);
    noise(1.1, 0.5, 0.06, 200, 2500, 0.7);
  },
  /** Ferry: deep ship horn plus water wash. */
  ferry: () => {
    tone(98, 1.3, 'sawtooth', 0.06);
    tone(147, 1.3, 'sawtooth', 0.04);
    tone(49, 1.3, 'sine', 0.07);
    noise(1.4, 0.2, 0.04, 500, 1800, 0.5);
  },
};

/** Sound for a move by ticket. Black tickets keep the mode secret, so they get the muted sound. */
export function playTransport(ticket: string) {
  if (ticket === 'taxi') transportSfx.taxi();
  else if (ticket === 'bus') transportSfx.bus();
  else if (ticket === 'underground') transportSfx.underground();
  else if (ticket === 'ferry') transportSfx.ferry();
  else if (ticket === 'black') sfx.hidden();
  else sfx.move();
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
