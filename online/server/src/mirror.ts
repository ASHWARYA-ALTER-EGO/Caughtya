/** An optional second copy of every saved room, so a lost disk or a moved server does not lose games. */
export interface RoomMirror {
  save(code: string, json: string): void;
  remove(code: string): void;
  loadAll(): Promise<string[]>;
}

/** Redis mirror, enabled when REDIS_URL is set. Rooms expire there after 24 hours of no saves. */
export async function redisMirror(url: string): Promise<RoomMirror | null> {
  try {
    const mod = await import('ioredis');
    const Redis = (mod as unknown as { default: new (u: string, o?: object) => import('ioredis').Redis }).default;
    const r = new Redis(url, { maxRetriesPerRequest: 2, enableOfflineQueue: false, lazyConnect: false });
    r.on('error', (e: Error) => console.warn('Redis:', e.message));
    const key = (c: string) => `sy:room:${c}`;
    return {
      save: (code, json) => void r.set(key(code), json, 'EX', 24 * 3600).catch(() => {}),
      remove: (code) => void r.del(key(code)).catch(() => {}),
      loadAll: async () => {
        const out: string[] = [];
        let cursor = '0';
        do {
          const [next, keys] = await r.scan(cursor, 'MATCH', 'sy:room:*', 'COUNT', 100);
          cursor = next;
          for (const k of keys) {
            const v = await r.get(k);
            if (v) out.push(v);
          }
        } while (cursor !== '0');
        return out;
      },
    };
  } catch (e) {
    console.warn('Redis mirror not available:', (e as Error).message);
    return null;
  }
}
