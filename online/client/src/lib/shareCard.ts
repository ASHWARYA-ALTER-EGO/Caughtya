import { board, type PublicGameState, type Recap } from '@sy/shared';
import { detectiveColor } from './format';

const W = 1080;
const H = 1350;

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const t = line ? `${line} ${word}` : word;
    if (ctx.measureText(t).width > maxW && line) {
      out.push(line);
      line = word;
    } else line = t;
  }
  if (line) out.push(line);
  return out;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = src;
  });
}

export function recapText(recap: Recap, game: PublicGameState, code: string): string {
  const t = recap.totals;
  return [
    `Caughtya: ${recap.headline}.`,
    `${t.rounds} rounds, ${t.revealsSeen} reveals, longest hidden streak ${t.hiddenStreak}, ${Math.max(1, Math.round(t.durationMs / 60000))} min.`,
    ...recap.awards.slice(0, 3).map((a) => `${a.title}: ${a.who || 'Mr. X'}`),
    `Room ${code}`,
    game.winner === 'mrx' ? 'Mr. X got away.' : 'The detectives got their man.',
  ].join('\n');
}

export interface Viewer {
  name: string;
  role: 'mrx' | 'detective' | null;
  won: boolean | null;
}

/** The big word on the card, from the point of view of whoever is sharing it. */
function verdictFor(game: PublicGameState, v?: Viewer): { word: string; sub: string; good: boolean } {
  const mrxWon = game.winner === 'mrx';
  if (v?.role === 'mrx') return v.won ? { word: 'VANISHED', sub: 'Mr. X slipped through London', good: true } : { word: 'CAUGHT', sub: 'The net closed in', good: false };
  if (v?.role === 'detective') return v.won ? { word: 'GOTCHA', sub: 'Mr. X is behind bars', good: true } : { word: 'OUTFOXED', sub: 'Mr. X got away', good: false };
  return mrxWon ? { word: 'ESCAPED', sub: 'Mr. X got away', good: true } : { word: 'CAUGHT', sub: 'The detectives got their man', good: true };
}

/** Draws the shareable result card: a poster with the verdict up front, the chase on a pinned photo and the numbers as stamps. */
export async function renderShareCard(recap: Recap, game: PublicGameState, opts: { roomName: string; code: string; viewer?: Viewer }): Promise<Blob> {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d')!;
  const sans = '"Space Grotesk", Inter, system-ui, sans-serif';
  const cond = '"Barlow Condensed", "Archivo Black", Impact, "Arial Narrow", sans-serif';
  try {
    await Promise.all([document.fonts.load(`900 200px ${cond}`), document.fonts.load(`700 30px ${sans}`)]);
  } catch {
    /* fall back to the system faces */
  }
  const v = verdictFor(game, opts.viewer);
  const accent = v.good ? '#f2c230' : '#ff6a4d';
  const [logo, tape, img] = await Promise.all([
    loadImage('/art/s/logo.webp'),
    loadImage('/art/s/tape.webp'),
    loadImage(board.data.nightImage ?? (board.data.printed ? board.data.image ?? '/board.webp' : '/board-night.webp')),
  ]);

  // Background: deep green, a spotlight, and a halftone of dots.
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#12432c');
  bg.addColorStop(1, '#05140d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const spot = ctx.createRadialGradient(W * 0.3, 320, 0, W * 0.3, 320, 760);
  spot.addColorStop(0, v.good ? 'rgba(242,194,48,.30)' : 'rgba(255,106,77,.28)');
  spot.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,.05)';
  for (let y = 18; y < H; y += 26) for (let x = (y / 26) % 2 ? 9 : 22; x < W; x += 26) ctx.fillRect(x, y, 4, 4);

  // Diagonal band behind the verdict.
  ctx.save();
  ctx.translate(W / 2, 360);
  ctx.rotate(-0.07);
  ctx.fillStyle = accent;
  ctx.fillRect(-W, -150, W * 2, 300);
  ctx.fillStyle = 'rgba(0,0,0,.18)';
  ctx.fillRect(-W, 150, W * 2, 14);
  ctx.restore();

  // Top row: logo and room code.
  if (logo) ctx.drawImage(logo, 54, 40, (logo.width / logo.height) * 96, 96);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f6efdc';
  ctx.font = `700 28px ${sans}`;
  ctx.fillText(opts.roomName.slice(0, 26), W - 54, 76);
  ctx.fillStyle = 'rgba(246,239,220,.7)';
  ctx.font = `600 24px ${sans}`;
  ctx.fillText(`Room ${opts.code}`, W - 54, 112);
  ctx.textAlign = 'left';

  // The verdict.
  ctx.save();
  ctx.translate(W / 2, 372);
  ctx.rotate(-0.07);
  ctx.textAlign = 'center';
  let size = 270;
  ctx.font = `900 ${size}px ${cond}`;
  while (ctx.measureText(v.word).width > W - 110 && size > 120) {
    size -= 10;
    ctx.font = `900 ${size}px ${cond}`;
  }
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.fillText(v.word, 8, size * 0.36 + 8);
  ctx.fillStyle = '#10140f';
  ctx.fillText(v.word, 0, size * 0.36);
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f6efdc';
  ctx.font = `700 34px ${sans}`;
  ctx.fillText(v.sub, W / 2, 590);
  if (opts.viewer?.name) {
    ctx.fillStyle = 'rgba(246,239,220,.65)';
    ctx.font = `600 26px ${sans}`;
    ctx.fillText(`${opts.viewer.name}${opts.viewer.role ? ` · ${opts.viewer.role === 'mrx' ? 'Mr. X' : 'Detective'}` : ''}`, W / 2, 632);
  }
  ctx.textAlign = 'left';

  // The chase, as a pinned photo.
  const px = 90;
  const py = 712;
  const pw = W - 180;
  const ph = 300;
  ctx.save();
  ctx.translate(W / 2, py + ph / 2);
  ctx.rotate(0.018);
  ctx.translate(-W / 2, -(py + ph / 2));
  ctx.shadowColor = 'rgba(0,0,0,.55)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = '#f6efdc';
  ctx.fillRect(px - 16, py - 16, pw + 32, ph + 32);
  ctx.shadowColor = 'transparent';
  ctx.beginPath();
  ctx.rect(px, py, pw, ph);
  ctx.clip();
  ctx.fillStyle = '#0a110f';
  ctx.fillRect(px, py, pw, ph);
  const bw = board.data.width;
  const bh = board.data.height;
  const sc = Math.max(pw / bw, ph / bh);
  const ox = px + (pw - bw * sc) / 2;
  const oy = py + (ph - bh * sc) / 2;
  if (img) ctx.drawImage(img, ox, oy, bw * sc, bh * sc);
  const pt = (id: number) => {
    const st = board.stations.get(id)!;
    return { x: ox + st.x * sc, y: oy + st.y * sc };
  };
  const route = [recap.starts.mrx, ...recap.steps.filter((x) => x.kind === 'mrx').map((x) => x.to)].filter((id) => board.stations.has(id));
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const [w, al, c] of [[16, 0.18, '#ffcc33'], [8, 0.4, '#ffcc33'], [4, 1, '#fff3c4']] as const) {
    ctx.strokeStyle = c;
    ctx.globalAlpha = al;
    ctx.lineWidth = w;
    ctx.beginPath();
    route.forEach((id, i) => {
      const p = pt(id);
      if (i) ctx.lineTo(p.x, p.y);
      else ctx.moveTo(p.x, p.y);
    });
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  game.detectiveOrder.forEach((id) => {
    const p = pt(game.detectives[id].station);
    ctx.fillStyle = detectiveColor(game.detectiveOrder, id);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 12, 0, 7);
    ctx.fill();
    ctx.stroke();
  });
  const fx = route.length ? pt(route[route.length - 1]) : null;
  if (fx) {
    ctx.fillStyle = '#0a110f';
    ctx.strokeStyle = '#f2c230';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(fx.x, fx.y, 19, 0, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f2c230';
    ctx.font = `800 22px ${sans}`;
    ctx.textAlign = 'center';
    ctx.fillText('X', fx.x, fx.y + 8);
    ctx.textAlign = 'left';
  }
  ctx.restore();
  if (tape) {
    ctx.save();
    ctx.translate(W / 2, py - 20);
    ctx.rotate(-0.06);
    ctx.drawImage(tape, -110, -34, 220, (tape.height / tape.width) * 220);
    ctx.restore();
  }

  // Numbers as stamps.
  const t = recap.totals;
  const tiles: Array<[string, string]> = [
    ['rounds', String(t.rounds)],
    ['reveals', String(t.revealsSeen)],
    ['hidden streak', String(t.hiddenStreak)],
    ['minutes', String(Math.max(1, Math.round(t.durationMs / 60000)))],
  ];
  const ty = py + ph + 58;
  const tw = (W - 108 - 3 * 16) / 4;
  tiles.forEach(([label, val], i) => {
    const x = 54 + i * (tw + 16);
    ctx.fillStyle = 'rgba(255,255,255,.07)';
    ctx.beginPath();
    ctx.roundRect(x, ty, tw, 120, 22);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.font = `900 62px ${cond}`;
    ctx.fillText(val, x + 20, ty + 66);
    ctx.fillStyle = 'rgba(246,239,220,.75)';
    ctx.font = `600 20px ${sans}`;
    ctx.fillText(label, x + 20, ty + 98);
  });

  // Awards.
  let ay = ty + 120 + 52;
  recap.awards.slice(0, 1).forEach((a) => {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(70, ay - 9, 8, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#f6efdc';
    ctx.font = `700 28px ${sans}`;
    ctx.fillText(`${a.title}`, 92, ay);
    ctx.fillStyle = 'rgba(246,239,220,.7)';
    ctx.font = `600 28px ${sans}`;
    ctx.fillText(a.who || 'Mr. X', 92 + ctx.measureText(`${a.title}   `).width, ay);
    ay += 46;
  });

  // Footer bar.
  ctx.fillStyle = accent;
  ctx.fillRect(0, H - 92, W, 92);
  ctx.fillStyle = '#10140f';
  ctx.font = `900 40px ${cond}`;
  ctx.fillText('CAN YOU CATCH THEM?', 54, H - 36);
  ctx.textAlign = 'right';
  ctx.font = `700 26px ${sans}`;
  ctx.fillText(location.host, W - 54, H - 38);
  ctx.textAlign = 'left';

  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('Could not render image'))), 'image/png'));
}
