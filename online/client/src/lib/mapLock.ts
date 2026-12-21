import { mapLockReason, type DeedKey, type MapId } from '@sy/shared';

/** Set at start-up from /api/config: when the owner has switched Old Smoke on for everyone. */
let openForAll = false;
export const setOpenForAll = (v: boolean) => {
  openForAll = v;
};

type Who = { deeds?: Partial<Record<DeedKey, number>>; achieved?: string[]; owner?: boolean } | null | undefined;

/** Why a map cannot be picked yet, or null when it can. The server checks the same rule again. */
export const mapLock = (id: MapId, who?: Who) => mapLockReason(id, who, openForAll);
