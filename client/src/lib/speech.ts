/** Spoken announcements for the TV, using the browser's own voices. Off by default, toggled on the TV. */
const KEY = 'sy.speak';
export function speakEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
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
export function speak(text: string) {
  if (!speechSupported() || !speakEnabled()) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-GB';
  u.rate = 0.95;
  speechSynthesis.speak(u);
}

/** Reads text aloud right now, whatever the TV announcement setting is (the phone's "read to me" button). */
export function speakNow(text: string) {
  if (!speechSupported()) return false;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-GB';
  u.rate = 0.9;
  speechSynthesis.speak(u);
  return true;
}
