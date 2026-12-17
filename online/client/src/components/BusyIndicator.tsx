import { useEffect, useState } from 'react';

/** A round spinner that appears when the server takes more than a moment, so nobody wonders if a tap worked. */
export function BusyIndicator() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let t: number | undefined;
    const h = (e: Event) => {
      const n = (e as CustomEvent<number>).detail;
      window.clearTimeout(t);
      if (n > 0) t = window.setTimeout(() => setOn(true), 350);
      else setOn(false);
    };
    window.addEventListener('sy:busy', h);
    return () => {
      window.removeEventListener('sy:busy', h);
      window.clearTimeout(t);
    };
  }, []);
  if (!on) return null;
  return (
    <div className="busy-pill" role="status" aria-live="polite">
      <span className="busy-ring" aria-hidden />
      Working…
    </div>
  );
}
