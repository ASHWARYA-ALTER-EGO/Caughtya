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

let master: GainNode | null = null;

function out(c: AudioContext): AudioNode {
  if (!master) {
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 6;
    master = c.createGain();
    master.gain.value = 2.4;
    master.connect(comp);
    comp.connect(c.destination);
  }
  return master;
}

function ac(): AudioContext | null {
  if (!enabled) return null;
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

/**
 * Browsers only allow audio after a tap or click, and iPhones are strict about it.
 * Called from the first user gesture: creates the context, resumes it and plays one silent sample.
 */
export function unlockAudio() {
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    // iOS: play through the media channel so the ringer / silent switch does not mute Web Audio.
    const nav = navigator as unknown as { audioSession?: { type: string } };
    if (nav.audioSession) nav.audioSession.type = 'playback';
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    const buf = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0);
    out(ctx);
    void loadSamples();
  } catch {
    /* audio not available on this device */
  }
}
export function audioReady(): boolean {
  return !!ctx && ctx.state === 'running';
}

const CLIP_NAMES = ['taxi', 'bus', 'underground', 'ferry', 'turn', 'reveal', 'win', 'lose', 'confirm', 'select', 'join', 'tick', 'warn', 'hidden', 'click', 'error', 'role'];
// --- recorded sounds live in client/public/sfx; replace any of them with your own file of the same name
const samples: Partial<Record<string, AudioBuffer>> = {};
let samplesLoading: Promise<void> | null = null;
export function loadSamples(): Promise<void> {
  if (samplesLoading) return samplesLoading;
  samplesLoading = (async () => {
    if (!ctx) return;
    for (const name of CLIP_NAMES) {
      for (const ext of ['mp3', 'ogg', 'wav', 'm4a']) {
        try {
          const r = await fetch(`/sfx/${name}.${ext}`);
          if (!r.ok || !(r.headers.get('content-type') ?? '').startsWith('audio')) continue;
          samples[name] = await ctx.decodeAudioData(await r.arrayBuffer());
          break;
        } catch {
          /* no file for this one: the built-in sound is used */
        }
      }
    }
  })();
  return samplesLoading;
}
/** Plain <audio> playback: the fallback when Web Audio is blocked, and it also ignores the iPhone silent switch. */
const clips: Record<string, HTMLAudioElement> = {};
function playClipElement(name: string): boolean {
  if (!enabled || typeof Audio === 'undefined') return false;
  try {
    const el = (clips[name] ??= new Audio(`/sfx/${name}.wav`));
    el.currentTime = 0;
    void el.play().catch(() => {});
    return true;
  } catch {
    return false;
  }
}
/** Recorded file if available, else a plain audio element when Web Audio is not running. False means use the built-in synth. */
export function playClip(name: string, opts?: ClipOpts): boolean {
  if (playSample(name, opts)) return true;
  if (!audioReady()) return playClipElement(name);
  return false;
}
/** `gain` scales the recording; `seconds` cuts a long recording short with a fade, so repeated sounds never drag on. */
export interface ClipOpts {
  gain?: number;
  seconds?: number;
}
function playSample(name: string, opts?: ClipOpts): boolean {
  const buf = samples[name];
  const c = ac();
  if (!buf || !c) return false;
  const src = c.createBufferSource();
  src.buffer = buf;
  const g = c.createGain();
  const len = Math.min(buf.duration, opts?.seconds ?? buf.duration);
  const level = opts?.gain ?? 1;
  g.gain.setValueAtTime(level, c.currentTime);
  if (len < buf.duration) {
    g.gain.setValueAtTime(level, c.currentTime + Math.max(0, len - 0.25));
    g.gain.linearRampToValueAtTime(0.0001, c.currentTime + len);
  }
  src.connect(g).connect(out(c));
  src.start(0, 0, len);
  return true;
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
  o.connect(g).connect(out(c));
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
  src.connect(f).connect(g).connect(out(c));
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
  o.connect(g).connect(out(c));
  o.start(c.currentTime + when);
  o.stop(c.currentTime + when + dur + 0.05);
}

export const transportSfx = {
  /** Cab: two taxi honks, then an engine pulling away. */
  taxi: () => {
    if (playClip('taxi', { gain: 0.5, seconds: 0.9 })) return;
    tone(440, 0.16, 'square', 0.07);
    tone(554, 0.16, 'square', 0.06);
    tone(440, 0.2, 'square', 0.07, 0.24);
    tone(554, 0.2, 'square', 0.06, 0.24);
    sweep(60, 170, 0.9, 'sawtooth', 0.08, 0.5);
    noise(0.9, 0.5, 0.07, 250, 1000, 0.8);
  },
  /** Bus: low horn, air-brake hiss, diesel idle. */
  bus: () => {
    if (playClip('bus', { gain: 0.65, seconds: 1.5 })) return;
    tone(147, 0.7, 'sawtooth', 0.09);
    tone(185, 0.7, 'sawtooth', 0.07);
    noise(0.6, 0.75, 0.13, 6500, 3000, 0.6, 'highpass');
    sweep(48, 85, 1.1, 'sawtooth', 0.09, 0.75);
    noise(1.1, 0.75, 0.05, 120, 300, 0.8);
  },
  /** Underground: door chime, rising rumble and whoosh. */
  underground: () => {
    if (playClip('underground', { gain: 0.65, seconds: 1.6 })) return;
    tone(988, 0.22, 'sine', 0.09);
    tone(740, 0.34, 'sine', 0.09, 0.25);
    sweep(35, 130, 1.4, 'sawtooth', 0.09, 0.6);
    noise(1.4, 0.6, 0.1, 150, 2800, 0.7);
  },
  /** Ferry: deep ship horn and a water wash. */
  ferry: () => {
    if (playClip('ferry', { gain: 0.7, seconds: 1.8 })) return;
    tone(98, 1.6, 'sawtooth', 0.1);
    tone(147, 1.6, 'sawtooth', 0.07);
    tone(49, 1.6, 'sine', 0.12);
    noise(1.8, 0.25, 0.07, 400, 1800, 0.5);
  },
};

/** How much of the vehicle sound you want: everything, a quiet tick per move, or none. Voices and alerts are not affected. */
export type SoundMix = 'full' | 'calm' | 'off';
export function soundMix(): SoundMix {
  try {
    const v = localStorage.getItem('sy.mix');
    if (v === 'full' || v === 'calm' || v === 'off') return v;
  } catch {
    /* ignore */
  }
  return 'calm';
}
export function setSoundMix(m: SoundMix) {
  try {
    localStorage.setItem('sy.mix', m);
  } catch {
    /* ignore */
  }
}

const lastVehicle: Record<string, number> = {};
const SOFT: Record<string, number> = { taxi: 520, bus: 420, underground: 330, ferry: 260 };

/**
 * Sound for a move by ticket. Black tickets keep the mode secret, so they get the muted sound.
 * The full recordings are for a move you care about; when the same vehicle repeats within a few seconds it drops to a
 * soft tick, so a round of taxis does not become a wall of honking.
 */
export function playTransport(ticket: string, own = true) {
  const mix = soundMix();
  if (ticket === 'black') return sfx.hidden();
  if (mix === 'off') return;
  const now = Date.now();
  const recent = now - (lastVehicle[ticket] ?? 0) < 6000;
  lastVehicle[ticket] = now;
  const soft = mix === 'calm' || recent || !own;
  if (soft) {
    const f = SOFT[ticket];
    if (f) tone(f, 0.09, 'triangle', 0.035);
    else sfx.move();
    return;
  }
  if (ticket === 'taxi') transportSfx.taxi();
  else if (ticket === 'bus') transportSfx.bus();
  else if (ticket === 'underground') transportSfx.underground();
  else if (ticket === 'ferry') transportSfx.ferry();
  else sfx.move();
}

/** Recorded clip if there is one, otherwise the built-in synthesised sound. */
const clip = (name: string, synth: () => void) => () => {
  if (!playClip(name)) synth();
};

export const sfx = {
  move: () => tone(520, 0.12, 'triangle', 0.05),
  yourTurn: clip('turn', () => {
    tone(660, 0.1, 'sine', 0.07);
    tone(880, 0.16, 'sine', 0.07, 0.12);
  }),
  hidden: clip('hidden', () => tone(180, 0.25, 'sawtooth', 0.03)),
  reveal: clip('reveal', () => {
    tone(220, 0.5, 'sawtooth', 0.05);
    tone(330, 0.5, 'sawtooth', 0.05, 0.08);
    tone(440, 0.8, 'triangle', 0.07, 0.16);
  }),
  /** Mr. X has just moved and shows himself next round: three rising pings, like a sonar closing in. */
  sonar: () => [0, 0.34, 0.62].forEach((d, i) => tone(520 + i * 160, 0.22, 'sine', 0.06, d)),
  join: clip('join', () => {
    tone(740, 0.08, 'sine', 0.05);
    tone(988, 0.14, 'sine', 0.05, 0.09);
  }),
  win: clip('win', () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', 0.07, i * 0.13))),
  lose: clip('lose', () => [392, 349, 311, 262].forEach((f, i) => tone(f, 0.4, 'sawtooth', 0.04, i * 0.18))),
  role: clip('role', () => {
    tone(70, 0.25, 'sine', 0.12);
    tone(70, 0.25, 'sine', 0.12, 0.28);
    tone(466, 0.9, 'triangle', 0.06, 0.75);
  }),
};
