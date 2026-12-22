import type { BoardData, BoardLink, BoardStation, Transport } from '../types';
import londonJson from './london.json';
import illustratedJson from './illustrated.json';
import rivercityJson from './rivercity.json';
import highcombeJson from './highcombe.json';
import saltcoveJson from './saltcove.json';
import twinriversJson from './twinrivers.json';
import lockhavenJson from './lockhaven.json';
import { ACHIEVEMENTS, type DeedKey } from '../progress';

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

export type MapId = 'classic' | 'illustrated' | 'rivercity' | 'highcombe' | 'saltcove' | 'twinrivers' | 'lockhaven' | 'highcombe-night' | 'saltcove-night' | 'twinrivers-night' | 'lockhaven-night';
export const MAP_OPTIONS: Array<{ id: MapId; label: string; hint: string }> = [
  { id: 'rivercity', label: 'Port Marlowe', hint: 'A harbour city split by one wide river, with a ferry and nine districts' },
  { id: 'highcombe', label: 'Vesper Heights', hint: 'A hill town with no ferry: a cable car cuts straight between hilltops' },
  { id: 'saltcove', label: 'Sable Bay', hint: 'A seaside bay with a lighthouse, jetties and an island that only the ferry reaches' },
  { id: 'twinrivers', label: 'Fork Haven', hint: 'Two rivers meet in a Y and cut the city in three, with few bridges and a fork island' },
  { id: 'lockhaven', label: 'Venn Locks', hint: 'A canal city: stone-walled canals, locks and many short bridges, with water taxis' },
  { id: 'highcombe-night', label: 'Vesper After Dark', hint: 'The hill town lit up at night, cable car wires glowing' },
  { id: 'saltcove-night', label: 'Sable Midnight', hint: 'The bay after dark: harbour lamps, a lighthouse beam and black water' },
  { id: 'twinrivers-night', label: 'Fork Haven Noir', hint: 'Both rivers under neon, the fork island lit like a stage' },
  { id: 'lockhaven-night', label: 'Venn Locks After Hours', hint: 'The canals at night: lock lamps on black water, water taxis running late' },
  { id: 'illustrated', label: 'Crown City', hint: 'The wide illustrated capital with its own named districts. A last prize: finish 250 games' },
  { id: 'classic', label: 'Old Smoke', hint: 'The original board, where it all began. The last prize: finish 250 games' },
];

const BOARD_IDS: Record<MapId, true> = { classic: true, illustrated: true, rivercity: true, highcombe: true, saltcove: true, twinrivers: true, lockhaven: true, 'highcombe-night': true, 'saltcove-night': true, 'twinrivers-night': true, 'lockhaven-night': true };

export function isMapId(x: unknown): x is MapId {
  return typeof x === 'string' && Object.prototype.hasOwnProperty.call(BOARD_IDS, x);
}

/** Maps with their own station numbering carry their own start cards and reveal schedule. */
export const MAP_SETUP: Partial<Record<MapId, { mrxStartStations: number[]; detectiveStartStations: number[]; revealRounds: number[] }>> = {
  rivercity: {
    mrxStartStations: [4, 11, 31, 60, 74, 97, 107, 124, 129, 137, 150, 159, 194],
    detectiveStartStations: [14, 20, 24, 37, 50, 57, 77, 88, 110, 117, 126, 139, 144, 155, 174, 177, 179, 182],
    revealRounds: [3, 9, 15, 21, 24],
  },
  highcombe: { mrxStartStations: [1, 14, 29, 41, 68, 71, 88, 106, 113, 128, 133, 157, 159], detectiveStartStations: [9, 21, 31, 40, 45, 53, 55, 65, 96, 103, 109, 110, 118, 127, 130, 141, 170, 172], revealRounds: [3, 9, 15, 21, 24] },
  saltcove: { mrxStartStations: [2, 20, 26, 42, 73, 110, 118, 123, 145, 150, 155, 157, 176], detectiveStartStations: [7, 10, 28, 39, 48, 58, 61, 79, 83, 90, 102, 105, 108, 128, 132, 148, 163, 172], revealRounds: [3, 9, 15, 21, 24] },
  lockhaven: { mrxStartStations: [5, 24, 29, 49, 64, 71, 77, 92, 114, 153, 159, 164, 180], detectiveStartStations: [9, 19, 26, 38, 43, 58, 66, 80, 97, 99, 110, 122, 127, 134, 149, 156, 166, 172], revealRounds: [3, 9, 15, 21, 24] },
  'lockhaven-night': { mrxStartStations: [5, 24, 29, 49, 64, 71, 77, 92, 114, 153, 159, 164, 180], detectiveStartStations: [9, 19, 26, 38, 43, 58, 66, 80, 97, 99, 110, 122, 127, 134, 149, 156, 166, 172], revealRounds: [3, 9, 15, 21, 24] },
  'highcombe-night': { mrxStartStations: [1, 14, 29, 41, 68, 71, 88, 106, 113, 128, 133, 157, 159], detectiveStartStations: [9, 21, 31, 40, 45, 53, 55, 65, 96, 103, 109, 110, 118, 127, 130, 141, 170, 172], revealRounds: [3, 9, 15, 21, 24] },
  'saltcove-night': { mrxStartStations: [2, 20, 26, 42, 73, 110, 118, 123, 145, 150, 155, 157, 176], detectiveStartStations: [7, 10, 28, 39, 48, 58, 61, 79, 83, 90, 102, 105, 108, 128, 132, 148, 163, 172], revealRounds: [3, 9, 15, 21, 24] },
  'twinrivers-night': { mrxStartStations: [9, 16, 48, 72, 75, 94, 98, 115, 120, 146, 155, 168, 177], detectiveStartStations: [4, 25, 27, 31, 41, 58, 64, 69, 82, 89, 104, 107, 117, 127, 140, 149, 170, 180], revealRounds: [3, 9, 15, 21, 24] },
  twinrivers: { mrxStartStations: [9, 16, 48, 72, 75, 94, 98, 115, 120, 146, 155, 168, 177], detectiveStartStations: [4, 25, 27, 31, 41, 58, 64, 69, 82, 89, 104, 107, 117, 127, 140, 149, 170, 180], revealRounds: [3, 9, 15, 21, 24] },
};

/** Maps that have to be earned, each by one achievement. */
export type MapLock = { deed: DeedKey; need: number } | { achievement: string };
export const MAP_UNLOCK: Partial<Record<MapId, MapLock>> = {
  // The original board is the last prize in the game: the hall of fame achievement.
  classic: { achievement: 'hall_250' },
  illustrated: { achievement: 'hall_250' },
  // The night maps are prizes: each one opens with one achievement and cannot be bought or switched on.
  'highcombe-night': { achievement: 'regular' },
  'saltcove-night': { achievement: 'winner_10' },
  'twinrivers-night': { achievement: 'inspector_10' },
  'lockhaven-night': { achievement: 'shadow_10' },
};

/** Why a map cannot be picked yet, or null when it can. Used by the screens and again by the server. */
export function mapLockReason(id: MapId, who: { deeds?: Partial<Record<DeedKey, number>>; achieved?: string[]; owner?: boolean } | null | undefined, openForAll = false): string | null {
  const rule = MAP_UNLOCK[id];
  if (!rule || who?.owner) return null;
  if ('achievement' in rule) {
    if (who?.achieved?.includes(rule.achievement)) return null;
    const a = ACHIEVEMENTS.find((x) => x.id === rule.achievement);
    return `${id.endsWith('-night') ? 'Night map. ' : 'Final prize. '}Earn the achievement "${a?.name ?? rule.achievement}": ${a?.how ?? ''}`.trim();
  }
  void openForAll; // nothing is switched on for everybody any more
  const have = who?.deeds?.[rule.deed] ?? 0;
  return have >= rule.need ? null : `Finish ${rule.need} real games to unlock (${Math.min(have, rule.need)} of ${rule.need})`;
}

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
/** The same streets and stations as the day map, drawn at night. */
function nightOf(day: unknown, name: string, key: string): BoardData {
  return { ...(day as BoardData), name, image: `/board-${key}-night.webp`, night: true };
}

export const BOARDS: Record<MapId, Board> = { classic: new Board(), illustrated: new Board(buildIllustrated()), rivercity: new Board(rivercityJson as unknown as BoardData),
  'highcombe-night': new Board(nightOf(highcombeJson, 'Vesper After Dark', 'highcombe')),
  'saltcove-night': new Board(nightOf(saltcoveJson, 'Sable Midnight', 'saltcove')),
  'twinrivers-night': new Board(nightOf(twinriversJson, 'Fork Haven Noir', 'twinrivers')),
  'lockhaven-night': new Board(nightOf(lockhavenJson, 'Venn Locks After Hours', 'lockhaven')),
  highcombe: new Board(highcombeJson as unknown as BoardData),
  saltcove: new Board(saltcoveJson as unknown as BoardData),
  twinrivers: new Board(twinriversJson as unknown as BoardData),
  lockhaven: new Board(lockhavenJson as unknown as BoardData),
};

function storedMap(): MapId {
  try {
    const ls = (globalThis as { localStorage?: { getItem(k: string): string | null } }).localStorage;
    // No storage means no browser (the server and the tests, which pick boards explicitly or use the classic graph).
    if (!ls) return 'classic';
    const v = ls.getItem('sy.map');
    return isMapId(v) ? v : 'rivercity';
  } catch {
    return 'rivercity';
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
