/**
 * Levels and unlockables.
 *
 * Everything here is cosmetic on purpose. Nothing a player unlocks changes the rules, the tickets or the
 * board, so a brand-new account and a hundred-game account play exactly the same game. Unlocks are decided
 * and stored by the server; the client only draws them.
 */

export type UnlockKind = 'hat' | 'frame' | 'trail' | 'title' | 'badge';

export interface Unlock {
  id: string;
  kind: UnlockKind;
  name: string;
  /** Shown on the locked card, so the goal is always visible. */
  how: string;
  /** Level needed, when it is unlocked by levelling up. */
  level?: number;
  /** A deed that unlocks it, counted in the account's record. */
  deed?: DeedKey;
  need?: number;
  /** Hex colour or short value the client uses to draw it. */
  value?: string;
}

/** Things the server counts about an account, which unlocks are built from. */
export type DeedKey =
  | 'games'
  | 'wins'
  | 'mrxWins'
  | 'detectiveWins'
  | 'captures'
  | 'escapes'
  | 'closeCalls'
  | 'doubleMoves'
  | 'blackTickets'
  | 'friendsPlayed';

export const DEEDS: Record<DeedKey, string> = {
  games: 'Games finished',
  wins: 'Games won',
  mrxWins: 'Wins as Mr. X',
  detectiveWins: 'Wins as a detective',
  captures: 'Mr. X caught by you',
  escapes: 'Got away as Mr. X',
  closeCalls: 'Escaped a detective standing next to you',
  doubleMoves: 'Double moves used',
  blackTickets: 'Black tickets used',
  friendsPlayed: 'Different players met',
};

// ---------------------------------------------------------------- levels
/**
 * Experience needed to reach a level. The curve is gentle: level 2 after one game, level 10 after about
 * thirty. It is meant to give a small reward every night, not to be a grind.
 */
export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  return Math.round(60 * (level - 1) ** 1.6);
}

export const MAX_LEVEL = 50;

export function levelFromXp(xp: number): number {
  let level = 1;
  while (level < MAX_LEVEL && xp >= xpForLevel(level + 1)) level++;
  return level;
}

/** Where the player is inside their current level, for the progress bar. */
export function levelProgress(xp: number): { level: number; into: number; need: number; next: number } {
  const level = levelFromXp(xp);
  const base = xpForLevel(level);
  const next = level >= MAX_LEVEL ? base : xpForLevel(level + 1);
  return { level, into: xp - base, need: Math.max(1, next - base), next };
}

/** What one finished game is worth. Deliberately close for winners and losers: finishing is the point. */
export interface GameOutcome {
  won: boolean;
  role: 'mrx' | 'detective';
  /** Rounds the game lasted. */
  rounds: number;
  /** Everyone who was in the game, so a full table is worth a little more than playing with bots. */
  humans: number;
  closeCall?: boolean;
}

export function xpForGame(o: GameOutcome): number {
  let xp = 20; // finishing at all
  if (o.won) xp += 18;
  xp += Math.min(15, Math.round(o.rounds * 0.7)); // a long chase is worth more than a two-round one
  xp += Math.min(12, Math.max(0, o.humans - 1) * 4); // real people, not bots
  if (o.closeCall) xp += 6;
  return xp;
}

// ---------------------------------------------------------------- unlocks
export const UNLOCKS: Unlock[] = [
  // Hats: the colour of your pin's hat on the board.
  { id: 'hat_classic', kind: 'hat', name: 'Classic brown', how: 'You start with this one', value: '#8a5a2b' },
  { id: 'hat_red', kind: 'hat', name: 'Pillar box', how: 'Reach level 2', level: 2, value: '#e0402f' },
  { id: 'hat_teal', kind: 'hat', name: 'Thames teal', how: 'Reach level 4', level: 4, value: '#14a3a3' },
  { id: 'hat_violet', kind: 'hat', name: 'Midnight violet', how: 'Reach level 7', level: 7, value: '#8a52d0' },
  { id: 'hat_gold', kind: 'hat', name: 'Gold brim', how: 'Reach level 12', level: 12, value: '#e8b31c' },
  { id: 'hat_mono', kind: 'hat', name: 'Ink black', how: 'Win 10 games', deed: 'wins', need: 10, value: '#11100f' },
  { id: 'hat_mint', kind: 'hat', name: 'Peppermint', how: 'Finish 25 games', deed: 'games', need: 25, value: '#25a07a' },

  // Frames: the ring drawn around your photo or badge.
  { id: 'frame_none', kind: 'frame', name: 'No frame', how: 'You start with this one' },
  { id: 'frame_rope', kind: 'frame', name: 'Rope', how: 'Reach level 3', level: 3 },
  { id: 'frame_brass', kind: 'frame', name: 'Brass', how: 'Reach level 6', level: 6 },
  { id: 'frame_neon', kind: 'frame', name: 'Neon', how: 'Reach level 10', level: 10 },
  { id: 'frame_cuffs', kind: 'frame', name: 'Handcuffs', how: 'Catch Mr. X 10 times', deed: 'captures', need: 10 },
  { id: 'frame_smoke', kind: 'frame', name: 'Smoke', how: 'Get away as Mr. X 10 times', deed: 'escapes', need: 10 },

  // Trails: how your route is drawn behind you.
  { id: 'trail_plain', kind: 'trail', name: 'Plain line', how: 'You start with this one' },
  { id: 'trail_dots', kind: 'trail', name: 'Dotted', how: 'Reach level 5', level: 5 },
  { id: 'trail_steps', kind: 'trail', name: 'Footprints', how: 'Reach level 9', level: 9 },
  { id: 'trail_fog', kind: 'trail', name: 'Fog', how: 'Use 15 black tickets', deed: 'blackTickets', need: 15 },

  // Titles: a line under your name in the lobby.
  { id: 'title_none', kind: 'title', name: 'No title', how: 'You start with this one' },
  { id: 'title_rookie', kind: 'title', name: 'Rookie', how: 'Finish your first game', deed: 'games', need: 1 },
  { id: 'title_shadow', kind: 'title', name: 'The Shadow', how: 'Win 5 games as Mr. X', deed: 'mrxWins', need: 5 },
  { id: 'title_inspector', kind: 'title', name: 'Inspector', how: 'Win 5 games as a detective', deed: 'detectiveWins', need: 5 },
  { id: 'title_regular', kind: 'title', name: 'The Regular', how: 'Finish 50 games', deed: 'games', need: 50 },
  { id: 'title_sociable', kind: 'title', name: 'Good company', how: 'Play with 20 different people', deed: 'friendsPlayed', need: 20 },
  { id: 'title_escape', kind: 'title', name: 'Houdini', how: 'Escape 5 detectives standing right next to you', deed: 'closeCalls', need: 5 },

  // Badges: a small mark on your lobby card.
  { id: 'badge_founder', kind: 'badge', name: 'Early player', how: 'Given to the first players' },
  { id: 'badge_coffee', kind: 'badge', name: 'Bought a coffee', how: 'Given by hand, with thanks' },
];

export const UNLOCK_BY_ID = new Map(UNLOCKS.map((u) => [u.id, u]));

/** What every account has from the start. */
export const STARTER_UNLOCKS = ['hat_classic', 'frame_none', 'trail_plain', 'title_none'];

/** Unlocks that are only ever given by hand, never earned by playing. */
export const GRANTED_ONLY = new Set(['badge_founder', 'badge_coffee']);

export type Deeds = Partial<Record<DeedKey, number>>;

/** Everything this account has earned, worked out from its level and its record. The server decides this. */
export function earnedUnlocks(xp: number, deeds: Deeds): string[] {
  const level = levelFromXp(xp);
  const out = new Set(STARTER_UNLOCKS);
  for (const u of UNLOCKS) {
    if (GRANTED_ONLY.has(u.id)) continue;
    if (u.level !== undefined && level >= u.level) out.add(u.id);
    if (u.deed && u.need !== undefined && (deeds[u.deed] ?? 0) >= u.need) out.add(u.id);
  }
  return [...out];
}

/** How far along a locked item is, for the "3 / 10" line on its card. */
export function unlockProgress(u: Unlock, xp: number, deeds: Deeds): { have: number; need: number } | null {
  if (u.level !== undefined) return { have: levelFromXp(xp), need: u.level };
  if (u.deed && u.need !== undefined) return { have: deeds[u.deed] ?? 0, need: u.need };
  return null;
}

/** What a player chose to wear. Only ids they have actually unlocked are ever accepted. */
export interface Loadout {
  hat: string;
  frame: string;
  trail: string;
  title: string;
}

export const DEFAULT_LOADOUT: Loadout = { hat: 'hat_classic', frame: 'frame_none', trail: 'trail_plain', title: 'title_none' };

/** Drops anything the account has not unlocked, so a forged loadout cannot show locked items. */
export function cleanLoadout(want: Partial<Loadout> | undefined, unlocked: readonly string[]): Loadout {
  const has = new Set(unlocked);
  const pick = (id: string | undefined, fallback: string, kind: UnlockKind) => {
    if (!id || !has.has(id)) return fallback;
    return UNLOCK_BY_ID.get(id)?.kind === kind ? id : fallback;
  };
  return {
    hat: pick(want?.hat, DEFAULT_LOADOUT.hat, 'hat'),
    frame: pick(want?.frame, DEFAULT_LOADOUT.frame, 'frame'),
    trail: pick(want?.trail, DEFAULT_LOADOUT.trail, 'trail'),
    title: pick(want?.title, DEFAULT_LOADOUT.title, 'title'),
  };
}
