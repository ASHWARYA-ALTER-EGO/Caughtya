import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RoomManager, isRudeName } from '../src/rooms.js';

function withManager(fn: (rm: RoomManager) => void) {
  const dir = mkdtempSync(join(tmpdir(), 'sy-online-'));
  try {
    fn(new RoomManager(dir));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('online rooms', () => {
  it('seats the creator as host player and lets friends in without approval', () => {
    withManager((rm) => {
      const made = rm.createOnline('Test game', 'Asha', 'cat', undefined, 'classic', undefined);
      if (!made.ok) throw new Error(made.error);
      expect(made.room.hostPlayerId).toBe(made.player.id);
      expect(made.player.approved).toBe(true);
      const j = rm.join(made.room, 'Ben', 'dog', undefined);
      if (!j.ok) throw new Error(j.error);
      expect(j.player.approved).toBe(true);
      const view = rm.publicView(made.room, 'https://example.test');
      expect(view.hostPlayerId).toBe(made.player.id);
      expect(view.players.find((p) => p.id === made.player.id)?.isHostPlayer).toBe(true);
    });
  });

  it('picks Mr. X at random when nobody asked, and starts', () => {
    withManager((rm) => {
      const made = rm.createOnline('G', 'Asha', 'cat', undefined, 'classic', undefined);
      if (!made.ok) throw new Error(made.error);
      rm.join(made.room, 'Ben', 'dog', undefined);
      expect(rm.hostAction(made.room, { type: "start" }).ok).toBe(true);
      expect(made.room.game?.phase).toBe('playing');
      expect([...made.room.players.values()].filter((p) => p.role === 'mrx')).toHaveLength(1);
    });
  });

  it('passes the room to another connected player when the host stays away', () => {
    withManager((rm) => {
      const made = rm.createOnline('G', 'Asha', 'cat', undefined, 'classic', undefined);
      if (!made.ok) throw new Error(made.error);
      const j = rm.join(made.room, 'Ben', 'dog', undefined);
      if (!j.ok) throw new Error(j.error);
      j.player.sockets.add('s1');
      const t0 = Date.now();
      expect(rm.checkHost(made.room, t0 + 5_000)).toBe(false);
      expect(rm.checkHost(made.room, t0 + 120_000)).toBe(true);
      expect(made.room.hostPlayerId).toBe(j.player.id);
    });
  });

  it('records reports once per reporter and blocks self-reports', () => {
    withManager((rm) => {
      const made = rm.createOnline('G', 'Asha', 'cat', undefined, 'classic', undefined);
      if (!made.ok) throw new Error(made.error);
      const j = rm.join(made.room, 'Ben', 'dog', undefined);
      if (!j.ok) throw new Error(j.error);
      expect(rm.report(made.room, made.player.id, j.player.id, 'rude')).toEqual({ ok: true, count: 1 });
      expect(rm.report(made.room, made.player.id, j.player.id, 'rude').ok).toBe(false);
      expect(rm.report(made.room, j.player.id, j.player.id, '').ok).toBe(false);
    });
  });

  it('refuses rude names, even with number tricks', () => {
    expect(isRudeName('Sh1t head')).toBe(true);
    expect(isRudeName('Inspector Gadget')).toBe(false);
    withManager((rm) => {
      const made = rm.createOnline('G', 'Asha', 'cat', undefined, 'classic', undefined);
      if (!made.ok) throw new Error(made.error);
      expect(rm.join(made.room, 'f.u.c.k', 'dog', undefined).ok).toBe(false);
    });
  });
});
