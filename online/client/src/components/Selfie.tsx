import { useRef, useState } from 'react';
import { Icon } from './icons';
import { emitAck, useGame } from '../socket';

/** Shrinks whatever the camera gave us to a small square JPEG, on this phone, before anything is sent. */
async function toSmallJpeg(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 128, 128);
  bmp.close();
  return c.toDataURL('image/jpeg', 0.7);
}

/** Take or choose a selfie. Offered in private rooms only; the others in the room see it, nobody else does. */
export function SelfieButton({ has }: { has: boolean }) {
  const { toast } = useGame();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      const photo = await toSmallJpeg(f);
      const r = await emitAck('player:photo', { photo });
      if (!r.ok) toast('error', r.error);
    } catch {
      toast('error', 'That photo could not be used');
    }
    setBusy(false);
  };
  return (
    <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
      <input ref={input} type="file" accept="image/*" capture="user" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
      <button className="btn btn-outline !min-h-[40px] text-sm" disabled={busy} onClick={() => input.current?.click()}>
        <Icon name="camera" size={16} /> {has ? 'Retake selfie' : 'Add a selfie'}
      </button>
      {has && (
        <button className="btn btn-outline !min-h-[40px] text-sm" onClick={() => void emitAck('player:photo', { photo: null })}>
          Remove
        </button>
      )}
      <p className="w-full text-center text-xs opacity-70">Only the people in this private room can see it.</p>
    </div>
  );
}
