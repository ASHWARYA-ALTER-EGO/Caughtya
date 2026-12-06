import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { board, buildRecap, type PlayerPublic, type PublicGameState, type ReplayStep } from '@sy/shared';
import { detectiveColor, playerName, TICKET_LABEL, TRANSPORT_COLOR } from '../lib/format';
import { Icon } from './icons';

/**
 * End-of-game highlight reel: about 30 seconds that replay Mr. X's whole hidden route on the map, with the
 * detectives closing in, "So close!" moments, the reveals, music, and a title and end card.
 * Drawn on a canvas, so the same picture (and its music) can be recorded straight to a video file.
 */
const CW = 1280;
const CH = 720;
const INTRO = 2600;
const OUTRO = 3800;

type Pt = { x: number; y: number };
const at = (id: number): Pt => {
  const s = board.stations.get(id);
  return s ? { x: s.x, y: s.y } : { x: board.data.width / 2, y: board.data.height / 2 };
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export function Reel({ game, players, squad, onClose }: { game: PublicGameState; players: PlayerPublic[]; squad: string; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [run, setRun] = useState(0);
  const [recording, setRecording] = useState(false);
  const [done, setDone] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const recap = useMemo(() => buildRecap(game, (id) => playerName(players, id), board), [game, players]);
  const canRecord = typeof window !== 'undefined' && 'MediaRecorder' in window && !!HTMLCanvasElement.prototype.captureStream;

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const g = c.getContext('2d')!;
    const steps = recap.steps;
    const stepMs = Math.max(260, Math.min(1100, 22000 / Math.max(1, steps.length)));
    const total = INTRO + steps.length * stepMs + OUTRO;
    const map = new Image();
    map.src = board.data.image ?? '/board.webp';
    const faces = new Map<string, HTMLImageElement>();
    for (const p of players) if (p.photo) {
      const im = new Image();
      im.src = p.photo;
      faces.set(p.id, im);
    }
    // "So close!" moments: the end of each round where a detective was a step or less away.
    const close = new Set(recap.pressure.filter((p) => p.dist <= 1).map((p) => p.round));
    const lastStepOfRound = new Map<number, number>();
    steps.forEach((s, i) => lastStepOfRound.set(s.round, i));

    // ---------- music: a small spy-chase loop, scheduled for the whole reel ----------
    const ac = new AudioContext();
    const master = ac.createGain();
    master.gain.value = 0.5;
    master.connect(ac.destination);
    const tape = ac.createMediaStreamDestination();
    master.connect(tape);
    const beat = 60 / 132;
    const t0 = ac.currentTime + 0.1;
    const note = (f: number, when: number, dur: number, type: OscillatorType, vol: number) => {
      const o = ac.createOscillator();
      const v = ac.createGain();
      o.type = type;
      o.frequency.value = f;
      v.gain.setValueAtTime(0.0001, when);
      v.gain.exponentialRampToValueAtTime(vol, when + 0.02);
      v.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      o.connect(v).connect(master);
      o.start(when);
      o.stop(when + dur + 0.05);
    };
    const hat = (when: number) => {
      const len = Math.floor(ac.sampleRate * 0.05);
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ac.createBufferSource();
      src.buffer = buf;
      const hp = ac.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 7000;
      const v = ac.createGain();
      v.gain.value = 0.12;
      src.connect(hp).connect(v).connect(master);
      src.start(when);
    };
    const bass = [55, 55, 65.4, 55, 73.4, 55, 65.4, 49];
    const lead = [440, 523, 494, 392, 440, 659, 587, 523];
    const beats = Math.ceil(total / 1000 / beat);
    for (let b = 0; b < beats; b++) {
      const w = t0 + b * beat;
      note(bass[b % 8] * 2, w, beat * 0.9, 'sawtooth', 0.09);
      hat(w + beat / 2);
      if (b % 2 === 0) hat(w);
      if (b >= 8 && b % 4 !== 3) note(lead[(b >> 1) % 8], w, beat * 0.45, 'square', 0.035);
    }
    // a final chord
    const endAt = t0 + total / 1000 - 2.4;
    for (const f of game.winner === 'mrx' ? [220, 262, 311] : [262, 330, 392, 523]) note(f, endAt, 2.2, 'triangle', 0.08);

    // ---------- optional recording ----------
    let rec: MediaRecorder | null = null;
    const chunks: Blob[] = [];
    if (recording && canRecord) {
      const stream = c.captureStream(30);
      for (const tr of tape.stream.getAudioTracks()) stream.addTrack(tr);
      const type = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((m) => MediaRecorder.isTypeSupported(m));
      rec = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 5_000_000 } : undefined);
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        const blob = new Blob(chunks, { type: rec?.mimeType || 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `scotland-yard-highlights.${(rec?.mimeType || '').includes('mp4') ? 'mp4' : 'webm'}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setSaved(a.download);
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      };
      rec.start(500);
    }

    // ---------- drawing ----------
    const W = board.data.width;
    const H = board.data.height;
    const fit = Math.max(CW / W, CH / H);
    const start = performance.now();
    let raf = 0;
    let cam: Pt = at(recap.starts.mrx);
    setDone(false);

    const positionsAt = (k: number, f: number) => {
      // Everyone's position after k whole steps, plus the step in progress (fraction f).
      const det: Record<string, Pt> = {};
      for (const id of game.detectiveOrder) det[id] = at(recap.starts.detectives[id]);
      let x = at(recap.starts.mrx);
      const trail: Pt[] = [x];
      for (let i = 0; i < Math.min(k, steps.length); i++) {
        const s = steps[i];
        if (s.kind === 'mrx') {
          x = at(s.to);
          trail.push(x);
        } else det[s.playerId] = at(s.to);
      }
      const cur: ReplayStep | undefined = steps[k];
      if (cur && f > 0) {
        const a = at(cur.from);
        const b = at(cur.to);
        const p = { x: lerp(a.x, b.x, ease(f)), y: lerp(a.y, b.y, ease(f)) };
        if (cur.kind === 'mrx') {
          x = p;
          trail.push(p);
        } else det[cur.playerId] = p;
      }
      return { det, x, trail, cur };
    };

    const label = (text: string, x: number, y: number, bg: string, fg: string, size = 30, rot = -0.04) => {
      g.save();
      g.translate(x, y);
      g.rotate(rot);
      g.font = `900 ${size}px "Archivo Black", "Arial Black", sans-serif`;
      const w = g.measureText(text).width + size;
      g.fillStyle = '#11100f';
      g.fillRect(-w / 2 + 6, -size * 0.8 + 6, w, size * 1.6);
      g.fillStyle = bg;
      g.fillRect(-w / 2, -size * 0.8, w, size * 1.6);
      g.strokeStyle = '#11100f';
      g.lineWidth = 4;
      g.strokeRect(-w / 2, -size * 0.8, w, size * 1.6);
      g.fillStyle = fg;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, 0, 2);
      g.restore();
    };

    const frame = () => {
      const t = performance.now() - start;
      const inSteps = Math.max(0, t - INTRO);
      const k = Math.min(steps.length, Math.floor(inSteps / stepMs));
      const f = k >= steps.length ? 0 : (inSteps % stepMs) / stepMs;
      const { det, x, trail, cur } = positionsAt(k, t < INTRO ? 0 : f);

      // camera: drifts after Mr. X, zoomed in; pulls back to the whole chase at the end
      const outro = Math.max(0, Math.min(1, (t - INTRO - steps.length * stepMs) / 1400));
      cam = { x: lerp(cam.x, x.x, 0.06), y: lerp(cam.y, x.y, 0.06) };
      const zoom = fit * lerp(2.1, 1.02, ease(outro));
      const viewW = CW / zoom;
      const viewH = CH / zoom;
      const cx = Math.max(viewW / 2, Math.min(W - viewW / 2, lerp(cam.x, W / 2, ease(outro))));
      const cy = Math.max(viewH / 2, Math.min(H - viewH / 2, lerp(cam.y, H / 2, ease(outro))));

      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#0b0f0d';
      g.fillRect(0, 0, CW, CH);
      g.setTransform(zoom, 0, 0, zoom, CW / 2 - cx * zoom, CH / 2 - cy * zoom);
      if (map.complete && map.naturalWidth) g.drawImage(map, 0, 0, W, H);
      g.fillStyle = 'rgba(8,10,9,0.35)';
      g.fillRect(0, 0, W, H);

      // Mr. X's secret route, revealed as it goes
      if (trail.length > 1) {
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.strokeStyle = 'rgba(255,40,127,0.35)';
        g.lineWidth = 34;
        g.beginPath();
        trail.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
        g.stroke();
        g.strokeStyle = '#ff287f';
        g.lineWidth = 12;
        g.setLineDash([28, 18]);
        g.lineDashOffset = -t / 20;
        g.stroke();
        g.setLineDash([]);
        trail.slice(0, -1).forEach((p) => {
          g.fillStyle = '#fff9ed';
          g.beginPath();
          g.arc(p.x, p.y, 13, 0, Math.PI * 2);
          g.fill();
        });
      }
      // detectives
      game.detectiveOrder.forEach((id, i) => {
        const p = det[id];
        const col = detectiveColor(game.detectiveOrder, id);
        g.fillStyle = 'rgba(0,0,0,0.45)';
        g.beginPath();
        g.ellipse(p.x, p.y + 30, 30, 10, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = col;
        g.strokeStyle = '#11100f';
        g.lineWidth = 6;
        g.beginPath();
        g.arc(p.x, p.y - 8, 34, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        const face = faces.get(id);
        if (face?.complete && face.naturalWidth) {
          g.save();
          g.beginPath();
          g.arc(p.x, p.y - 8, 28, 0, Math.PI * 2);
          g.clip();
          g.drawImage(face, p.x - 28, p.y - 36, 56, 56);
          g.restore();
        } else {
          g.fillStyle = '#fff';
          g.font = '900 34px "Archivo Black", sans-serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(String(i + 1), p.x, p.y - 6);
        }
      });
      // Mr. X
      const pulse = 1 + Math.sin(t / 160) * 0.08;
      g.fillStyle = '#11100f';
      g.strokeStyle = '#ffe500';
      g.lineWidth = 7;
      g.beginPath();
      g.arc(x.x, x.y - 8, 40 * pulse, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#ffe500';
      g.font = '900 42px "Archivo Black", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('X', x.x, x.y - 6);
      // reveal ring
      if (cur?.kind === 'mrx' && cur.revealed && f < 0.7) {
        g.strokeStyle = `rgba(255,229,0,${1 - f / 0.7})`;
        g.lineWidth = 10;
        g.beginPath();
        g.arc(at(cur.from).x, at(cur.from).y, 60 + f * 220, 0, Math.PI * 2);
        g.stroke();
      }

      // ---------- screen-space captions ----------
      g.setTransform(1, 0, 0, 1, 0, 0);
      const grad = g.createLinearGradient(0, CH - 160, 0, CH);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.75)');
      g.fillStyle = grad;
      g.fillRect(0, CH - 160, CW, 160);
      if (t >= INTRO && cur) {
        label(`ROUND ${cur.round}`, 140, 70, '#ffe500', '#11100f', 30);
        const who = playerName(players, cur.playerId);
        const text = cur.kind === 'mrx' ? `Mr. X ${cur.ticket === 'black' ? 'slips away on a secret ticket' : `rides the ${TICKET_LABEL[cur.ticket].toLowerCase()}`} to ${cur.to}` : `${who} takes the ${TICKET_LABEL[cur.ticket].toLowerCase()} to ${cur.to}`;
        g.font = '800 34px "Barlow Condensed", "Arial Narrow", sans-serif';
        g.fillStyle = cur.kind === 'mrx' ? '#ff6aa6' : '#fff9ed';
        g.textAlign = 'left';
        g.fillText(text, 48, CH - 48);
        g.fillStyle = cur.ticket in TRANSPORT_COLOR ? TRANSPORT_COLOR[cur.ticket as keyof typeof TRANSPORT_COLOR] : '#11100f';
        g.fillRect(48, CH - 32, 160, 8);
        if (cur.kind === 'mrx' && cur.revealed) label('SPOTTED!', CW - 200, 90, '#ff287f', '#fff', 34, 0.05);
        const endIdx = lastStepOfRound.get(cur.round);
        if (close.has(cur.round) && endIdx !== undefined && k === endIdx) label('SO CLOSE!', CW / 2, CH / 2 - 120, '#ffe500', '#11100f', 54 + Math.sin(t / 90) * 4, -0.06);
      }
      g.font = '700 18px "DM Mono", monospace';
      g.fillStyle = 'rgba(255,249,237,0.7)';
      g.textAlign = 'right';
      g.fillText('SCOTLAND YARD · HIGHLIGHT REEL', CW - 28, CH - 22);

      // intro card
      if (t < INTRO) {
        const a = Math.min(1, t / 400) * Math.min(1, (INTRO - t) / 400);
        g.fillStyle = `rgba(17,16,15,${0.75 * a})`;
        g.fillRect(0, 0, CW, CH);
        g.globalAlpha = a;
        label('THE CHASE', CW / 2, CH / 2 - 50, '#ffe500', '#11100f', 84, -0.05);
        label(`${squad} vs ${playerName(players, game.mrxPlayerId)}`, CW / 2, CH / 2 + 70, '#fff9ed', '#11100f', 34, 0.03);
        g.globalAlpha = 1;
      }
      // end card
      if (outro > 0.6) {
        const a = Math.min(1, (outro - 0.6) / 0.4);
        g.fillStyle = `rgba(17,16,15,${0.6 * a})`;
        g.fillRect(0, 0, CW, CH);
        g.globalAlpha = a;
        const caught = game.winner === 'detectives';
        const catcher = recap.catcherId ? playerName(players, recap.catcherId) : null;
        label(caught ? 'CAUGHT!' : 'MR. X ESCAPES', CW / 2, CH / 2 - 40, caught ? '#ffe500' : '#ff287f', caught ? '#11100f' : '#fff', 90, -0.05);
        label(caught ? (catcher ? `${catcher} made the arrest at ${game.mrx.finalStation}` : `${squad} win`) : `Hidden for ${game.rounds} rounds`, CW / 2, CH / 2 + 80, '#fff9ed', '#11100f', 32, 0.03);
        g.globalAlpha = 1;
      }

      if (t < total) raf = requestAnimationFrame(frame);
      else {
        setDone(true);
        if (rec && rec.state !== 'inactive') rec.stop();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      if (rec && rec.state !== 'inactive') {
        rec.onstop = null;
        rec.stop();
      }
      void ac.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  return (
    <motion.div className="reel" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="reel-frame" initial={{ scale: 0.9, y: 30 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 22 }}>
        <canvas ref={canvas} width={CW} height={CH} />
        {recording && !done && <div className="reel-rec"><span /> Recording</div>}
      </motion.div>
      <div className="reel-bar">
        <button className="btn btn-primary" onClick={() => { setRecording(false); setSaved(null); setRun((r) => r + 1); }}>
          <Icon name="restart" /> Play again
        </button>
        <button className="btn btn-outline" disabled={!canRecord || (recording && !done)} onClick={() => { setRecording(true); setSaved(null); setRun((r) => r + 1); }} title={canRecord ? 'Plays the reel again and saves it as a video file' : 'This browser cannot record video'}>
          <Icon name="camera" /> {recording && !done ? 'Recording…' : 'Save as video'}
        </button>
        <button className="btn btn-outline" onClick={onClose}>
          <Icon name="cancel" /> Close
        </button>
        {saved && <span className="reel-saved">Saved to Downloads: {saved}</span>}
      </div>
    </motion.div>
  );
}
