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
    `Scotland Yard: ${recap.headline}.`,
    `${t.rounds} rounds, ${t.revealsSeen} reveals, longest hidden streak ${t.hiddenStreak}, ${Math.max(1, Math.round(t.durationMs / 60000))} min.`,
    ...recap.awards.slice(0, 3).map((a) => `${a.title}: ${a.who || 'Mr. X'}`),
    `Room ${code}`,
    game.winner === 'mrx' ? 'Mr. X got away.' : 'The detectives got their man.',
  ].join('\n');
}

/** Draws the shareable result card: headline, the route over the map, key numbers and awards. */
export async function renderShareCard(recap: Recap, game: PublicGameState, opts: { roomName: string; code: string }): Promise<Blob> {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d')!;
  const serif = '"DM Serif Display", Georgia, serif';
  const sans = 'Inter, system-ui, sans-serif';

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0f1a16');
  bg.addColorStop(1, '#070d0b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(200, 0, 0, 200, 0, 700);
  glow.addColorStop(0, 'rgba(27,231,214,.18)');
  glow.addColorStop(1, 'rgba(27,231,214,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#ecd299';
  ctx.font = `600 26px ${sans}`;
  ctx.fillText('SCOTLAND YARD', 60, 84);
  ctx.fillStyle = '#8ea296';
  ctx.font = `500 24px ${sans}`;
  ctx.textAlign = 'right';
  ctx.fillText(`${opts.roomName}  ·  Room ${opts.code}`, W - 60, 84);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#f4efe0';
  ctx.font = `64px ${serif}`;
  const lines = wrap(ctx, recap.headline, W - 120).slice(0, 3);
  lines.forEach((l, i) => ctx.fillText(l, 60, 170 + i * 74));
  const mapY = 170 + lines.length * 74 + 10;
  const mapH = 640;
  const mapW = W - 120;

  // Map with the route drawn on it.
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(60, mapY, mapW, mapH, 28);
  ctx.clip();
  ctx.fillStyle = '#0a110f';
  ctx.fillRect(60, mapY, mapW, mapH);
  const img = await loadImage(board.data.nightImage ?? (board.data.printed ? board.data.image ?? '/board.webp' : '/board-night.webp'));
  const bw = board.data.width;
  const bh = board.data.height;
  const sc = Math.max(mapW / bw, mapH / bh);
  const ox = 60 + (mapW - bw * sc) / 2;
  const oy = mapY + (mapH - bh * sc) / 2;
  if (img) ctx.drawImage(img, ox, oy, bw * sc, bh * sc);
  const pt = (id: number) => {
    const s = board.stations.get(id)!;
    return { x: ox + s.x * sc, y: oy + s.y * sc };
  };
  const route = [recap.starts.mrx, ...recap.steps.filter((s) => s.kind === 'mrx').map((s) => s.to)].filter((id) => board.stations.has(id));
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const [w, a, c] of [
    [18, 0.12, '#ffcc33'],
    [10, 0.3, '#ffcc33'],
    [4, 1, '#fff3c4'],
  ] as const) {
    ctx.strokeStyle = c;
    ctx.globalAlpha = a;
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
  route.forEach((id, i) => {
    const p = pt(id);
    ctx.fillStyle = '#ffcc33';
    ctx.beginPath();
    ctx.arc(p.x, p.y, i === 0 || i === route.length - 1 ? 11 : 5, 0, 7);
    ctx.fill();
  });
  game.detectiveOrder.forEach((id) => {
    const p = pt(game.detectives[id].station);
    ctx.fillStyle = detectiveColor(game.detectiveOrder, id);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 13, 0, 7);
    ctx.fill();
    ctx.stroke();
  });
  const fx = route.length ? pt(route[route.length - 1]) : null;
  if (fx) {
    ctx.fillStyle = '#0a110f';
    ctx.strokeStyle = '#ecd299';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(fx.x, fx.y, 20, 0, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ecd299';
    ctx.font = `700 22px ${sans}`;
    ctx.textAlign = 'center';
    ctx.fillText('X', fx.x, fx.y + 8);
    ctx.textAlign = 'left';
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(236,210,153,.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(60, mapY, mapW, mapH, 28);
  ctx.stroke();

  // Number tiles.
  const t = recap.totals;
  const tiles: Array<[string, string]> = [
    ['Rounds', String(t.rounds)],
    ['Reveals', String(t.revealsSeen)],
    ['Hidden streak', String(t.hiddenStreak)],
    ['Minutes', String(Math.max(1, Math.round(t.durationMs / 60000)))],
  ];
  const ty = mapY + mapH + 36;
  const tw = (mapW - 3 * 18) / 4;
  tiles.forEach(([label, v], i) => {
    const x = 60 + i * (tw + 18);
    ctx.fillStyle = 'rgba(21,35,29,.9)';
    ctx.beginPath();
    ctx.roundRect(x, ty, tw, 118, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(236,210,153,.18)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#ecd299';
    ctx.font = `52px ${serif}`;
    ctx.fillText(v, x + 22, ty + 62);
    ctx.fillStyle = '#8ea296';
    ctx.font = `500 20px ${sans}`;
    ctx.fillText(label.toUpperCase(), x + 22, ty + 98);
  });

  // Awards.
  let ay = ty + 118 + 56;
  ctx.font = `600 22px ${sans}`;
  recap.awards.slice(0, 3).forEach((a) => {
    ctx.fillStyle = '#ecd299';
    ctx.font = `600 26px ${sans}`;
    ctx.fillText(`${a.title}`, 60, ay);
    ctx.fillStyle = '#f4efe0';
    ctx.font = `500 26px ${sans}`;
    ctx.fillText(a.who || 'Mr. X', 60 + ctx.measureText(`${a.title}  `).width + 12, ay);
    ay += 44;
  });

  ctx.fillStyle = '#8ea296';
  ctx.font = `500 22px ${sans}`;
  ctx.fillText(new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }), 60, H - 50);
  ctx.textAlign = 'right';
  ctx.fillText(game.winner === 'mrx' ? 'Mr. X got away' : 'The detectives win', W - 60, H - 50);

  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('Could not render image'))), 'image/png'));
}
