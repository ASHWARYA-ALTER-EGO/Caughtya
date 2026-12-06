import { useEffect } from 'react';

type WakeLock = { release: () => Promise<void> };

/**
 * A tiny silent looping video. Phones do not lock while a video is playing, and unlike the Wake Lock API this works on
 * plain http pages (the game runs over http on the home network, where Wake Lock is not allowed).
 */
function makeVideo(): HTMLVideoElement {
  const v = document.createElement('video');
  v.setAttribute('playsinline', '');
  v.setAttribute('webkit-playsinline', '');
  v.setAttribute('aria-hidden', 'true');
  v.muted = true;
  v.loop = true;
  v.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0.01;pointer-events:none;z-index:-1';
  for (const [src, type] of [['/keepawake.mp4', 'video/mp4'], ['/keepawake.webm', 'video/webm']] as const) {
    const s = document.createElement('source');
    s.src = src;
    s.type = type;
    v.appendChild(s);
  }
  document.body.appendChild(v);
  return v;
}

/** Keeps the phone screen on while the game is open, so a locked screen does not drop the player out. */
export function useKeepAwake() {
  useEffect(() => {
    let lock: WakeLock | null = null;
    let video: HTMLVideoElement | null = null;
    let gone = false;

    const playVideo = () => {
      video ??= makeVideo();
      void video.play().catch(() => {
        /* needs a tap first: tried again on the next one */
      });
    };
    const take = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<WakeLock> } };
        if (nav.wakeLock && window.isSecureContext) {
          lock = await nav.wakeLock.request('screen');
          if (gone) void lock.release();
          return;
        }
      } catch {
        /* refused: use the video instead */
      }
      playVideo();
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void take();
    };
    // Browsers only start video or wake locks after a tap, so try again on every tap until it holds.
    const onTap = () => {
      if (lock || (video && !video.paused)) return;
      void take();
    };
    void take();
    document.addEventListener('visibilitychange', onVisible);
    document.addEventListener('touchend', onTap, true);
    document.addEventListener('click', onTap, true);
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', onVisible);
      document.removeEventListener('touchend', onTap, true);
      document.removeEventListener('click', onTap, true);
      void lock?.release();
      if (video) {
        video.pause();
        video.remove();
      }
    };
  }, []);
}
