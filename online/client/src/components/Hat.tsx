/** A detective's hat in the player's own colour. */
export function HatIcon({ color, size = 36 }: { color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <ellipse cx="24" cy="33" rx="21" ry="6.5" fill={color} stroke="#11100f" strokeWidth="2.6" />
      <path d="M10 31 C10 16 16 9 24 9 C32 9 38 16 38 31 C33 35 15 35 10 31 Z" fill={color} stroke="#11100f" strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M10.5 28 C17 31 31 31 37.5 28" fill="none" stroke="#11100f" strokeWidth="4.2" strokeLinecap="round" />
      <path d="M16 15 C18 11.5 21 10.5 24 10.5" fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
