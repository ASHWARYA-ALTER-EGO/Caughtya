import { fun } from '../lib/fun';
import { haptic } from '../lib/haptics';
import { usePref } from '../lib/prefs';
import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { board, hubType, type MoveOption, type Transport } from '@sy/shared';
import { TRANSPORT_COLOR } from '../lib/format';
import { Glyph, Icon } from './icons';
import { Stamp } from './Stamp';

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
  /** Selfie badge shown in the pin head. */
  photo?: string;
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
  /** Glide to a station keeping the current zoom level. */
  centerOn: (station: number) => void;
  /** Re-frame only if one of these stations is off screen; otherwise leave the view exactly as it is. */
  ensureVisible: (ids: number[], padding?: number) => void;
  /** Frame several stations at once (e.g. origin and destination of a move). */
  fitStations: (ids: number[], padding?: number) => void;
  /**
   * Cinematic camera: glide to a station (or the map centre, or the whole map when target is null) over `ms`.
   * `mult` is the zoom relative to the whole-map view. Resolves when the move ends or is cancelled.
   */
  cameraTo: (target: number | 'center' | null, mult: number, ms: number, overshoot?: boolean) => Promise<void>;
  cancelCamera: () => void;
  /** The station under a screen point (within a finger-sized radius), or null. With `onlyReachable`, only glowing ones count. */
  stationAt: (clientX: number, clientY: number, onlyReachable?: boolean) => number | null;
}

export interface DisplaySettings {
  illumination: boolean;
  hubs: boolean;
  names: boolean;
  moveHighlight: boolean;
  nightMap: boolean;
  /** Draw clear coloured route lines over the picture map too (its own painted routes are hard to tell apart). */
  routeColors: boolean;
  transports: Record<Transport, boolean>;
}

export const DEFAULT_DISPLAY: DisplaySettings = {
  illumination: true,
  hubs: true,
  names: false,
  moveHighlight: true,
  nightMap: true,
  routeColors: true,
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
  /** The detectives' notepad: 'maybe' (Mr. X could be here) or 'out' (ruled out), by station number. */
  marks?: Record<string, 'maybe' | 'out'>;
  /** Stations Mr. X could be on, worked out from what everyone has seen. */
  possible?: Set<number>;
  /** Controls drawn as bare floating icons with no box (phones). */
  bare?: boolean;
  /** Screen space covered by floating panels (pixels). The whole map is fitted into what is left. */
  insets?: { top: number; bottom: number };
  /** Seconds a pin takes to slide to a new station (slower for cinematic replays). */
  moveDuration?: number;
  /** Junior mode: only these stations are in play; the rest of the map is shaded. */
  zone?: number[] | null;
}

/** Shades every station outside the junior play area, so the smaller board is obvious. */
const ZoneLayer = memo(function ZoneLayer({ zone }: { zone: number[] }) {
  const inside = new Set(zone);
  return (
    <g pointerEvents="none">
      {board.data.stations.filter((s) => !inside.has(s.id)).map((s) => (
        <circle key={s.id} cx={s.x} cy={s.y} r={R + 16} fill="#11100f" opacity={0.62} />
      ))}
      {board.data.stations.filter((s) => inside.has(s.id)).map((s) => (
        <circle key={s.id} cx={s.x} cy={s.y} r={R + 6} fill="none" stroke="#ffe500" strokeWidth={4} opacity={0.55} />
      ))}
    </g>
  );
});

const W = board.data.width;
const H = board.data.height;
const IMG_DAY = board.data.image ?? '/board.webp';
const PRINTED = !!board.data.printed;
const IMG_NIGHT = board.data.nightImage ?? (PRINTED ? board.data.image ?? '/board.webp' : '/board-night.webp');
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

const RouteLayer = memo(function RouteLayer({ illumination, visible, subdued, easy, lite, printed = false }: { illumination: boolean; visible: Record<Transport, boolean>; subdued: boolean; easy: boolean; lite: boolean; printed?: boolean }) {
  const paths = useMemo(() => {
    const by: Record<Transport, string> = { taxi: '', bus: '', underground: '', ferry: '' };
    for (const l of board.data.links) by[l.transport] += linkPath(l.a, l.b, l.transport) + ' ';
    return by;
  }, []);
  return (
    <g fill="none" strokeLinejoin="round" opacity={subdued ? (easy ? 0.28 : 0.4) : printed ? 0.92 : easy ? 0.82 : 1} style={{ transition: 'opacity 200ms' }}>
      {ORDER.filter((t) => visible[t]).map((t) => (
        <g key={t} strokeLinecap={CAP[t]} strokeDasharray={DASH[t]}>
          {printed && <path d={paths[t]} stroke="#11100f" strokeWidth={WIDTH[t] + 7} opacity={0.55} />}
          {illumination && (lite ? BLOOM[t].slice(1) : BLOOM[t]).map(([w, o]) => <path key={w} d={paths[t]} stroke={TRANSPORT_COLOR[t]} strokeWidth={WIDTH[t] + w} opacity={o} />)}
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
  if (PRINTED) {
    // The artwork already prints every station and number. Draw only what changes: reachable halos, the selection,
    // a transparent tap target per station, and nothing else (far fewer shapes, so it stays smooth).
    return (
      <g fontFamily="Inter, system-ui, sans-serif" fontWeight={600}>
        {board.data.stations.map((s) => {
          const reach = reachable.get(s.id);
          const isSel = selected === s.id;
          const isHi = highlight === s.id;
          const active = !!reach || isSel || isHi;
          const ringColor = reach ? (reach.length > 1 ? '#d4b36f' : TRANSPORT_COLOR[reach[0]]) : '#d4b36f';
          return (
            <g key={s.id} transform={`translate(${s.x} ${s.y})`} data-station={s.id} style={{ cursor: reach || explore ? 'pointer' : 'default' }}>
              <circle r={R + 4} fill="transparent" />
              {active && (
                <>
                  {reach && <circle r={R + 18} fill={ringColor} opacity={0.22} />}
                  {reach && <circle r={R + 7} fill="none" stroke={ringColor} strokeWidth={8} />}
                  {isSel && <circle r={R + 4} fill="#d4b36f" opacity={0.45} />}
                  {isSel && <circle r={R + 8} fill="none" stroke="#ffffff" strokeWidth={5} />}
                  {isHi && <circle r={R + 20} fill="none" stroke="#d4b36f" strokeWidth={7} />}
                </>
              )}
              {(reach || isSel) && (
                <>
                  <circle r={R - 1} fill={isSel ? '#d4b36f' : '#f3eedc'} stroke="#060d0a" strokeWidth={3} />
                  <text y={10} textAnchor="middle" fontSize={s.id > 99 ? 24 : 27} fill="#0a1410">
                    {s.id}
                  </text>
                </>
              )}
              {reach && (
                <g transform={`translate(0 ${R + 24})`}>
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
  }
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
                <circle r={r + 30} fill={ringColor} opacity={0.14} />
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

// ------------------------------------------------------------------ detective notepad
const ClueLayer = memo(function ClueLayer({ marks, possible }: { marks?: Record<string, 'maybe' | 'out'>; possible?: Set<number> }) {
  const list = Object.entries(marks ?? {});
  if (!list.length && !possible?.size) return null;
  return (
    <g pointerEvents="none">
      {possible && [...possible].map((id) => {
        const s = board.stations.get(id);
        return s ? <circle key={`p${id}`} cx={s.x} cy={s.y} r={R + 12} fill="#ffb81c" fillOpacity={0.2} stroke="#ffb81c" strokeWidth={5} strokeOpacity={0.85} /> : null;
      })}
      {list.map(([id, mark]) => {
        const s = board.stations.get(Number(id));
        if (!s) return null;
        return mark === 'out' ? (
          <g key={`m${id}`} transform={`translate(${s.x} ${s.y})`}>
            <path d={`M ${-R * 0.8} ${-R * 0.8} L ${R * 0.8} ${R * 0.8} M ${R * 0.8} ${-R * 0.8} L ${-R * 0.8} ${R * 0.8}`} stroke="#0a0a0a" strokeWidth={13} strokeLinecap="round" opacity={0.85} />
            <path d={`M ${-R * 0.8} ${-R * 0.8} L ${R * 0.8} ${R * 0.8} M ${R * 0.8} ${-R * 0.8} L ${-R * 0.8} ${R * 0.8}`} stroke="#c7ccc9" strokeWidth={7} strokeLinecap="round" />
          </g>
        ) : (
          <g key={`m${id}`} transform={`translate(${s.x} ${s.y})`}>
            <circle r={R + 8} fill="none" stroke="#ff5547" strokeWidth={8} strokeDasharray="12 8" />
            <g transform={`translate(${R * 0.9} ${-R * 0.9})`}>
              <circle r={15} fill="#ff5547" stroke="#0a0a0a" strokeWidth={3} />
              <text y={8} textAnchor="middle" fontSize={22} fontWeight={800} fill="#fff" fontFamily="Inter, system-ui, sans-serif">?</text>
            </g>
          </g>
        );
      })}
    </g>
  );
});

// ------------------------------------------------------------------ overview labels
/**
 * On a phone zoomed far out, the printed numbers are unreadable. Redraw only the ones that matter (your station, your
 * move options, Mr. X's last sighting) and let them grow as the map shrinks, so they stay finger and eye sized.
 */
const OverviewLabels = memo(function OverviewLabels({ items }: { items: Array<{ id: number; ring: string; fill: string; ink: string }> }) {
  return (
    <g pointerEvents="none" fontFamily="Inter, system-ui, sans-serif" fontWeight={800}>
      {items.map((it) => {
        const st = board.stations.get(it.id);
        if (!st) return null;
        return (
          <g key={it.id} className="overview-label" style={{ transform: `translate(${st.x}px, ${st.y}px) scale(max(1, calc(var(--zs, 1) * 0.42)))` }}>
            <circle r={R + 10} fill={it.fill} stroke={it.ring} strokeWidth={7} />
            <text y={11} textAnchor="middle" fontSize={it.id > 99 ? 28 : 32} fill={it.ink}>
              {it.id}
            </text>
          </g>
        );
      })}
    </g>
  );
});

// ------------------------------------------------------------------ location pins
/** Dark or light text, whichever reads better on this colour. */
function inkOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#fbf7ea';
  const n = parseInt(m[1], 16);
  const l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return l > 0.6 ? '#06100b' : '#ffffff';
}

/** True when a pin standing at (x, y) would cover another station's number. */
function pinCoversNumber(x: number, y: number, own: number): boolean {
  for (const o of board.data.stations) {
    if (o.id === own) continue;
    const dx = o.x - x;
    const dy = o.y - y;
    if (Math.abs(dx) < 52 && dy < -4 && dy > -118) return true;
  }
  return false;
}

/** The station number of every occupied station, redrawn in the colour of the player standing there. */
function OccupiedNumbers({ groups }: { groups: TokenSpec[][] }) {
  return (
    <g pointerEvents="none" fontFamily="Inter, system-ui, sans-serif" fontWeight={800}>
      {groups.map((list) => {
        const t = list.find((x) => x.kind === 'detective') ?? list.find((x) => x.kind === 'mrx');
        const s = t && board.stations.get(t.station);
        if (!t || !s) return null;
        const fill = t.kind === 'mrx' ? '#0a0a0a' : t.color;
        // Someone else on the same station (Mr X caught): their colour as an outer ring.
        const other = list.find((x) => x !== t && x.kind !== 'ghost');
        const ink = t.kind === 'mrx' ? '#d4b36f' : inkOn(t.color);
        return (
          <g key={t.station} transform={`translate(${s.x} ${s.y})`}>
            <circle r={R + 6} fill={fill} stroke="#ffffff" strokeWidth={4} />
            <circle r={R + 9} fill="none" stroke="#05100b" strokeWidth={3} />
            {other && <circle r={R + 15} fill="none" stroke={other.kind === 'mrx' ? '#d4b36f' : other.color} strokeWidth={9} />}
            {/* Colour is never the only cue: the detective's number (or X) sits on the badge too. */}
            <g transform={`translate(${R + 4} ${-R - 4})`}>
              <circle r={14} fill="#ffffff" stroke="#05100b" strokeWidth={3} />
              <text y={6} textAnchor="middle" fontSize={17} fill="#05100b">{t.kind === 'mrx' ? 'X' : t.label}</text>
            </g>
            <text y={10} textAnchor="middle" fontSize={t.station > 99 ? 26 : 30} fill={ink}>
              {t.station}
            </text>
          </g>
        );
      })}
    </g>
  );
}
const PIN = 'M 0 0 L -24 -44 A 44 44 0 1 1 24 -44 Z';

function Pin({ t, index, count, showName, selected, duration }: { t: TokenSpec; index: number; count: number; showName: boolean; selected: boolean; duration: number }) {
  const s = board.stations.get(t.station);
  if (!s) return null;
  const spread = count > 1 ? (index - (count - 1) / 2) * 70 : 0;
  const isX = t.kind !== 'detective';
  const head = -66;
  const label = t.callout ?? (t.kind === 'ghost' ? 'LAST SEEN' : t.name ?? '');
  const lw = Math.max(5, label.length) * 9 + 18;
  // Fade the pin when it stands over a neighbouring station's number, so the number can still be read.
  const covers = pinCoversNumber(s.x + spread, s.y, t.station);
  return (
    <motion.g initial={false} animate={{ x: s.x + spread, y: s.y, opacity: covers && !selected && !t.active ? 0.5 : 1 }} transition={{ type: 'tween', ease: [0.22, 1, 0.36, 1], duration }} style={{ cursor: 'pointer' }} data-token={t.id}>
      {!isX && (
        <>
          <circle r={R + 14} fill={t.color} opacity={0.28} />
          <circle r={R + 10} fill="none" stroke={t.color} strokeWidth={8} />
          <circle r={R + 10} fill="none" stroke="#11100f" strokeWidth={2} opacity={0.8} />
        </>
      )}
      <ellipse cx={0} cy={6} rx={18} ry={6} fill="#000" opacity={0.45} />
      <path d={PIN} fill="#05100b" transform="scale(1.1)" />
      <path d={PIN} fill={t.kind === 'ghost' ? '#cfc8ad' : '#f4efdc'} stroke={selected || t.active ? '#d4b36f' : '#05100b'} strokeWidth={selected || t.active ? 5 : 3} strokeDasharray={t.kind === 'ghost' ? '8 6' : undefined} />
      <circle cx={0} cy={head} r={30} fill={isX ? '#0a0a0a' : t.color} stroke="#05100b" strokeWidth={2.5} />
      {t.photo && !isX ? (
        <>
          <clipPath id={`pin-clip-${t.id}`}>
            <circle cx={0} cy={head} r={27} />
          </clipPath>
          <image href={t.photo} x={-27} y={head - 27} width={54} height={54} clipPath={`url(#pin-clip-${t.id})`} preserveAspectRatio="xMidYMid slice" />
          <circle cx={0} cy={head} r={27} fill="none" stroke={t.color} strokeWidth={5} />
          <g transform={`translate(22 ${head + 20})`}>
            <circle r={14} fill={t.color} stroke="#05100b" strokeWidth={2.5} />
            <text y={6} textAnchor="middle" fontFamily="Inter, system-ui, sans-serif" fontSize={17} fontWeight={800} fill="#fbf7ea">{t.label}</text>
          </g>
        </>
      ) : isX ? (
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
  { tokens, options, from, selected, onSelect, explore = false, highlight, trail, locateStation, className = '', extraControls, touch = false, display, cover = false, pings, marks, possible, moveDuration = 0.6, bare = false, insets, zone },
  ref,
) {
  const glow = usePref('sy.routes')[0] === 'on';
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
  const stationAtRef = useRef<(x: number, y: number, only: boolean) => number | null>(() => null);
  const pressTimer = useRef<number | null>(null);
  const peeked = useRef(false);
  const [peek, setPeek] = useState<number | null>(null);
  const raf = useRef<number | null>(null);
  const lastT = useRef(0);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ start: Transform; dist: number; mid: { x: number; y: number }; moved: boolean } | null>(null);
  const lastTap = useRef(0);
  const lastZoomSfx = useRef(0);
  const settle = useRef(0);
  const intentAt = useRef(0);
  const reapplying = useRef(false);
  const interacted = useRef(false);
  /** Last programmatic framing request; re-applied when the stage resizes so a sheet opening never cancels it. */
  const intent = useRef<null | { kind: 'focus'; station: number; scale: number } | { kind: 'stations'; ids: number[]; padding: number }>(null);
  const [legendOpen, setLegendOpen] = useState(false);
  const [tokenSel, setTokenSel] = useState<string | null>(null);

  const coverRef = useRef(cover);
  coverRef.current = cover;
  const insetRef = useRef({ top: 0, bottom: 0 });
  insetRef.current = { top: insets?.top ?? 0, bottom: insets?.bottom ?? 0 };
  /** The visible part of the stage: its top edge and height once floating panels are taken off. */
  const viewY = () => {
    const el = stageRef.current;
    const h = el?.clientHeight ?? 0;
    const top = Math.min(insetRef.current.top, h * 0.4);
    const avail = Math.max(h * 0.3, h - top - Math.min(insetRef.current.bottom, h * 0.5));
    return { top, avail, mid: top + avail / 2 };
  };
  const baseScale = useCallback(() => {
    const el = stageRef.current;
    if (!el) return 0.1;
    return coverRef.current ? Math.max(el.clientWidth / W, el.clientHeight / H) : Math.min(el.clientWidth / W, viewY().avail / H);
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
      // When the whole map fits on an axis, keep it centred so it never drifts into a corner.
      const tx = W * s <= el.clientWidth ? (el.clientWidth - W * s) / 2 : Math.min(el.clientWidth - W * s * 0.3, Math.max(-W * s * 0.7, t.tx));
      const vy = viewY();
      const ty = H * s <= vy.avail ? vy.top + (vy.avail - H * s) / 2 : Math.min(el.clientHeight - H * s * 0.3, Math.max(-H * s * 0.7, t.ty));
      return { tx, ty, s };
    },
    [minScale],
  );

  const paint = useCallback(() => {
    const el = layerRef.current;
    if (!el) return;
    const { tx, ty, s } = cur.current;
    el.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${s})`;
    // Overview labels read this to stay a readable size however far the map is zoomed out.
    el.style.setProperty('--zs', String(1 / s));
    el.dataset.zoom = s > 0.85 ? 'in' : 'out';
    // Promote the layer only while it moves (cheap compositing), then drop it so the map re-renders crisp.
    if (!settle.current) el.style.willChange = 'transform';
    if (settle.current) window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      el.style.willChange = '';
      settle.current = 0;
    }, 180);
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
    return { s, tx: (el.clientWidth - W * s) / 2, ty: coverRef.current ? (el.clientHeight - H * s) / 2 : viewY().top + (viewY().avail - H * s) / 2 };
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
  const camRaf = useRef<number | null>(null);
  const camDone = useRef<(() => void) | null>(null);
  const cancelCamera = useCallback(() => {
    if (camRaf.current !== null) {
      cancelAnimationFrame(camRaf.current);
      camRaf.current = null;
    }
    camDone.current?.();
    camDone.current = null;
  }, []);
  const cameraTo = useCallback(
    (target: number | 'center' | null, mult: number, ms: number, overshoot = true) =>
      new Promise<void>((resolve) => {
        cancelCamera();
        const el = stageRef.current;
        if (!el) return resolve();
        goal.current = null;
        interacted.current = true;
        intent.current = null;
        const from = { ...cur.current };
        const w = el.clientWidth;
        const h = el.clientHeight;
        const fitT = target === null ? fitGoal() : null;
        if (target === null && !fitT) return resolve();
        const st = typeof target === 'number' ? board.stations.get(target) : null;
        if (typeof target === 'number' && !st) return resolve();
        const wx1 = st ? st.x : W / 2;
        const wy1 = st ? st.y : H / 2;
        const s1 = target === null ? fitT!.s : Math.min(MAX_SCALE, Math.max(minScale(), baseScale() * mult));
        // The point of the map in the middle of the screen moves from where it is now to the target, so the target stays centred even while the zoom overshoots.
        const wx0 = (w / 2 - from.tx) / from.s;
        const wy0 = (h / 2 - from.ty) / from.s;
        const easeCubic = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
        const c1 = 0.7;
        const c2 = c1 * 1.525;
        const easeBack = (p: number) => (p < 0.5 ? (Math.pow(2 * p, 2) * ((c2 + 1) * 2 * p - c2)) / 2 : (Math.pow(2 * p - 2, 2) * ((c2 + 1) * (p * 2 - 2) + c2) + 2) / 2);
        const finish = () => {
          const end = target === null ? fitT! : { s: s1, tx: w / 2 - wx1 * s1, ty: h / 2 - wy1 * s1 };
          cur.current = clampT(end);
          paint();
        };
        if (ms <= 0) {
          finish();
          return resolve();
        }
        camDone.current = resolve;
        const t0 = performance.now();
        const step = (now: number) => {
          const p = Math.min(1, (now - t0) / ms);
          const pe = easeCubic(p);
          const ze = overshoot ? easeBack(p) : pe;
          const s = from.s * Math.pow(s1 / from.s, ze);
          if (target === null) {
            cur.current = clampT({ s, tx: from.tx + (fitT!.tx - from.tx) * pe, ty: from.ty + (fitT!.ty - from.ty) * pe });
          } else {
            const wx = wx0 + (wx1 - wx0) * pe;
            const wy = wy0 + (wy1 - wy0) * pe;
            cur.current = clampT({ s, tx: w / 2 - wx * s, ty: h / 2 - wy * s });
          }
          paint();
          if (p < 1) camRaf.current = requestAnimationFrame(step);
          else {
            camRaf.current = null;
            camDone.current = null;
            finish();
            resolve();
          }
        };
        camRaf.current = requestAnimationFrame(step);
      }),
    [baseScale, cancelCamera, clampT, fitGoal, minScale, paint],
  );
  const focus = useCallback(
    (station: number, scale = 1.0) => {
      const el = stageRef.current;
      const st = board.stations.get(station);
      if (!el || !st) return;
      interacted.current = true;
      if (!reapplying.current) intentAt.current = performance.now();
      intent.current = { kind: 'focus', station, scale };
      animateTo({ s: scale, tx: el.clientWidth / 2 - st.x * scale, ty: viewY().mid - st.y * scale });
    },
    [animateTo],
  );
  const centerOn = useCallback(
    (station: number) => {
      const el = stageRef.current;
      const st = board.stations.get(station);
      if (!el || !st) return;
      interacted.current = true;
      intent.current = null;
      const s = cur.current.s;
      animateTo({ s, tx: el.clientWidth / 2 - st.x * s, ty: viewY().mid - st.y * s });
    },
    [animateTo],
  );
  const ensureVisible = useCallback(
    (ids: number[], padding = 150) => {
      const el = stageRef.current;
      if (!el) return;
      const { tx, ty, s } = cur.current;
      const m = 56;
      const inside = ids.every((i) => {
        const st = board.stations.get(i);
        if (!st) return true;
        const x = tx + st.x * s;
        const y = ty + st.y * s;
        const vy = viewY();
        return x > m && x < el.clientWidth - m && y > vy.top + m && y < vy.top + vy.avail - m;
      });
      if (!inside) fitStations(ids, padding);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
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
      const vy = viewY();
      const s = Math.min(1.5, (el.clientWidth - padding) / Math.max(1, maxX - minX), (vy.avail - padding) / Math.max(1, maxY - minY));
      interacted.current = true;
      if (!reapplying.current) intentAt.current = performance.now();
      intent.current = { kind: 'stations', ids, padding };
      animateTo({ s, tx: el.clientWidth / 2 - ((minX + maxX) / 2) * s, ty: vy.mid - ((minY + maxY) / 2) * s });
    },
    [animateTo],
  );

  useImperativeHandle(ref, () => ({ zoomIn: () => zoomCenter(1.45), zoomOut: () => zoomCenter(1 / 1.45), fit: () => { interacted.current = false; intent.current = null; fit(true); }, focus, centerOn, ensureVisible, fitStations, cameraTo, cancelCamera, stationAt: (x: number, y: number, only = true) => stationAtRef.current(x, y, only) }), [zoomCenter, fit, focus, centerOn, ensureVisible, fitStations, cameraTo, cancelCamera]);

  useEffect(() => {
    fit(false);
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      // Re-apply a framing request only while the layout around the map is still settling (a sheet sliding in).
      // Later resizes, such as a sheet closing after a move, must never re-zoom the map by themselves.
      const it = performance.now() - intentAt.current < 900 ? intent.current : null;
      reapplying.current = true;
      if (it?.kind === 'focus') focus(it.station, it.scale);
      else if (it?.kind === 'stations') fitStations(it.ids, it.padding);
      else if (!interacted.current) fit(false);
      else setNow(cur.current);
      reapplying.current = false;
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (raf.current !== null) cancelAnimationFrame(raf.current);
      raf.current = null;
      goal.current = null;
    };
  }, [fit, setNow, focus, fitStations]);

  // Floating panels grew or shrank: refit the whole map unless the player has moved it themselves.
  useEffect(() => {
    if (!interacted.current) fit(true);
    else setNow(cur.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [insets?.top, insets?.bottom]);

  // Wheel and trackpad: continuous exponential zoom toward the cursor, eased by the animation loop.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      cancelCamera();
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

  // Finger-sized hit test in map coordinates: a tap near a glowing station counts even if it misses the small circle.
  stationAtRef.current = (cx, cy, only) => {
    const r = stageRef.current?.getBoundingClientRect();
    if (!r) return null;
    const c = cur.current;
    const wx = (cx - r.left - c.tx) / c.s;
    const wy = (cy - r.top - c.ty) / c.s;
    let best: number | null = null;
    // 44 px on phones (the recommended minimum finger target), so a shaky tap still lands.
    let bd = (touch ? 44 : 20) / c.s;
    for (const st of board.data.stations) {
      if (only && !reachable.has(st.id)) continue;
      const d = Math.hypot(st.x - wx, st.y - wy);
      if (d < bd) {
        bd = d;
        best = st.id;
      }
    }
    return best;
  };
  const clearPress = () => {
    if (pressTimer.current !== null) window.clearTimeout(pressTimer.current);
    pressTimer.current = null;
  };
  useEffect(() => clearPress, []);

  // Momentum: a quick flick keeps gliding and slows down smoothly, like a native map.
  const vel = useRef({ vx: 0, vy: 0, t: 0, x: 0, y: 0 });
  const glide = useRef<number | null>(null);
  const stopGlide = () => {
    if (glide.current !== null) cancelAnimationFrame(glide.current);
    glide.current = null;
  };
  useEffect(() => stopGlide, []);
  const startGlide = (vx: number, vy: number) => {
    stopGlide();
    let last = performance.now();
    const step = (t: number) => {
      const dt = Math.min(40, t - last);
      last = t;
      const decay = Math.exp(-dt / 325);
      vx *= decay;
      vy *= decay;
      const c = cur.current;
      const next = clampT({ s: c.s, tx: c.tx + vx * dt, ty: c.ty + vy * dt });
      cur.current = next;
      paint();
      if (Math.hypot(vx, vy) > 0.02 && (next.tx !== c.tx || next.ty !== c.ty)) glide.current = requestAnimationFrame(step);
      else glide.current = null;
    };
    glide.current = requestAnimationFrame(step);
  };
  const onPointerDown = (e: React.PointerEvent) => {
    stopGlide();
    vel.current = { vx: 0, vy: 0, t: performance.now(), x: e.clientX, y: e.clientY };
    cancelCamera();
    setLegendOpen(false);
    try {
      stageRef.current!.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic or already released pointer */
    }
    goal.current = null; // a touch interrupts any glide
    intent.current = null;
    setPeek(null);
    peeked.current = false;
    clearPress();
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    const mid = pts.length > 1 ? { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 } : { ...pts[0] };
    const dist = pts.length > 1 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0;
    gesture.current = { start: { ...cur.current }, dist, mid, moved: false };
    if (pts.length === 1) {
      const px = e.clientX;
      const py = e.clientY;
      // Press and hold on a station to see everywhere it connects to.
      pressTimer.current = window.setTimeout(() => {
        pressTimer.current = null;
        const g = gesture.current;
        if (!g || g.moved || pointers.current.size !== 1) return;
        const id = stationAtRef.current(px, py, false);
        if (id === null) return;
        peeked.current = true;
        g.moved = true; // the release must not count as a tap
        haptic('select');
        setPeek(id);
      }, 450);
    }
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
      if (Math.abs(dx) + Math.abs(dy) > 8) {
        g.moved = true;
        clearPress();
      }
      if (g.moved) {
        interacted.current = true;
        const now = performance.now();
        const v = vel.current;
        const dt = Math.max(1, now - v.t);
        v.vx = v.vx * 0.6 + ((pts[0].x - v.x) / dt) * 0.4;
        v.vy = v.vy * 0.6 + ((pts[0].y - v.y) / dt) * 0.4;
        v.t = now;
        v.x = pts[0].x;
        v.y = pts[0].y;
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
    clearPress();
    const g = gesture.current;
    if (pointers.current.size === 0) {
      if (g && !g.moved) {
        const now = Date.now();
        const el = (document.elementFromPoint(e.clientX, e.clientY) ?? (e.target as Element)) as Element;
        // A move option wins over a pin on top of it: when it is your turn, tapping where you want to go must work.
        const nearOption = onSelect ? stationAtRef.current(e.clientX, e.clientY, true) : null;
        const tokenEl = nearOption !== null ? null : el.closest?.('[data-token]');
        const stationEl = el.closest?.('[data-station]');
        let id = stationEl ? Number(stationEl.getAttribute('data-station')) : NaN;
        if (!tokenEl && !reachable.has(id)) {
          const near = stationAtRef.current(e.clientX, e.clientY, true);
          if (near !== null) id = near;
        }
        if (tokenEl) {
          const tid = tokenEl.getAttribute('data-token')!;
          setTokenSel((c) => (c === tid ? null : tid));
        } else if (onSelect && (reachable.has(id) || (explore && Number.isInteger(id)))) {
          setTokenSel(null);
          fun.select();
          haptic('select');
          onSelect(id);
        } else if (now - lastTap.current < 320) {
          const r = stageRef.current!.getBoundingClientRect();
          interacted.current = true;
          zoomAt(e.clientX - r.left, e.clientY - r.top, 1.9);
        } else setTokenSel(null);
        lastTap.current = now;
      } else if (g && !peeked.current && e.pointerType !== 'mouse' && performance.now() - vel.current.t < 90 && Math.hypot(vel.current.vx, vel.current.vy) > 0.15) {
        startGlide(vel.current.vx, vel.current.vy);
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
  const overview = useMemo(() => {
    const items: Array<{ id: number; ring: string; fill: string; ink: string }> = [];
    for (const [id, ts] of reachable) items.push({ id, ring: ts.length > 1 ? '#d4b36f' : TRANSPORT_COLOR[ts[0]], fill: '#fffaf0', ink: '#06100b' });
    if (typeof highlight === 'number' && !reachable.has(highlight)) items.push({ id: highlight, ring: '#0a0a0a', fill: '#d4b36f', ink: '#0a0a0a' });
    if (typeof locateStation === 'number') {
      const me = tokens.find((t) => t.station === locateStation && t.kind !== 'ghost');
      const fill = me ? (me.kind === 'mrx' ? '#0a0a0a' : me.color) : '#d4b36f';
      items.push({ id: locateStation, ring: '#ffffff', fill, ink: me?.kind === 'mrx' ? '#d4b36f' : inkOn(fill) });
    }
    return items;
  }, [reachable, highlight, locateStation, tokens]);
  const trailPts = (trail ?? []).map((id) => board.stations.get(id)!).filter(Boolean);
  const subdued = effectiveOptions.length > 0;
  const btn = bare ? 'btn-bare' : `btn-icon ${easy ? '!h-auto !w-auto min-w-[3.6rem] flex-col gap-0.5 !px-1.5 !py-1.5' : touch ? '!h-12 !w-12' : ''}`;
  const cap = (t: string) => (easy || bare ? <span className="whitespace-nowrap text-[11px] font-extrabold uppercase leading-none tracking-wide">{t}</span> : null);

  return (
    <div ref={stageRef} className={`map-stage relative overflow-hidden ${className}`} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} role="application" aria-label="Scotland Yard board">
      <div ref={layerRef} className="map-layer" style={{ width: W, height: H }}>
        <img src={night ? IMG_NIGHT : IMG_DAY} width={W} height={H} alt="" draggable={false} decoding="async" />
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          {(!PRINTED || (glow && disp.routeColors)) && <RouteLayer illumination={glow && disp.illumination && !PRINTED} visible={disp.transports} subdued={subdued} easy={easy} lite printed={PRINTED} />}
          {peek !== null && board.stations.get(peek) && (
            <g pointerEvents="none">
              <circle cx={board.stations.get(peek)!.x} cy={board.stations.get(peek)!.y} r={R + 14} fill="none" stroke="#ffffff" strokeWidth={7} />
              {board.neighbours(peek).map((n, i) => {
                const to = board.stations.get(n.to);
                const from = board.stations.get(peek);
                return to && from ? (
                  <g key={`${n.to}-${n.transport}-${i}`}>
                    <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={TRANSPORT_COLOR[n.transport]} strokeWidth={8} strokeLinecap="round" opacity={0.85} />
                    <circle cx={to.x} cy={to.y} r={R + 8} fill="none" stroke={TRANSPORT_COLOR[n.transport]} strokeWidth={8} />
                  </g>
                ) : null;
              })}
            </g>
          )}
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
          {zone && zone.length > 0 && <ZoneLayer zone={zone} />}
          <ClueLayer marks={marks} possible={possible} />
          {grouped.map((list) => list.map((t, i) => <Pin key={t.id} t={t} index={i} count={list.length} showName={disp.names || easy} selected={tokenSel === t.id} duration={moveDuration} />))}
          <OccupiedNumbers groups={grouped} />
          {touch && <OverviewLabels items={overview} />}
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

      <div className={insets ? "map-controls-row absolute inset-x-0 flex justify-center gap-1.5 px-2" : "map-ctrls absolute right-2 top-2 flex flex-col gap-1.5"} style={insets ? { bottom: insets.bottom + 2 } : undefined} onPointerDown={(e) => e.stopPropagation()}>
        {!bare && <button className={btn} onClick={() => { haptic('zoom'); zoomCenter(1.45); }} aria-label="Zoom in" title="Zoom in"><Icon name="zoomIn" />{cap('Zoom in')}</button>}
        {!bare && <button className={btn} onClick={() => { haptic('zoom'); zoomCenter(1 / 1.45); }} aria-label="Zoom out" title="Zoom out"><Icon name="zoomOut" />{cap('Zoom out')}</button>}
        {!bare && <button className={btn} onClick={() => { interacted.current = false; intent.current = null; fit(true); }} aria-label="Fit map to screen" title="Fit to screen"><Icon name="fit" />{cap('Whole map')}</button>}
        {locateStation && <button className={btn} onClick={() => focus(locateStation, 1.0)} aria-label="Centre on my station" title="My station"><Icon name="locate" />{cap('Find me')}</button>}
        <button className={btn} onClick={() => setLegendOpen((v) => !v)} aria-pressed={legendOpen} aria-label="Legend" title="Legend"><Icon name="legend" />{cap('Key')}</button>
        {extraControls}
      </div>

      {peek !== null && (
        <div className="panel-dark absolute left-1/2 top-2 z-20 w-[min(92%,22rem)] -translate-x-1/2 p-3 text-sm" onPointerDown={(e) => e.stopPropagation()} role="status">
          <div className="flex items-center justify-between gap-2">
            <b className="display text-xl">Station {peek} connects to</b>
            <button className="btn-bare !min-h-[40px] !min-w-[40px]" aria-label="Close" onClick={() => setPeek(null)}>
              <Icon name="cancel" size={18} />
            </button>
          </div>
          <ul className="mt-1 space-y-1">
            {(['taxi', 'bus', 'underground', 'ferry'] as Transport[]).map((t) => {
              const list = [...new Set(board.neighbours(peek).filter((n) => n.transport === t).map((n) => n.to))].sort((a, b) => a - b);
              return list.length ? (
                <li key={t} className="flex items-center gap-2">
                  <span className="inline-block h-3 w-3 rounded-full" style={{ background: TRANSPORT_COLOR[t] }} />
                  <span className="w-24 font-bold capitalize">{t}</span>
                  <span>{list.join(', ')}</span>
                </li>
              ) : null;
            })}
          </ul>
        </div>
      )}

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
        <div className="panel-dark absolute bottom-2 right-2 z-20 w-64 p-3 text-xs" onPointerDown={(e) => e.stopPropagation()}>
          <div className="mb-2 flex items-center justify-between">
            <div className="eyebrow">Transport</div>
            <button className="btn-icon !h-8 !w-8" onClick={() => setLegendOpen(false)} aria-label="Close key"><Icon name="cancel" size={14} /></button>
          </div>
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
          <Stamp kind={t} size={20} />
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
