import { fun } from '../lib/fun';
import { usePref } from '../lib/prefs';
import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { board, hubType, type MoveOption, type Transport } from '@sy/shared';
import { TRANSPORT_COLOR } from '../lib/format';
import { Glyph, Icon } from './icons';

export interface TokenSpec {
  id: string;
  station: number;
  color: string;
  label: string;
  kind: 'detective' | 'mrx' | 'ghost';
  active?: boolean;
  name?: string;
  role?: string;
  status?: string;
  /** Always-visible caption above the pin, e.g. YOU. */
  callout?: string;
}

/** A teammate's ping: a pulsing ring with a short label. */
export interface PingSpec {
  id: string;
  station: number;
  label: string;
  color: string;
}

export interface BoardHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  fit: () => void;
  focus: (station: number, scale?: number) => void;
  /** Frame several stations at once (e.g. origin and destination of a move). */
  fitStations: (ids: number[], padding?: number) => void;
}

export interface DisplaySettings {
  illumination: boolean;
  hubs: boolean;
  names: boolean;
  moveHighlight: boolean;
  nightMap: boolean;
  transports: Record<Transport, boolean>;
}

export const DEFAULT_DISPLAY: DisplaySettings = {
  illumination: true,
  hubs: true,
  names: false,
  moveHighlight: true,
  nightMap: true,
  transports: { taxi: true, bus: true, underground: true, ferry: true },
};

export interface BoardProps {
  tokens: TokenSpec[];
  /** Legal destinations for the active player. Only ever passed on that player's own phone. */
  options?: MoveOption[];
  from?: number | null;
  selected?: number | null;
  onSelect?: (station: number) => void;
  /** Host explorer: any station can be selected to show all of its connections. */
  explore?: boolean;
  highlight?: number | null;
  trail?: number[];
  locateStation?: number | null;
  className?: string;
  extraControls?: React.ReactNode;
  touch?: boolean;
  display?: Partial<DisplaySettings>;
  /** Fill the whole stage: the map can never be zoomed out or panned far enough to show empty space. */
  cover?: boolean;
  pings?: PingSpec[];
  /** Seconds a pin takes to slide to a new station (slower for cinematic replays). */
  moveDuration?: number;
}

const W = board.data.width;
const H = board.data.height;
const IMG_DAY = board.data.image ?? '/board.webp';
const IMG_NIGHT = '/board-night.webp';
const R = 30;
const MIN_SCALE_FACTOR = 0.9;
const MAX_SCALE = 3.2;
const ZOOM_TAU = 90; // ms: smaller is snappier

type Transform = { tx: number; ty: number; s: number };
type Goal = Transform & { anchor?: { ax: number; ay: number; wx: number; wy: number } };

// ------------------------------------------------------------------ routes
const ORDER: Transport[] = ['ferry', 'taxi', 'bus', 'underground'];
const WIDTH: Record<Transport, number> = { taxi: 7, bus: 8, underground: 10, ferry: 11 };
const OFFSET: Record<Transport, number> = { taxi: 0, bus: 9, underground: -10, ferry: 0 };
const DASH: Record<Transport, string | undefined> = { taxi: undefined, bus: '26 16', underground: undefined, ferry: '1 22' };
const CAP: Record<Transport, 'round' | 'butt'> = { taxi: 'round', bus: 'butt', underground: 'round', ferry: 'round' };
/** [extra width, opacity] layers that build the neon bloom without any blur filter (cheap at every zoom). */
const BLOOM: Record<Transport, Array<[number, number]>> = {
  taxi: [[26, 0.07], [17, 0.14], [10, 0.28]],
  bus: [[28, 0.08], [18, 0.16], [10, 0.3]],
  underground: [[32, 0.09], [21, 0.18], [12, 0.34]],
  ferry: [[40, 0.1], [27, 0.2], [16, 0.38]],
};

function linkPath(a: number, b: number, t: Transport): string {
  const p = board.stations.get(a)!;
  const q = board.stations.get(b)!;
  if (!OFFSET[t]) return `M ${p.x} ${p.y} L ${q.x} ${q.y}`;
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const len = Math.hypot(dx, dy) || 1;
  const mx = (p.x + q.x) / 2 + (-dy / len) * OFFSET[t] * 2;
  const my = (p.y + q.y) / 2 + (dx / len) * OFFSET[t] * 2;
  return `M ${p.x} ${p.y} Q ${mx} ${my} ${q.x} ${q.y}`;
}

const RouteLayer = memo(function RouteLayer({ illumination, visible, subdued, easy }: { illumination: boolean; visible: Record<Transport, boolean>; subdued: boolean; easy: boolean }) {
  const paths = useMemo(() => {
    const by: Record<Transport, string> = { taxi: '', bus: '', underground: '', ferry: '' };
    for (const l of board.data.links) by[l.transport] += linkPath(l.a, l.b, l.transport) + ' ';
    return by;
  }, []);
  return (
    <g fill="none" strokeLinejoin="round" opacity={subdued ? (easy ? 0.28 : 0.4) : easy ? 0.82 : 1} style={{ transition: 'opacity 200ms' }}>
      {ORDER.filter((t) => visible[t]).map((t) => (
        <g key={t} strokeLinecap={CAP[t]} strokeDasharray={DASH[t]}>
          {illumination && BLOOM[t].map(([w, o]) => <path key={w} d={paths[t]} stroke={TRANSPORT_COLOR[t]} strokeWidth={WIDTH[t] + w} opacity={o} />)}
          <path d={paths[t]} stroke="#03100b" strokeWidth={WIDTH[t] + 4} opacity={0.7} />
          <path d={paths[t]} stroke={TRANSPORT_COLOR[t]} strokeWidth={WIDTH[t]} />
          <path d={paths[t]} stroke="#ffffff" strokeWidth={Math.max(2, WIDTH[t] * 0.34)} opacity={0.9} />
        </g>
      ))}
    </g>
  );
});

/** Neon routes for the active player's legal moves (or the host explorer). */
function ActiveRoutes({ from, options, selected }: { from: number; options: MoveOption[]; selected: number | null | undefined }) {
  return (
    <g fill="none" strokeLinejoin="round">
      {options.map((o) => {
        const d = linkPath(from, o.to, o.transport);
        const sel = selected === o.to;
        const dim = selected != null && !sel;
        const c = TRANSPORT_COLOR[o.transport];
        const w = WIDTH[o.transport] + (sel ? 6 : 3);
        return (
          <g key={`${o.to}-${o.transport}`} opacity={dim ? 0.3 : 1} style={{ transition: 'opacity 160ms' }} strokeLinecap={CAP[o.transport]} strokeDasharray={DASH[o.transport]}>
            {[[46, 0.08], [32, 0.15], [20, 0.3], [11, 0.5]].map(([x, op]) => (
              <path key={x} d={d} stroke={c} strokeWidth={w + x * (sel ? 1.25 : 1)} opacity={op} />
            ))}
            <path d={d} stroke="#03100b" strokeWidth={w + 5} opacity={0.85} />
            <path d={d} stroke={c} strokeWidth={w} />
            <path d={d} stroke="#ffffff" strokeWidth={Math.max(3, w * 0.38)} opacity={0.95} />
          </g>
        );
      })}
    </g>
  );
}

// ------------------------------------------------------------------ markers
const MarkerLayer = memo(function MarkerLayer({ reachable, selected, highlight, hubs, subdued, explore, easy }: { reachable: Map<number, Transport[]>; selected: number | null | undefined; highlight: number | null | undefined; hubs: boolean; subdued: boolean; explore: boolean; easy: boolean }) {
  return (
    <g fontFamily="Inter, system-ui, sans-serif" fontWeight={600}>
      {board.data.stations.map((s) => {
        const reach = reachable.get(s.id);
        const isReach = !!reach;
        const isSel = selected === s.id;
        const isHi = highlight === s.id;
        const hub = hubs ? hubType(s) : null;
        const big = hub === 'interchange';
        const r = (big ? R + 5 : R) * (easy ? 1.22 : 1);
        const ringColor = reach ? (reach.length > 1 ? '#d4b36f' : TRANSPORT_COLOR[reach[0]]) : '#d4b36f';
        return (
          <g key={s.id} transform={`translate(${s.x} ${s.y}) scale(${isSel ? 1.16 : 1})`} data-station={s.id} style={{ cursor: isReach || explore ? 'pointer' : 'default' }} opacity={subdued && !isReach && !isSel ? 0.6 : 1}>
            {isHi && <circle r={r + 24} fill="none" stroke="#d4b36f" strokeWidth={5} opacity={0.4} />}
            {isHi && <circle r={r + 14} fill="none" stroke="#d4b36f" strokeWidth={7} />}
            {isReach && (
              <>
                <circle r={r + 30} fill={ringColor} className="halo-breathe" opacity={0.12} />
                <circle r={r + 20} fill={ringColor} opacity={0.2} />
                <circle r={r + 12} fill="none" stroke={ringColor} strokeWidth={9} opacity={0.35} />
                <circle r={r + 9} fill="none" stroke={ringColor} strokeWidth={6} />
              </>
            )}
            <circle r={r + 3} fill="#060d0a" />
            <circle r={r} fill={isSel ? '#d4b36f' : '#f3eedc'} />
            {hub === 'interchange' && (
              <>
                <circle r={r - 4} fill="none" stroke={TRANSPORT_COLOR.underground} strokeWidth={3.5} />
                <circle r={r - 9} fill="none" stroke={TRANSPORT_COLOR.bus} strokeWidth={2.5} strokeDasharray="5 4" />
              </>
            )}
            {hub === 'underground' && <circle r={r - 5} fill="none" stroke={TRANSPORT_COLOR.underground} strokeWidth={3.5} />}
            {hub === 'bus' && <circle r={r - 5} fill="none" stroke={TRANSPORT_COLOR.bus} strokeWidth={2.5} strokeDasharray="6 5" />}
            {isSel && <circle r={r + 8} fill="none" stroke="#ffffff" strokeWidth={5} />}
            <text y={easy ? 12 : big ? 10 : 9} textAnchor="middle" fontSize={(big ? 27 : 25) * (easy ? 1.25 : 1)} fill="#0a1410">
              {s.id}
            </text>
            {isReach && (
              <g transform={`translate(0 ${r + 26})`}>
                {reach.map((t, i, arr) => (
                  <g key={t} transform={`translate(${(i - (arr.length - 1) / 2) * 31} 0)`}>
                    <circle r={13.5} fill={TRANSPORT_COLOR[t]} stroke="#060d0a" strokeWidth={2.5} />
                    <Glyph name={t} x={0} y={0} size={16} color="#06100b" strokeWidth={2.4} />
                  </g>
                ))}
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
});

// ------------------------------------------------------------------ location pins
const PIN = 'M 0 0 L -24 -44 A 44 44 0 1 1 24 -44 Z';

function Pin({ t, index, count, showName, selected, duration }: { t: TokenSpec; index: number; count: number; showName: boolean; selected: boolean; duration: number }) {
  const s = board.stations.get(t.station);
  if (!s) return null;
  const spread = count > 1 ? (index - (count - 1) / 2) * 70 : 0;
  const isX = t.kind !== 'detective';
  const head = -66;
  const label = t.callout ?? (t.kind === 'ghost' ? 'LAST SEEN' : t.name ?? '');
  const lw = Math.max(5, label.length) * 9 + 18;
  return (
    <motion.g initial={false} animate={{ x: s.x + spread, y: s.y }} transition={{ type: 'tween', ease: [0.3, 0.1, 0.2, 1], duration }} style={{ cursor: 'pointer' }} data-token={t.id}>
      <ellipse cx={0} cy={6} rx={18} ry={6} fill="#000" opacity={0.45} />
      <path d={PIN} fill="#05100b" transform="scale(1.1)" />
      <path d={PIN} fill={t.kind === 'ghost' ? '#cfc8ad' : '#f4efdc'} stroke={selected || t.active ? '#d4b36f' : '#05100b'} strokeWidth={selected || t.active ? 5 : 3} strokeDasharray={t.kind === 'ghost' ? '8 6' : undefined} />
      <circle cx={0} cy={head} r={30} fill={isX ? '#0a0a0a' : t.color} stroke="#05100b" strokeWidth={2.5} />
      {isX ? (
        <Glyph name="mrx" x={0} y={head} size={38} color="#d4b36f" strokeWidth={2.2} />
      ) : (
        <text x={0} y={head + 11} textAnchor="middle" fontFamily="Inter, system-ui, sans-serif" fontSize={32} fontWeight={700} fill="#fbf7ea">
          {t.label}
        </text>
      )}
      {(showName || t.kind === 'ghost' || !!t.callout) && label && (
        <g transform={`translate(0 ${head - 52})`}>
          <rect x={-lw / 2} y={-14} width={lw} height={28} rx={5} fill="#0a110f" stroke="#d4b36f" strokeWidth={1.5} />
          <text y={6} textAnchor="middle" fontFamily="Inter, system-ui, sans-serif" fontSize={16} fontWeight={700} fill="#eee9d7" style={{ fill: '#eee9d7' }}>
            {label}
          </text>
        </g>
      )}
    </motion.g>
  );
}

// ------------------------------------------------------------------ board
export const Board = forwardRef<BoardHandle, BoardProps>(function Board(
  { tokens, options, from, selected, onSelect, explore = false, highlight, trail, locateStation, className = '', extraControls, touch = false, display, cover = false, pings, moveDuration = 0.6 },
  ref,
) {
  const disp: DisplaySettings = { ...DEFAULT_DISPLAY, ...display, transports: { ...DEFAULT_DISPLAY.transports, ...(display?.transports ?? {}) } };
  const [theme] = usePref('sy.theme');
  const [easyPref] = usePref('sy.easy');
  const easy = easyPref === 'on';
  const night = disp.nightMap && theme !== 'brutal';
  const stageRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const zoomLabel = useRef<HTMLDivElement>(null);
  const cur = useRef<Transform>({ tx: 0, ty: 0, s: 0.3 });
  const goal = useRef<Goal | null>(null);
  const raf = useRef<number | null>(null);
  const lastT = useRef(0);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ start: Transform; dist: number; mid: { x: number; y: number }; moved: boolean } | null>(null);
  const lastTap = useRef(0);
  const lastZoomSfx = useRef(0);
  const interacted = useRef(false);
  /** Last programmatic framing request; re-applied when the stage resizes so a sheet opening never cancels it. */
  const intent = useRef<null | { kind: 'focus'; station: number; scale: number } | { kind: 'stations'; ids: number[]; padding: number }>(null);
  const [legendOpen, setLegendOpen] = useState(false);
  const [tokenSel, setTokenSel] = useState<string | null>(null);

  const coverRef = useRef(cover);
  coverRef.current = cover;
  const baseScale = useCallback(() => {
    const el = stageRef.current;
    if (!el) return 0.1;
    return coverRef.current ? Math.max(el.clientWidth / W, el.clientHeight / H) : Math.min(el.clientWidth / W, el.clientHeight / H);
  }, []);
  const minScale = useCallback(() => baseScale() * (coverRef.current ? 1 : MIN_SCALE_FACTOR), [baseScale]);

  const clampT = useCallback(
    (t: Transform): Transform => {
      const el = stageRef.current;
      if (!el) return t;
      const s = Math.min(MAX_SCALE, Math.max(minScale(), t.s));
      if (coverRef.current) {
        const lim = (view: number, size: number, v: number) => (size <= view ? (view - size) / 2 : Math.min(0, Math.max(view - size, v)));
        return { tx: lim(el.clientWidth, W * s, t.tx), ty: lim(el.clientHeight, H * s, t.ty), s };
      }
      const tx = Math.min(el.clientWidth - W * s * 0.3, Math.max(-W * s * 0.7, t.tx));
      const ty = Math.min(el.clientHeight - H * s * 0.3, Math.max(-H * s * 0.7, t.ty));
      return { tx, ty, s };
    },
    [minScale],
  );

  const paint = useCallback(() => {
    const el = layerRef.current;
    if (!el) return;
    const { tx, ty, s } = cur.current;
    el.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${s})`;
    if (zoomLabel.current) zoomLabel.current.textContent = `${Math.round((s / baseScale()) * 100)}%`;
  }, [minScale]);

  const tick = useCallback(
    (t: number) => {
      raf.current = null;
      const g = goal.current;
      if (!g) return;
      const dt = Math.min(48, t - lastT.current || 16);
      lastT.current = t;
      const k = 1 - Math.exp(-dt / ZOOM_TAU);
      const c = cur.current;
      const s = c.s * Math.pow(g.s / c.s, k);
      const next = g.anchor ? { s, tx: g.anchor.ax - g.anchor.wx * s, ty: g.anchor.ay - g.anchor.wy * s } : { s, tx: c.tx + (g.tx - c.tx) * k, ty: c.ty + (g.ty - c.ty) * k };
      cur.current = clampT(next);
      paint();
      const doneS = Math.abs(Math.log(g.s / s)) < 0.002;
      const doneT = g.anchor ? true : Math.abs(g.tx - cur.current.tx) < 0.5 && Math.abs(g.ty - cur.current.ty) < 0.5;
      if (doneS && doneT) {
        const fin = g.anchor ? { s: g.s, tx: g.anchor.ax - g.anchor.wx * g.s, ty: g.anchor.ay - g.anchor.wy * g.s } : { s: g.s, tx: g.tx, ty: g.ty };
        cur.current = clampT(fin);
        goal.current = null;
        paint();
      } else raf.current = requestAnimationFrame(tick);
    },
    [clampT, paint],
  );
  const kick = useCallback(() => {
    if (raf.current === null) {
      lastT.current = performance.now();
      raf.current = requestAnimationFrame(tick);
    }
  }, [tick]);

  /** Immediate update (dragging, pinching, resizing): no easing. */
  const setNow = useCallback(
    (t: Transform) => {
      goal.current = null;
      cur.current = clampT(t);
      if (raf.current === null) raf.current = requestAnimationFrame(() => { raf.current = null; paint(); });
    },
    [clampT, paint],
  );
  const animateTo = useCallback(
    (g: Goal) => {
      goal.current = { ...g, s: Math.min(MAX_SCALE, Math.max(minScale(), g.s)) };
      kick();
    },
    [kick, minScale],
  );

  const fitGoal = useCallback((): Transform | null => {
    const el = stageRef.current;
    if (!el) return null;
    const s = baseScale();
    return { s, tx: (el.clientWidth - W * s) / 2, ty: (el.clientHeight - H * s) / 2 };
  }, [baseScale]);
  const fit = useCallback(
    (animated = true) => {
      const g = fitGoal();
      if (!g) return;
      if (animated) animateTo(g);
      else setNow(g);
    },
    [animateTo, fitGoal, setNow],
  );

  useEffect(() => {
    intent.current = null;
    fit(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cover]);

  const zoomAt = useCallback(
    (cx: number, cy: number, factor: number) => {
      const c = cur.current;
      const base = goal.current?.s ?? c.s;
      const ns = Math.min(MAX_SCALE, Math.max(minScale(), base * factor));
      animateTo({ s: ns, tx: 0, ty: 0, anchor: { ax: cx, ay: cy, wx: (cx - c.tx) / c.s, wy: (cy - c.ty) / c.s } });
    },
    [animateTo, minScale],
  );
  const zoomCenter = useCallback(
    (factor: number) => {
      const el = stageRef.current;
      if (!el) return;
      interacted.current = true;
      intent.current = null;
      zoomAt(el.clientWidth / 2, el.clientHeight / 2, factor);
    },
    [zoomAt],
  );
  const focus = useCallback(
    (station: number, scale = 1.0) => {
      const el = stageRef.current;
      const st = board.stations.get(station);
      if (!el || !st) return;
      interacted.current = true;
      intent.current = { kind: 'focus', station, scale };
      animateTo({ s: scale, tx: el.clientWidth / 2 - st.x * scale, ty: el.clientHeight / 2 - st.y * scale });
    },
    [animateTo],
  );
  const fitStations = useCallback(
    (ids: number[], padding = 150) => {
      const el = stageRef.current;
      const pts = ids.map((i) => board.stations.get(i)).filter(Boolean) as Array<{ x: number; y: number }>;
      if (!el || pts.length === 0) return;
      const minX = Math.min(...pts.map((p) => p.x));
      const maxX = Math.max(...pts.map((p) => p.x));
      const minY = Math.min(...pts.map((p) => p.y)) - 90; // room for the pin above the station
      const maxY = Math.max(...pts.map((p) => p.y)) + 60;
      const s = Math.min(1.5, (el.clientWidth - padding) / Math.max(1, maxX - minX), (el.clientHeight - padding) / Math.max(1, maxY - minY));
      interacted.current = true;
      intent.current = { kind: 'stations', ids, padding };
      animateTo({ s, tx: el.clientWidth / 2 - ((minX + maxX) / 2) * s, ty: el.clientHeight / 2 - ((minY + maxY) / 2) * s });
    },
    [animateTo],
  );

  useImperativeHandle(ref, () => ({ zoomIn: () => zoomCenter(1.45), zoomOut: () => zoomCenter(1 / 1.45), fit: () => { interacted.current = false; intent.current = null; fit(true); }, focus, fitStations }), [zoomCenter, fit, focus, fitStations]);

  useEffect(() => {
    fit(false);
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const it = intent.current;
      if (it?.kind === 'focus') focus(it.station, it.scale);
      else if (it?.kind === 'stations') fitStations(it.ids, it.padding);
      else if (!interacted.current) fit(false);
      else setNow(cur.current);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (raf.current !== null) cancelAnimationFrame(raf.current);
      raf.current = null;
      goal.current = null;
    };
  }, [fit, setNow, focus, fitStations]);

  // Wheel and trackpad: continuous exponential zoom toward the cursor, eased by the animation loop.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      interacted.current = true;
      intent.current = null;
      const r = el.getBoundingClientRect();
      const unit = e.deltaMode === 1 ? 0.05 : e.deltaMode === 2 ? 0.5 : e.ctrlKey ? 0.012 : 0.0018;
      const factor = Math.min(2, Math.max(0.5, Math.exp(-e.deltaY * unit)));
      zoomAt(e.clientX - r.left, e.clientY - r.top, factor);
      const nw = performance.now();
      if (nw - lastZoomSfx.current > 140) {
        lastZoomSfx.current = nw;
        fun.zoom();
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const effectiveOptions = useMemo<MoveOption[]>(() => {
    if (explore && selected) return board.neighbours(selected).map((n) => ({ to: n.to, transport: n.transport, tickets: [] }));
    return disp.moveHighlight ? options ?? [] : [];
  }, [explore, selected, options, disp.moveHighlight]);
  const routeFrom = explore && selected ? selected : from ?? null;

  const reachable = useMemo(() => {
    const m = new Map<number, Transport[]>();
    for (const o of effectiveOptions) {
      const list = m.get(o.to) ?? [];
      if (!list.includes(o.transport)) list.push(o.transport);
      m.set(o.to, list);
    }
    return m;
  }, [effectiveOptions]);

  const onPointerDown = (e: React.PointerEvent) => {
    try {
      stageRef.current!.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic or already released pointer */
    }
    goal.current = null; // a touch interrupts any glide
    intent.current = null;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    const mid = pts.length > 1 ? { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 } : { ...pts[0] };
    const dist = pts.length > 1 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0;
    gesture.current = { start: { ...cur.current }, dist, mid, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (!g || !pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    const r = stageRef.current!.getBoundingClientRect();
    if (pts.length === 1) {
      const dx = pts[0].x - g.mid.x;
      const dy = pts[0].y - g.mid.y;
      if (Math.abs(dx) + Math.abs(dy) > 5) g.moved = true;
      if (g.moved) {
        interacted.current = true;
        setNow({ s: g.start.s, tx: g.start.tx + dx, ty: g.start.ty + dy });
      }
    } else {
      g.moved = true;
      interacted.current = true;
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      const s = Math.min(MAX_SCALE, Math.max(minScale(), g.start.s * (g.dist ? dist / g.dist : 1)));
      const k = s / g.start.s;
      const mx = g.mid.x - r.left;
      const my = g.mid.y - r.top;
      setNow({ s, tx: mid.x - r.left - (mx - g.start.tx) * k, ty: mid.y - r.top - (my - g.start.ty) * k });
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (pointers.current.size === 0) {
      if (g && !g.moved) {
        const now = Date.now();
        const el = (document.elementFromPoint(e.clientX, e.clientY) ?? (e.target as Element)) as Element;
        const tokenEl = el.closest?.('[data-token]');
        const stationEl = el.closest?.('[data-station]');
        const id = stationEl ? Number(stationEl.getAttribute('data-station')) : NaN;
        if (tokenEl) {
          const tid = tokenEl.getAttribute('data-token')!;
          setTokenSel((c) => (c === tid ? null : tid));
        } else if (onSelect && (reachable.has(id) || (explore && Number.isInteger(id)))) {
          setTokenSel(null);
          fun.pluck();
          onSelect(id);
        } else if (now - lastTap.current < 320) {
          const r = stageRef.current!.getBoundingClientRect();
          interacted.current = true;
          zoomAt(e.clientX - r.left, e.clientY - r.top, 1.9);
        } else setTokenSel(null);
        lastTap.current = now;
      }
      gesture.current = null;
    } else {
      const pts = [...pointers.current.values()];
      gesture.current = { start: { ...cur.current }, dist: 0, mid: { ...pts[0] }, moved: true };
    }
  };

  const grouped = useMemo(() => {
    const m = new Map<number, TokenSpec[]>();
    for (const t of tokens) m.set(t.station, [...(m.get(t.station) ?? []), t]);
    return [...m.values()];
  }, [tokens]);
  const selToken = tokens.find((t) => t.id === tokenSel) ?? null;
  const trailPts = (trail ?? []).map((id) => board.stations.get(id)!).filter(Boolean);
  const subdued = effectiveOptions.length > 0;
  const btn = `btn-icon ${easy ? '!h-auto !w-[3.1rem] flex-col gap-0 !px-0 !py-1' : touch ? '!h-12 !w-12' : ''}`;
  const cap = (t: string) => (easy ? <span className="text-[9px] font-extrabold uppercase leading-none tracking-wide">{t}</span> : null);

  return (
    <div ref={stageRef} className={`map-stage relative overflow-hidden ${className}`} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} role="application" aria-label="Scotland Yard board">
      <div ref={layerRef} className="map-layer" style={{ width: W, height: H }}>
        <img src={night ? IMG_NIGHT : IMG_DAY} width={W} height={H} alt="" draggable={false} />
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <RouteLayer illumination={disp.illumination} visible={disp.transports} subdued={subdued} easy={easy} />
          {trailPts.length > 1 && <path d={trailPts.map((p, i) => `${i ? 'L' : 'M'} ${p.x} ${p.y}`).join(' ')} fill="none" stroke="#eee9d7" strokeWidth={6} strokeDasharray="14 14" opacity={0.8} />}
          {trailPts.map((p, i) => (
            <g key={i} transform={`translate(${p.x + R + 8} ${p.y - R - 4})`}>
              <rect x={-4} y={-14} width={48} height={28} rx={5} fill="#0a110f" stroke="#d4b36f" strokeWidth={2} />
              <text x={20} y={6} textAnchor="middle" fontFamily="Inter, system-ui, sans-serif" fontSize={17} fontWeight={700} fill="#eee9d7">
                {trail![i]}
              </text>
            </g>
          ))}
          {routeFrom && effectiveOptions.length > 0 && <ActiveRoutes from={routeFrom} options={effectiveOptions} selected={explore ? null : selected} />}
          <MarkerLayer reachable={reachable} selected={selected} highlight={highlight} hubs={disp.hubs} subdued={subdued} explore={explore} easy={easy} />
          {grouped.map((list) => list.map((t, i) => <Pin key={t.id} t={t} index={i} count={list.length} showName={disp.names || easy} selected={tokenSel === t.id} duration={moveDuration} />))}
          {(pings ?? []).map((p) => {
            const s = board.stations.get(p.station);
            if (!s) return null;
            const lw = Math.max(5, p.label.length) * 10 + 20;
            return (
              <g key={p.id} transform={`translate(${s.x} ${s.y})`} pointerEvents="none">
                <circle r={46} fill="none" stroke={p.color} strokeWidth={8} className="ping-ring" />
                <circle r={46} fill="none" stroke={p.color} strokeWidth={8} className="ping-ring" style={{ animationDelay: '0.8s' }} />
                <circle r={40} fill="none" stroke="#fff" strokeWidth={4} />
                <g transform="translate(0 -62)">
                  <rect x={-lw / 2} y={-16} width={lw} height={32} rx={6} fill={p.color} stroke="#06100b" strokeWidth={2.5} />
                  <text y={7} textAnchor="middle" fontFamily="Inter, system-ui, sans-serif" fontSize={19} fontWeight={800} fill="#06100b">{p.label}</text>
                </g>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="absolute right-2 top-2 flex flex-col gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
        <button className={btn} onClick={() => zoomCenter(1.45)} aria-label="Zoom in" title="Zoom in"><Icon name="zoomIn" />{cap('Zoom in')}</button>
        <button className={btn} onClick={() => zoomCenter(1 / 1.45)} aria-label="Zoom out" title="Zoom out"><Icon name="zoomOut" />{cap('Zoom out')}</button>
        <button className={btn} onClick={() => { interacted.current = false; intent.current = null; fit(true); }} aria-label="Fit map to screen" title="Fit to screen"><Icon name="fit" />{cap('Whole map')}</button>
        {locateStation && <button className={btn} onClick={() => focus(locateStation, 1.0)} aria-label="Centre on my station" title="My station"><Icon name="locate" />{cap('Find me')}</button>}
        <button className={btn} onClick={() => setLegendOpen((v) => !v)} aria-pressed={legendOpen} aria-label="Legend" title="Legend"><Icon name="legend" />{cap('Key')}</button>
        {extraControls}
      </div>
      <div ref={zoomLabel} className="pointer-events-none absolute left-2 top-2 rounded-md border border-line-dark bg-night/80 px-2 py-1 text-[11px] font-semibold text-brass-2">100%</div>

      {selToken && (
        <div className="panel-dark absolute bottom-2 left-2 flex items-center gap-3 p-3 text-sm" onPointerDown={(e) => e.stopPropagation()}>
          <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-ivory/80 text-ivory" style={{ background: selToken.kind === 'detective' ? selToken.color : '#0a0a0a' }}>
            {selToken.kind === 'detective' ? <b>{selToken.label}</b> : <Icon name="mrx" size={18} className="text-brass" />}
          </span>
          <div>
            <div className="font-semibold">{selToken.name ?? (selToken.kind === 'detective' ? `Detective ${selToken.label}` : 'Mr. X')}</div>
            <div className="text-xs text-slate">
              {selToken.role ?? (selToken.kind === 'detective' ? 'Detective' : selToken.kind === 'ghost' ? 'Last revealed position' : 'Mr. X')} · station {selToken.station}
              {selToken.status ? ` · ${selToken.status}` : ''}
            </div>
          </div>
          <button className="btn-icon !h-8 !w-8" onClick={() => setTokenSel(null)} aria-label="Close"><Icon name="cancel" size={14} /></button>
        </div>
      )}

      {legendOpen && (
        <div className="panel-dark absolute bottom-2 right-2 w-64 p-3 text-xs" onPointerDown={(e) => e.stopPropagation()}>
          <div className="eyebrow mb-2">Transport</div>
          <Legend />
          <div className="eyebrow mb-2 mt-3">Stations</div>
          <StationLegend />
        </div>
      )}
    </div>
  );
});

export function Legend({ dark }: { dark?: boolean }) {
  const items: Array<[Transport, string]> = [
    ['taxi', 'Taxi'],
    ['bus', 'Bus'],
    ['underground', 'Underground'],
    ['ferry', 'Ferry: black ticket only'],
  ];
  return (
    <ul className={`grid gap-1.5 ${dark ? 'text-ivory' : 'text-charcoal'}`}>
      {items.map(([t, l]) => (
        <li key={t} className="flex items-center gap-2">
          <svg width="36" height="12" aria-hidden>
            <line x1="2" y1="6" x2="34" y2="6" stroke={TRANSPORT_COLOR[t]} strokeWidth={t === 'underground' ? 7 : 6} opacity={0.3} strokeDasharray={t === 'bus' ? '9 4' : t === 'ferry' ? '1 7' : undefined} strokeLinecap={t === 'bus' ? 'butt' : 'round'} />
            <line x1="2" y1="6" x2="34" y2="6" stroke={TRANSPORT_COLOR[t]} strokeWidth={4} strokeDasharray={t === 'bus' ? '9 4' : t === 'ferry' ? '1 7' : undefined} strokeLinecap={t === 'bus' ? 'butt' : 'round'} />
            <line x1="2" y1="6" x2="34" y2="6" stroke="#fff" strokeWidth={1.5} strokeDasharray={t === 'bus' ? '9 4' : t === 'ferry' ? '1 7' : undefined} strokeLinecap={t === 'bus' ? 'butt' : 'round'} />
          </svg>
          <Icon name={t} size={14} />
          <span>{l}</span>
        </li>
      ))}
    </ul>
  );
}

export function StationLegend({ dark }: { dark?: boolean }) {
  const Ring = ({ kind }: { kind: 'plain' | 'bus' | 'underground' | 'interchange' }) => (
    <svg width="26" height="26" viewBox="-13 -13 26 26" aria-hidden>
      <circle r={11} fill="#f3eedc" stroke="#060d0a" strokeWidth={2} />
      {kind === 'underground' && <circle r={7.5} fill="none" stroke={TRANSPORT_COLOR.underground} strokeWidth={2.2} />}
      {kind === 'bus' && <circle r={7.5} fill="none" stroke={TRANSPORT_COLOR.bus} strokeWidth={1.6} strokeDasharray="3 2" />}
      {kind === 'interchange' && (
        <>
          <circle r={8} fill="none" stroke={TRANSPORT_COLOR.underground} strokeWidth={2} />
          <circle r={5} fill="none" stroke={TRANSPORT_COLOR.bus} strokeWidth={1.5} strokeDasharray="2.5 2" />
        </>
      )}
    </svg>
  );
  const items: Array<['plain' | 'bus' | 'underground' | 'interchange', string]> = [
    ['plain', 'Taxi stop'],
    ['bus', 'Bus stop'],
    ['underground', 'Underground station'],
    ['interchange', 'Major interchange (bus + underground), larger marker'],
  ];
  return (
    <ul className={`grid gap-1 ${dark ? 'text-ivory' : 'text-charcoal'}`}>
      {items.map(([k, l]) => (
        <li key={k} className="flex items-center gap-2">
          <Ring kind={k} />
          <span>{l}</span>
        </li>
      ))}
    </ul>
  );
}
