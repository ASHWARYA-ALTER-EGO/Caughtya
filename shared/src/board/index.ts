import type { BoardData, BoardLink, BoardStation, Transport } from '../types';
import londonJson from './london.json';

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

export const board = new Board();
