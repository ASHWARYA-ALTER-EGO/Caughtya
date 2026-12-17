import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RoomManager } from '../src/rooms.js';

const jpeg = (n = 400) => 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(n, 1), Buffer.from([0xff, 0xd9])]).toString('base64');

describe('selfies', () => {
  const mk = (isPublic: boolean) => {
    const rm = new RoomManager(mkdtempSync(join(tmpdir(), 'sy-photo-')));
    const made = rm.createOnline('Room', 'Ann', 'hat', null, 'illustrated', {}, isPublic);
    if (!made.ok) throw new Error('no room');
    return { rm, room: made.room, id: made.player.id };
  };
  it('are accepted in a private room and shown to the room', () => {
    const { rm, room, id } = mk(false);
    expect(rm.setPhoto(room, id, jpeg()).ok).toBe(true);
    expect(rm.publicView(room, 'x').players.find((p) => p.id === id)?.photo).toBeTruthy();
  });
  it('are refused in a public room', () => {
    const { rm, room, id } = mk(true);
    expect(rm.setPhoto(room, id, jpeg()).ok).toBe(false);
  });
  it('must be a real small jpeg', () => {
    const { rm, room, id } = mk(false);
    expect(rm.setPhoto(room, id, 'data:image/png;base64,AAAA').ok).toBe(false);
    expect(rm.setPhoto(room, id, 'data:image/jpeg;base64,' + Buffer.from('not a jpeg at all, just text'.repeat(20)).toString('base64')).ok).toBe(false);
    expect(rm.setPhoto(room, id, jpeg(40_000)).ok).toBe(false);
    expect(rm.setPhoto(room, id, '<script>').ok).toBe(false);
  });
  it('disappear when the room goes public', () => {
    const { rm, room, id } = mk(false);
    rm.setPhoto(room, id, jpeg());
    (rm as unknown as { applyHostAction: (r: unknown, a: unknown) => unknown }).applyHostAction(room, { type: 'setPublic', enabled: true });
    expect(rm.publicView(room, 'x').players[0]?.photo).toBeUndefined();
  });
});
