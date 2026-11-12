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
}

export interface BoardHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  fit: () => void;
  focus: (station: number, scale?: number) => void;
}

export interface DisplaySettings {
  illumination: boolean;
  hubs: boolean;
  names: boolean;
  moveHighlight: boolean;
  transports: Record<Transport, boolean>;
}

export const DEFAULT_DISPLAY: DisplaySettings = {
  illumination: true,
  hubs: true,
  names: false,
  moveHighlight: true,
  transports: { taxi: true, bus: true, underground: true, ferry: true },
};

export interface BoardProps {
  tokens: TokenSpec[];
  /** Reachable destinations for the active player (coloured outlines + illuminated routes). */
  options?: MoveOption[];
  /** Station the active player is moving from (route preview origin, must be set for option routes). */
  from?: number | null;
  selected?: number | null;
  onSelect?: (station: number) => void;
  /** Host explorer: any station can be selected to show all of its connections. */
  explore?: boolean;
  /** Station to emphasise with a static double ring (e.g. the latest reveal). */
  highlight?: number | null;
  /** Mr. X revealed trail, in order. */
  trail?: number[];
  /** Station the "locate" control centres on. */
  locateStation?: number | null;
  className?: string;
  extraControls?: React.ReactNode;
  touch?: boolean;
  display?: Partial<DisplaySettings>;
}

const W = board.data.width;
const H = board.data.height;
const IMG = board.data.image ?? '/board.webp';
const R = 30;
const MIN_SCALE_FACTOR = 0.9;
const MAX_SCALE = 3.2;

type Transform = { tx: number; ty: number; s: number };

// ------------------------------------------------------------------ routes
const ORDER: Transport[] = ['ferry', 'taxi', 'bus', 'underground'];
const WIDTH: Record<Transport, number> = { taxi: 8, bus: 9, underground: 11, ferry: 8 };
const OFFSET: Record<Transport, number> = { taxi: 0, bus: 9, underground: -10, ferry: 0 };
const DASH: Record<Transport, string | undefined> = { taxi: undefined, bus: '24 12', underground: undefined, ferry: '3 13' };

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

const RouteLayer = memo(function RouteLayer({ illumination, visible, subdued }: { illumination: boolean; visible: Record<Transport, boolean>; subdued: boolean }) {
  const paths = useMemo(() => {
    const by: Record<Transport, string> = { taxi: '', bus: '', underground: '', ferry: '' };
    for (const l of board.data.links) by[l.transport] += linkPath(l.a, l.b, l.transport) + ' ';
    return by;
  }, []);
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={subdued ? 0.5 : 1} style={{ transition: 'opacity 200ms' }}>
      {ORDER.filter((t) => visible[t]).map((t) => (
        <g key={t}>
          {illumination && <path d={paths[t]} stroke={TRANSPORT_COLOR[t]} strokeWidth={WIDTH[t] + 12} opacity={0.32} filter="url(#glow-soft)" />}
          <path d={paths[t]} stroke="#1f2a24" strokeWidth={WIDTH[t] + 3} opacity={0.5} />
          <path d={paths[t]} stroke={TRANSPORT_COLOR[t]} strokeWidth={WIDTH[t]} strokeDasharray={DASH[t]} />
          {t === 'underground' && <path d={paths[t]} stroke="#f3eedc" strokeWidth={2.5} strokeDasharray="16 16" opacity={0.8} />}
        </g>
      ))}
    </g>
  );
});

/** Illuminated routes for the active player's legal moves (or the host explorer). */
function ActiveRoutes({ from, options, selected }: { from: number; options: MoveOption[]; selected: number | null | undefined }) {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      {options.map((o) => {
        const d = linkPath(from, o.to, o.transport);
        const sel = selected === o.to;
        const dim = selected != null && !sel;
        return (
          <g key={`${o.to}-${o.transport}`} opacity={dim ? 0.45 : 1} style={{ transition: 'opacity 160ms' }}>
            <path d={d} stroke={TRANSPORT_COLOR[o.transport]} strokeWidth={WIDTH[o.transport] + (sel ? 26 : 18)} opacity={sel ? 0.8 : 0.6} filter="url(#glow-strong)" />
            <path d={d} stroke="#1f2a24" strokeWidth={WIDTH[o.transport] + (sel ? 9 : 6)} opacity={0.85} />
            <path d={d} stroke={TRANSPORT_COLOR[o.transport]} strokeWidth={WIDTH[o.transport] + (sel ? 4 : 2)} strokeDasharray={DASH[o.transport]} />
            {sel && <path d={d} stroke="#f3eedc" strokeWidth={2} strokeDasharray="10 14" />}
          </g>
        );
      })}
    </g>
  );
}

// ------------------------------------------------------------------ markers
const MarkerLayer = memo(function MarkerLayer({ reachable, selected, highlight, hubs, subdued, explore }: { reachable: Map<number, Transport[]>; selected: number | null | undefined; highlight: number | null | undefined; hubs: boolean; subdued: boolean; explore: boolean }) {
  return (
    <g fontFamily="Inter, system-ui, sans-serif" fontWeight={600}>
      {board.data.stations.map((s) => {
        const reach = reachable.get(s.id);
        const isReach = !!reach;
        const isSel = selected === s.id;
        const isHi = highlight === s.id;
        const hub = hubs ? hubType(s) : null;
        const big = hub === 'interchange';
        const r = big ? R + 5 : R;
        const ringColor = reach ? (reach.length > 1 ? '#b69a62' : TRANSPORT_COLOR[reach[0]]) : '#b69a62';
        return (
          <g key={s.id} transform={`translate(${s.x} ${s.y})`} data-station={s.id} style={{ cursor: isReach || explore ? 'pointer' : 'default' }} opacity={subdued && !isReach && !isSel ? 0.62 : 1}>
            {isHi && <circle r={r + 20} fill="none" stroke="#263c32" strokeWidth={6} />}
            {isHi && <circle r={r + 12} fill="none" stroke="#b69a62" strokeWidth={6} />}
            {isReach && !isSel && <circle r={r + 14} fill={ringColor} opacity={0.35} filter="url(#glow-soft)" />}
            {isReach && !isSel && <circle r={r + 9} fill="none" stroke={ringColor} strokeWidth={7} />}
            <circle r={r + 3} fill="#263c32" />
            <circle r={r} fill={isSel ? '#263c32' : '#f6f1e1'} />
            {hub === 'interchange' && (
              <>
                <circle r={r - 4} fill="none" stroke={isSel ? '#b69a62' : TRANSPORT_COLOR.underground} strokeWidth={3} />
                <circle r={r - 9} fill="none" stroke={isSel ? '#b69a62' : TRANSPORT_COLOR.bus} strokeWidth={2} strokeDasharray="5 4" />
              </>
            )}
            {hub === 'underground' && <circle r={r - 5} fill="none" stroke={isSel ? '#b69a62' : TRANSPORT_COLOR.underground} strokeWidth={3.5} />}
            {hub === 'bus' && <circle r={r - 5} fill="none" stroke={isSel ? '#b69a62' : TRANSPORT_COLOR.bus} strokeWidth={2.5} strokeDasharray="6 5" />}
            {isSel && <circle r={r + 9} fill="none" stroke="#b69a62" strokeWidth={6} />}
            <text y={big ? 10 : 9} textAnchor="middle" fontSize={big ? 27 : 25} fill={isSel ? '#f3eedc' : '#1f2a24'}>
              {s.id}
            </text>
            {isReach && (
              <g transform={`translate(0 ${r + 24})`}>
                {reach.map((t, i, arr) => (
                  <g key={t} transform={`translate(${(i - (arr.length - 1) / 2) * 30} 0)`}>
                    <circle r={13} fill={TRANSPORT_COLOR[t]} stroke="#1f2a24" strokeWidth={2} />
                    <Glyph name={t} x={0} y={0} size={16} color="#f6f1e1" strokeWidth={2.4} />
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
const PIN = 'M 0 0 L -24 -44 A 44 44 0 1 1 24 -44 Z'; // tip at the station, head centred at (0,-66)

function Pin({ t, index, count, showName, selected, onSelect }: { t: TokenSpec; index: number; count: number; showName: boolean; selected: boolean; onSelect?: (id: string) => void }) {
  const s = board.stations.get(t.station);
  if (!s) return null;
  const spread = count > 1 ? (index - (count - 1) / 2) * 70 : 0;
  const isX = t.kind !== 'detective';
  const head = -66;
  return (
    <motion.g initial={false} animate={{ x: s.x + spread, y: s.y }} transition={{ type: 'tween', ease: [0.3, 0.1, 0.2, 1], duration: 0.6 }} style={{ cursor: onSelect ? 'pointer' : 'default' }} data-token={t.id}>
      <ellipse cx={0} cy={6} rx={16} ry={6} fill="#000" opacity={0.25} />
      <path d={PIN} fill="#1f2a24" transform="scale(1.08)" />
      <path d={PIN} fill={t.kind === 'ghost' ? '#e8e0c8' : '#f6f1e1'} stroke={selected ? '#b69a62' : t.active ? '#b69a62' : '#292d29'} strokeWidth={selected || t.active ? 5 : 3} strokeDasharray={t.kind === 'ghost' ? '8 6' : undefined} />
      <circle cx={0} cy={head} r={30} fill={isX ? '#1b1b1b' : t.color} stroke="#292d29" strokeWidth={2} />
      {isX ? (
        <Glyph name="mrx" x={0} y={head} size={38} color="#b69a62" strokeWidth={2.2} />
      ) : (
        <text x={0} y={head + 11} textAnchor="middle" fontFamily="Inter, system-ui, sans-serif" fontSize={32} fontWeight={700} fill="#fbf7ea">
          {t.label}
        </text>
      )}
      {(showName || t.kind === 'ghost') && (
        <g transform={`translate(0 ${head - 52})`}>
          <rect x={-(Math.max(4, (t.kind === 'ghost' ? 9 : (t.name ?? '').length)) * 8 + 10)} y={-14} width={Math.max(4, (t.kind === 'ghost' ? 9 : (t.name ?? '').length)) * 16 + 20} height={28} rx={4} fill="#292d29" />
          <text y={6} textAnchor="middle" fontFamily="Inter, system-ui, sans-serif" fontSize={16} fontWeight={700} fill="#f3eedc">
            {t.kind === 'ghost' ? 'LAST SEEN' : t.name}
          </text>
        </g>
      )}
    </motion.g>
  );
}

// ------------------------------------------------------------------ board
export const Board = forwardRef<BoardHandle, BoardProps>(function Board(
  { tokens, options, from, selected, onSelect, explore = false, highlight, trail, locateStation, className = '', extraControls, touch = false, display },
  ref,
) {
  const disp: DisplaySettings = { ...DEFAULT_DISPLAY, ...display, transports: { ...DEFAULT_DISPLAY.transports, ...(display?.transports ?? {}) } };
  const stageRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const tf = useRef<Transform>({ tx: 0, ty: 0, s: 0.3 });
  const raf = useRef<number | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ start: Transform; dist: number; mid: { x: number; y: number }; moved: boolean } | null>(null);
  const lastTap = useRef(0);
  const interacted = useRef(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [zoomPct, setZoomPct] = useState(100);
  const [tokenSel, setTokenSel] = useState<string | null>(null);

  const minScale = useCallback(() => {
    const el = stageRef.current;
    if (!el) return 0.1;
    return Math.min(el.clientWidth / W, el.clientHeight / H) * MIN_SCALE_FACTOR;
  }, []);

  const apply = useCallback(() => {
    raf.current = null;
    const el = layerRef.current;
    if (!el) return;
    const { tx, ty, s } = tf.current;
    el.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${s})`;
  }, []);
  const schedule = useCallback(() => {
    if (raf.current === null) raf.current = requestAnimationFrame(apply);
  }, [apply]);

  const set = useCallback(
    (next: Transform) => {
      const el = stageRef.current;
      if (!el) return;
      const s = Math.min(MAX_SCALE, Math.max(minScale(), next.s));
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      const tx = Math.min(cw - W * s * 0.3, Math.max(-W * s * 0.7, next.tx));
      const ty = Math.min(ch - H * s * 0.3, Math.max(-H * s * 0.7, next.ty));
      tf.current = { tx, ty, s };
      schedule();
      setZoomPct(Math.round((s / (minScale() / MIN_SCALE_FACTOR)) * 100));
    },
    [minScale, schedule],
  );

  const fit = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    const s = Math.min(el.clientWidth / W, el.clientHeight / H);
    set({ s, tx: (el.clientWidth - W * s) / 2, ty: (el.clientHeight - H * s) / 2 });
  }, [set]);

  const zoomAt = useCallback(
    (cx: number, cy: number, factor: number) => {
      const { tx, ty, s } = tf.current;
      const ns = Math.min(MAX_SCALE, Math.max(minScale(), s * factor));
      const k = ns / s;
      set({ s: ns, tx: cx - (cx - tx) * k, ty: cy - (cy - ty) * k });
    },
    [minScale, set],
  );
  const zoomCenter = useCallback(
    (factor: number) => {
      const el = stageRef.current;
      if (!el) return;
      interacted.current = true;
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
      set({ s: scale, tx: el.clientWidth / 2 - st.x * scale, ty: el.clientHeight / 2 - st.y * scale });
    },
    [set],
  );

  useImperativeHandle(ref, () => ({ zoomIn: () => zoomCenter(1.35), zoomOut: () => zoomCenter(1 / 1.35), fit: () => { interacted.current = false; fit(); }, focus }), [zoomCenter, fit, focus]);

  useEffect(() => {
    fit();
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      if (!interacted.current) fit();
      else set(tf.current);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit, set]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      interacted.current = true;
      const r = el.getBoundingClientRect();
      const factor = e.ctrlKey ? Math.exp(-e.deltaY * 0.01) : e.deltaY > 0 ? 1 / 1.18 : 1.18;
      zoomAt(e.clientX - r.left, e.clientY - r.top, factor);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  // Explorer: selecting any station shows every connection from it.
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
      /* synthetic or already-released pointer */
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    const mid = pts.length > 1 ? { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 } : { ...pts[0] };
    const dist = pts.length > 1 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0;
    gesture.current = { start: { ...tf.current }, dist, mid, moved: false };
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
        set({ s: g.start.s, tx: g.start.tx + dx, ty: g.start.ty + dy });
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
      set({ s, tx: mid.x - r.left - (mx - g.start.tx) * k, ty: mid.y - r.top - (my - g.start.ty) * k });
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (pointers.current.size === 0) {
      if (g && !g.moved) {
        const now = Date.now();
        const el = e.target as Element;
        const tokenEl = el.closest?.('[data-token]');
        const stationEl = el.closest?.('[data-station]');
        const id = stationEl ? Number(stationEl.getAttribute('data-station')) : NaN;
        if (tokenEl) {
          const tid = tokenEl.getAttribute('data-token')!;
          setTokenSel((cur) => (cur === tid ? null : tid));
        } else if (onSelect && (reachable.has(id) || (explore && Number.isInteger(id)))) {
          setTokenSel(null);
          onSelect(id);
        } else if (now - lastTap.current < 320) {
          const r = stageRef.current!.getBoundingClientRect();
          interacted.current = true;
          zoomAt(e.clientX - r.left, e.clientY - r.top, 1.8);
        } else setTokenSel(null);
        lastTap.current = now;
      }
      gesture.current = null;
    } else {
      const pts = [...pointers.current.values()];
      gesture.current = { start: { ...tf.current }, dist: 0, mid: { ...pts[0] }, moved: true };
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
  const btn = `btn-icon ${touch ? '!h-12 !w-12' : ''}`;

  return (
    <div ref={stageRef} className={`map-stage relative overflow-hidden ${className}`} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} role="application" aria-label="Scotland Yard board">
      <div ref={layerRef} className="map-layer" style={{ width: W, height: H }}>
        <img src={IMG} width={W} height={H} alt="" draggable={false} />
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <defs>
            <filter id="glow-soft" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="6" />
            </filter>
            <filter id="glow-strong" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="11" />
            </filter>
          </defs>
          <RouteLayer illumination={disp.illumination} visible={disp.transports} subdued={subdued} />
          {trailPts.length > 1 && <path d={trailPts.map((p, i) => `${i ? 'L' : 'M'} ${p.x} ${p.y}`).join(' ')} fill="none" stroke="#1b1b1b" strokeWidth={8} strokeDasharray="14 14" opacity={0.85} />}
          {trailPts.map((p, i) => (
            <g key={i} transform={`translate(${p.x + R + 8} ${p.y - R - 4})`}>
              <rect x={-4} y={-14} width={48} height={28} rx={4} fill="#1b1b1b" stroke="#b69a62" strokeWidth={2} />
              <text x={20} y={6} textAnchor="middle" fontFamily="Inter, system-ui, sans-serif" fontSize={17} fontWeight={700} fill="#f3eedc">
                {trail![i]}
              </text>
            </g>
          ))}
          {routeFrom && effectiveOptions.length > 0 && <ActiveRoutes from={routeFrom} options={effectiveOptions} selected={explore ? null : selected} />}
          <MarkerLayer reachable={reachable} selected={selected} highlight={highlight} hubs={disp.hubs} subdued={subdued} explore={explore} />
          {grouped.map((list) => list.map((t, i) => <Pin key={t.id} t={t} index={i} count={list.length} showName={disp.names} selected={tokenSel === t.id} onSelect={setTokenSel} />))}
        </svg>
      </div>

      <div className="absolute right-2 top-2 flex flex-col gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
        <button className={btn} onClick={() => zoomCenter(1.35)} aria-label="Zoom in" title="Zoom in"><Icon name="zoomIn" /></button>
        <button className={btn} onClick={() => zoomCenter(1 / 1.35)} aria-label="Zoom out" title="Zoom out"><Icon name="zoomOut" /></button>
        <button className={btn} onClick={() => { interacted.current = false; fit(); }} aria-label="Fit map to screen" title="Fit to screen"><Icon name="fit" /></button>
        {locateStation && (
          <button className={btn} onClick={() => focus(locateStation, 1.0)} aria-label="Centre on my station" title="My station"><Icon name="locate" /></button>
        )}
        <button className={btn} onClick={() => setLegendOpen((v) => !v)} aria-pressed={legendOpen} aria-label="Legend" title="Legend"><Icon name="legend" /></button>
        {extraControls}
      </div>
      <div className="pointer-events-none absolute left-2 top-2 rounded bg-forest/85 px-2 py-1 text-[11px] font-semibold text-ivory">{zoomPct}%</div>

      {selToken && (
        <div className="panel absolute bottom-2 left-2 flex items-center gap-3 p-3 text-sm shadow-md" onPointerDown={(e) => e.stopPropagation()}>
          <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-charcoal text-ivory" style={{ background: selToken.kind === 'detective' ? selToken.color : '#1b1b1b' }}>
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
        <div className="panel absolute bottom-2 right-2 w-64 p-3 text-xs shadow-md" onPointerDown={(e) => e.stopPropagation()}>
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
          <svg width="34" height="10" aria-hidden>
            <line x1="1" y1="5" x2="33" y2="5" stroke={TRANSPORT_COLOR[t]} strokeWidth={t === 'underground' ? 6 : 5} strokeDasharray={t === 'bus' ? '8 4' : t === 'ferry' ? '2 5' : undefined} strokeLinecap="round" />
            {t === 'underground' && <line x1="1" y1="5" x2="33" y2="5" stroke="#f3eedc" strokeWidth={1.5} strokeDasharray="6 6" />}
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
      <circle r={11} fill="#f6f1e1" stroke="#263c32" strokeWidth={2} />
      {kind === 'underground' && <circle r={7.5} fill="none" stroke={TRANSPORT_COLOR.underground} strokeWidth={2} />}
      {kind === 'bus' && <circle r={7.5} fill="none" stroke={TRANSPORT_COLOR.bus} strokeWidth={1.5} strokeDasharray="3 2" />}
      {kind === 'interchange' && (
        <>
          <circle r={8} fill="none" stroke={TRANSPORT_COLOR.underground} strokeWidth={1.8} />
          <circle r={5} fill="none" stroke={TRANSPORT_COLOR.bus} strokeWidth={1.4} strokeDasharray="2.5 2" />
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
