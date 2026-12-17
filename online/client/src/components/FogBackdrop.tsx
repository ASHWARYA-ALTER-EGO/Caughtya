import { useEffect, useRef } from 'react';

/** A slow green fog behind the page (Vanta, loaded only when the page is shown). Skipped for people who asked for less motion. */
export function FogBackdrop() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let effect: { destroy: () => void } | undefined;
    let dead = false;
    void (async () => {
      try {
        const [THREE, mod] = await Promise.all([import('three'), import('vanta/src/vanta.fog.js')]);
        if (dead || !ref.current) return;
        effect = mod.default({
          el: ref.current,
          THREE: (THREE as { default?: unknown }).default ?? THREE,
          mouseControls: true,
          touchControls: true,
          gyroControls: false,
          minHeight: 200,
          minWidth: 200,
          baseColor: 0x06150d,
          lowlightColor: 0x0c3a24,
          midtoneColor: 0x1b6b43,
          highlightColor: 0x6fcf8c,
          blurFactor: 0.7,
          speed: 1.1,
          zoom: 0.9,
        });
      } catch {
        /* the plain green background stays */
      }
    })();
    return () => {
      dead = true;
      effect?.destroy();
    };
  }, []);
  return <div ref={ref} className="fog-backdrop" aria-hidden />;
}
