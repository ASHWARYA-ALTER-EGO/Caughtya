import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RoomManager } from '../src/rooms.js';

describe('saved games', () => {
  it('a running game survives a restart and comes back paused with its season points', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sy-'));
    try {
      const a = new RoomManager(dir);
      const made = a.create('Test', 'illustrated', undefined, 3);
      if (!made.ok) throw new Error(made.error);
      const room = made.room;
      expect(a.hostAction(room, { type: 'fillBots' }).ok).toBe(true);
      expect(a.hostAction(room, { type: 'start' }).ok).toBe(true);
      expect(room.game?.phase).toBe('playing');
      a.flushAll();

      const b = new RoomManager(dir);
      const back = b.rooms.get(room.code)!;
      expect(back.mapId).toBe('illustrated');
      expect(back.seasonGames).toBe(3);
      expect(back.players.size).toBe(room.players.size);
      expect(back.game?.phase).toBe('paused');
      // Resuming gives everyone a fresh turn clock instead of charging them for the downtime.
      expect(b.hostAction(back, { type: 'resume' }).ok).toBe(true);
      expect(back.game?.phase).toBe('playing');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('rotates Mr. X from game to game and keeps score', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sy-'));
    try {
      const rm = new RoomManager(dir);
      const made = rm.create('Night', 'classic', undefined, 3);
      if (!made.ok) throw new Error(made.error);
      const room = made.room;
      rm.hostAction(room, { type: 'fillBots' });
      rm.hostAction(room, { type: 'start' });
      const first = [...room.players.values()].find((p) => p.id === room.game!.mrxPlayerId)!.name;
      rm.hostAction(room, { type: 'end', winner: 'mrx' });
      expect(room.game?.phase).toBe('finished');
      rm.hostAction(room, { type: 'nextGame' });
      expect(room.game?.phase).toBe('playing');
      const second = [...room.players.values()].find((p) => p.id === room.game!.mrxPlayerId)!.name;
      expect(second).not.toBe(first);
      expect(room.records.length).toBe(1);
      expect(Object.keys(room.records[0].points).length).toBe(room.players.size);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('plays an idle Mr. X automatically and skips an idle detective when time runs out', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sy-'));
    try {
      const rm = new RoomManager(dir);
      const made = rm.create('Idle', 'classic');
      if (!made.ok) throw new Error(made.error);
      const room = made.room;
      expect(room.rules.timer.onExpire).toBe('end_turn');
      expect(room.rules.timer.detectiveSeconds).toBe(45);
      rm.hostAction(room, { type: 'fillBots' });
      rm.hostAction(room, { type: 'start' });
      const g0 = room.game!;
      expect(g0.turn).toBe('mrx');
      const start = g0.turnStartedAt!;
      // Not yet expired: nothing happens.
      expect(rm.tick(room, start + 10_000)).toBe(false);
      // Past the 45 second limit: the server moves for Mr. X.
      expect(rm.tick(room, start + 46_000)).toBe(true);
      expect(room.game!.mrx.log.length).toBe(1);
      expect(room.game!.turn).toBe('detectives');
      // An idle detective is skipped.
      const t1 = room.game!.turnStartedAt!;
      const first = room.game!.activePlayerId;
      expect(rm.tick(room, t1 + 46_000)).toBe(true);
      expect(room.game!.movedThisRound).toContain(first);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('gives a returning player their seat back instead of "name taken"', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sy-'));
    try {
      const rm = new RoomManager(dir);
      const made = rm.create('Back', 'classic');
      if (!made.ok) throw new Error(made.error);
      const first = rm.join(made.room, 'Asha', 'cat', 'detective');
      if (!first.ok) throw new Error(first.error);
      const again = rm.join(made.room, 'asha', 'cat', 'detective');
      expect(again.ok).toBe(true);
      if (again.ok) expect(again.player.id).toBe(first.player.id);
      // Someone connected on that seat cannot be taken over by name alone.
      first.player.sockets.add('live');
      expect(rm.join(made.room, 'Asha', 'cat', 'detective').ok).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('remembers the computer difficulty', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sy-'));
    try {
      const rm = new RoomManager(dir);
      const made = rm.create('Level', 'classic');
      if (!made.ok) throw new Error(made.error);
      expect(made.room.botLevel).toBe('normal');
      expect(rm.hostAction(made.room, { type: 'setBotLevel', level: 'hard' }).ok).toBe(true);
      expect(rm.hostAction(made.room, { type: 'setBotLevel', level: 'impossible' as never }).ok).toBe(false);
      rm.flushAll();
      expect(new RoomManager(dir).rooms.get(made.room.code)!.botLevel).toBe('hard');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
