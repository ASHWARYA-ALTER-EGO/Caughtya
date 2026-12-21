import type { BoardData, BoardLink, BoardStation, Transport } from '../types';
import londonJson from './london.json';
import illustratedJson from './illustrated.json';
import rivercityJson from './rivercity.json';

export const LONDON: BoardData = londonJson as BoardData;

export interface Neighbour {
  to: number;
  transport: Transport;
}

export class Board {
  readonly data: BoardData;
  readonly stations: Map<number, BoardStation>;
  private readonly adjacency: Map<number, Neighbour[]>;

  constructor(data: BoardData = LONDON) {
    this.data = data;
    this.stations = new Map(data.stations.map((s) => [s.id, s]));
    this.adjacency = new Map();
    for (const s of data.stations) this.adjacency.set(s.id, []);
    for (const l of data.links) this.addLink(l);
  }

  private addLink(l: BoardLink) {
    this.adjacency.get(l.a)!.push({ to: l.b, transport: l.transport });
    this.adjacency.get(l.b)!.push({ to: l.a, transport: l.transport });
  }

  has(id: number): boolean {
    return this.stations.has(id);
  }

  neighbours(id: number): Neighbour[] {
    return this.adjacency.get(id) ?? [];
  }

  /** True if a link of the given transport exists between a and b. */
  hasLink(a: number, b: number, transport: Transport): boolean {
    return this.neighbours(a).some((n) => n.to === b && n.transport === transport);
  }

  /** All transports available between a and b. */
  linkTransports(a: number, b: number): Transport[] {
    return this.neighbours(a).filter((n) => n.to === b).map((n) => n.transport);
  }

  get ids(): number[] {
    return this.data.stations.map((s) => s.id);
  }
}

export type HubType = 'interchange' | 'underground' | 'bus' | null;
/** Station category derived from the verified link data: never guessed from the artwork. */
export function hubType(s: BoardStation): HubType {
  const tube = s.types.includes('underground');
  const bus = s.types.includes('bus');
  if (tube && bus) return 'interchange';
  if (tube) return 'underground';
  if (bus) return 'bus';
  return null;
}

export type MapId = 'classic' | 'illustrated' | 'rivercity';
export const MAP_OPTIONS: Array<{ id: MapId; label: string; hint: string }> = [
  { id: 'classic', label: 'Classic', hint: 'The original board artwork' },
  { id: 'illustrated', label: 'Illustrated', hint: 'The wider illustrated board with its own station numbers and named areas' },
  { id: 'rivercity', label: 'River City', hint: 'An original fictional city: nine districts, a river with a ferry, 196 stations' },
];

export function isMapId(x: unknown): x is MapId {
  return x === 'classic' || x === 'illustrated' || x === 'rivercity';
}

/** Maps with their own station numbering carry their own start cards and reveal schedule. */
export const MAP_SETUP: Partial<Record<MapId, { mrxStartStations: number[]; detectiveStartStations: number[]; revealRounds: number[] }>> = {
  rivercity: {
    mrxStartStations: [4, 11, 31, 60, 74, 97, 107, 124, 129, 137, 150, 159, 194],
    detectiveStartStations: [14, 20, 24, 37, 50, 57, 77, 88, 110, 117, 126, 139, 144, 155, 174, 177, 179, 182],
    revealRounds: [3, 9, 15, 21, 24],
  },
};

/** Start cards for a map: its own list when it has one, otherwise the classic list renumbered for that map. */
export function startsOn(map: MapId, which: 'mrx' | 'detective', classicList: number[]): number[] {
  const own = MAP_SETUP[map];
  if (own) return [...(which === 'mrx' ? own.mrxStartStations : own.detectiveStartStations)];
  return classicList.map((id) => stationOn(map, id));
}

/**
 * The illustrated board numbers five stations differently from the classic one (its numbers skip 108 and run to 200).
 * Every route drawn on it matches the classic connections once these five are renamed, so the game graph is the
 * same official graph with the numbers exactly as printed on the illustrated map.
 */
const ILLUSTRATED_RENAMES: Record<number, number> = { 108: 118, 118: 128, 128: 159, 159: 171, 171: 200 };

/** Station number on a given map for a station identified by its classic number. */
export function stationOn(map: MapId, classicId: number): number {
  return map === 'illustrated' ? ILLUSTRATED_RENAMES[classicId] ?? classicId : classicId;
}

function buildIllustrated(): BoardData {
  const d = illustratedJson as unknown as { width: number; height: number; stations: Record<string, [number, number]> };
  const stations: BoardStation[] = londonJson.stations
    .map((st) => {
      const p = d.stations[String(st.id)] ?? [st.x, st.y];
      return { ...st, id: stationOn('illustrated', st.id), x: p[0], y: p[1], nx: +(p[0] / d.width).toFixed(4), ny: +(p[1] / d.height).toFixed(4), snapped: true } as BoardStation;
    })
    .sort((x, y) => x.id - y.id);
  const links: BoardLink[] = (londonJson.links as BoardLink[]).map((l) => ({ ...l, a: stationOn('illustrated', l.a), b: stationOn('illustrated', l.b) }));
  return { ...(londonJson as BoardData), name: 'London (illustrated)', width: d.width, height: d.height, image: '/board-illustrated.webp', nightImage: undefined, printed: true, stations, links };
}

/** One board per map. The server picks by room; the browser uses the room's map for drawing. */
export const BOARDS: Record<MapId, Board> = { classic: new Board(), illustrated: new Board(buildIllustrated()), rivercity: new Board(rivercityJson as unknown as BoardData) };

function storedMap(): MapId {
  try {
    const ls = (globalThis as { localStorage?: { getItem(k: string): string | null } }).localStorage;
    const v = ls?.getItem('sy.map');
    return isMapId(v) ? v : 'classic';
  } catch {
    return 'classic';
  }
}
/** The map this browser is showing (always classic on the server, which uses BOARDS[room.mapId] instead). */
export let activeMap: MapId = storedMap();
export let board: Board = BOARDS[activeMap];

/** Select the board before the game screen is loaded without reloading the page. */
export function setActiveMap(mapId: MapId) {
  activeMap = mapId;
  board = BOARDS[mapId];
}
