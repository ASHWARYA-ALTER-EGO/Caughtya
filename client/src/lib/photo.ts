/**
 * Selfie badges. The phone takes a picture with its own camera (a plain file input, so it works over the
 * hotspot without https), crops it to a small square and keeps it, so every game after that reuses it.
 */
const KEY = 'sy.photo.v1';
const MAX_CHARS = 13_000; // the server accepts up to 14,000

export function savedPhoto(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function rememberPhoto(data: string | null) {
  try {
    if (data) localStorage.setItem(KEY, data);
    else localStorage.removeItem(KEY);
  } catch {
    /* storage blocked: the badge just is not remembered */
  }
}

/** Turns a camera picture into a small square JPEG data URL that fits the server's limit. */
export async function squareSelfie(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('That picture could not be opened'));
      i.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = (img.naturalWidth - side) / 2;
    // Faces sit in the upper part of most selfies.
    const sy = Math.max(0, (img.naturalHeight - side) / 2 - side * 0.08);
    for (const [size, quality] of [[112, 0.78], [96, 0.7], [84, 0.62], [72, 0.55], [64, 0.45]] as const) {
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const g = c.getContext('2d')!;
      g.drawImage(img, sx, sy, side, side, 0, 0, size, size);
      const data = c.toDataURL('image/jpeg', quality);
      if (data.length <= MAX_CHARS) return data;
    }
    throw new Error('That picture is too detailed. Try again in plainer light.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
