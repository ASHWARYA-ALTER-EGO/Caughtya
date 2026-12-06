/** Spoken announcements for the TV, using the browser's own voices. On by default on the TV, toggled with Voice. */
const KEY = 'sy.speak';
export function speakEnabled(): boolean {
  try {
    const v = localStorage.getItem(KEY);
    return v === null ? true : v === '1';
  } catch {
    return false;
  }
}
export function setSpeakEnabled(v: boolean) {
  try {
    localStorage.setItem(KEY, v ? '1' : '0');
  } catch {
    /* ignore */
  }
  if (!v) speechSynthesis?.cancel();
}
export function speechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

/** A warm, gentle female narrator. The natural "online" voices first (Edge, Windows 11), then the usual
 * female system voices on Chrome, iPhone, Android and Mac. The host can pick another one on the TV. */
const VOICE_KEY = 'sy.voice';
const FEMALE = /sonia|libby|maisie|hollie|abbi|bella|olivia|amber|ashley|aria|jenny|michelle|emma|ava|clara|natasha|hazel|susan|zira|female|samantha|karen|moira|tessa|serena|kate|fiona|victoria|allison|catherine|veena|martha|stephanie|nicky/i;
const MALE = /ryan|daniel|george|thomas|arthur|oliver|david|mark|guy|james|alfie|elliot|noah|ethan|brian|eric|male(?!.*female)|fred|alex|tom|aaron|gordon|lee|rishi/i;
let chosen: SpeechSynthesisVoice | null | undefined;

export function voiceScore(v: SpeechSynthesisVoice): number {
  let s = 0;
  if (FEMALE.test(v.name)) s += 10;
  if (MALE.test(v.name) && !FEMALE.test(v.name)) s -= 12;
  if (/natural|online|neural|premium|enhanced/i.test(v.name)) s += 5;
  if (/en-GB/i.test(v.lang)) s += 3;
  else if (/^en/i.test(v.lang)) s += 1;
  else s -= 30;
  if (/novelty|whisper|bad news|bells|zarvox|trinoids|cellos|organ|jester|bubbles|boing/i.test(v.name)) s -= 50;
  return s;
}

/** English voices, the nicest female ones first, for the TV's voice picker. */
export function narratorVoices(): SpeechSynthesisVoice[] {
  if (!speechSupported()) return [];
  return speechSynthesis.getVoices().filter((v) => /^en/i.test(v.lang)).sort((a, b) => voiceScore(b) - voiceScore(a));
}
export function chosenVoiceName(): string | null {
  try {
    return localStorage.getItem(VOICE_KEY);
  } catch {
    return null;
  }
}
export function setNarratorVoice(name: string | null) {
  try {
    if (name) localStorage.setItem(VOICE_KEY, name);
    else localStorage.removeItem(VOICE_KEY);
  } catch {
    /* ignore */
  }
  chosen = undefined;
}

function narratorVoice(): SpeechSynthesisVoice | null {
  if (chosen) return chosen;
  const all = speechSynthesis.getVoices();
  if (!all.length) return null;
  const want = chosenVoiceName();
  chosen = (want && all.find((v) => v.name === want)) || [...all].sort((a, b) => voiceScore(b) - voiceScore(a))[0] || null;
  return chosen;
}
if (speechSupported()) speechSynthesis.addEventListener?.('voiceschanged', () => (chosen = undefined));

function utter(text: string, rate: number) {
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-GB';
  u.rate = rate;
  const v = narratorVoice();
  if (v) {
    u.voice = v;
    u.lang = v.lang;
  }
  // A touch higher and softer: sweeter on the plain system voices, natural voices barely change.
  u.pitch = v && /natural|online|neural/i.test(v.name) ? 1.05 : 1.15;
  u.volume = 0.95;
  return u;
}

/** Queues a line for the TV narrator (lines are read one after another, never cut off). */
export function speak(text: string) {
  if (!speechSupported() || !speakEnabled() || !text) return;
  // Never let a backlog build up: if the table is moving fast, drop older lines.
  if (speechSynthesis.pending) speechSynthesis.cancel();
  speechSynthesis.speak(utter(text, 0.95));
}

/** Reads text aloud right now, whatever the TV announcement setting is (the phone's "read to me" button). */
export function speakNow(text: string) {
  if (!speechSupported()) return false;
  speechSynthesis.cancel();
  speechSynthesis.speak(utter(text, 0.9));
  return true;
}
