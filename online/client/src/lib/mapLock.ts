import { MAP_UNLOCK, type DeedKey, type MapId } from '@sy/shared';

/** Set at start-up from /api/config: when the owner has switched Old Smoke on for everyone. */
let openForAll = false;
export const setOpenForAll = (v: boolean) => {
  openForAll = v;
};

/** Why a map cannot be picked yet, or null when it can. The server checks the same rule again. */
export function mapLock(id: MapId, deeds?: Partial<Record<DeedKey, number>> | null): string | null {
  const rule = MAP_UNLOCK[id];
  if (!rule || openForAll) return null;
  const have = deeds?.[rule.deed] ?? 0;
  if (have >= rule.need) return null;
  return `Finish ${rule.need} real games to unlock (${Math.min(have, rule.need)} of ${rule.need})`;
}
