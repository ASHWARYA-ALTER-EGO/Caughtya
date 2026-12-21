/**
 * Levels and unlockables.
 *
 * Everything here is cosmetic on purpose. Nothing a player unlocks changes the rules, the tickets or the
 * board, so a brand-new account and a hundred-game account play exactly the same game. Unlocks are decided
 * and stored by the server; the client only draws them.
 */

export type UnlockKind = 'hat' | 'frame' | 'trail' | 'title' | 'badge' | 'card';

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
  | 'realGames'
  | 'wins'
  | 'mrxWins'
  | 'detectiveWins'
  | 'captures'
  | 'escapes'
  | 'closeCalls'
  | 'doubleMoves'
  | 'blackTickets'
  | 'friendsPlayed'
  | 'moves'
  | 'tubeRides'
  | 'longGames'
  | 'quickCatches'
  | 'lateCatches'
  | 'fullTable'
  | 'daysPlayed';

export const DEEDS: Record<DeedKey, string> = {
  games: 'Games finished',
  realGames: 'Real games (3+ rounds, two or more people)',
  wins: 'Games won',
  mrxWins: 'Wins as Mr. X',
  detectiveWins: 'Wins as a detective',
  captures: 'Mr. X caught by you',
  escapes: 'Got away as Mr. X',
  closeCalls: 'Escaped a detective standing next to you',
  doubleMoves: 'Double moves used',
  blackTickets: 'Black tickets used',
  friendsPlayed: 'Different players met',
  moves: 'Moves made',
  tubeRides: 'Underground rides',
  longGames: 'Long chases (18+ rounds)',
  quickCatches: 'Quick arrests (10 rounds or fewer)',
  lateCatches: 'Last-minute arrests (round 20 or later)',
  fullTable: 'Games with 5 or more real players',
  daysPlayed: 'Different days played',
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
  /** This detective made the arrest. */
  arrest?: boolean;
  /** First finished game of the day for this account. */
  firstToday?: boolean;
}

export interface XpLine {
  label: string;
  xp: number;
}

/** Every part of the score, so the end-of-game card can show where it came from. */
export function xpBreakdown(o: GameOutcome): XpLine[] {
  const lines: XpLine[] = [{ label: 'Finished the game', xp: 20 }];
  if (o.won) lines.push({ label: 'Victory', xp: 18 });
  const long = Math.min(15, Math.round(o.rounds * 0.7)); // a long chase is worth more than a two-round one
  if (long > 0) lines.push({ label: 'Length of the chase', xp: long });
  const company = Math.min(12, Math.max(0, o.humans - 1) * 4); // real people, not bots
  if (company > 0) lines.push({ label: 'Real company', xp: company });
  if (o.closeCall) lines.push({ label: 'Close call', xp: 6 });
  if (o.won && o.role === 'mrx') lines.push({ label: 'Vanished as Mr. X', xp: 10 });
  if (o.arrest) lines.push({ label: 'Made the arrest', xp: 12 });
  if (o.firstToday) lines.push({ label: 'First game today', xp: 15 });
  return lines;
}

export function xpForGame(o: GameOutcome): number {
  return xpBreakdown(o).reduce((n, l) => n + l.xp, 0);
}

// ---------------------------------------------------------------- achievements
export interface Achievement {
  id: string;
  name: string;
  how: string;
  deed: DeedKey;
  need: number;
  /** Bonus experience, paid once when it is earned. */
  xp: number;
}

const A = (id: string, name: string, how: string, deed: DeedKey, need: number, xp: number): Achievement => ({ id, name, how, deed, need, xp });

export const ACHIEVEMENTS: Achievement[] = [
  A('first_steps', 'First steps', 'Finish your first game', 'games', 1, 20),
  A('regular', 'Getting the hang of it', 'Finish 5 games', 'games', 5, 30),
  A('veteran', 'Veteran', 'Finish 25 games', 'games', 25, 80),
  A('centurion', 'Centurion', 'Finish 100 games', 'games', 100, 250),
  A('first_win', 'Sweet taste', 'Win a game', 'wins', 1, 25),
  A('winner_10', 'On a roll', 'Win 10 games', 'wins', 10, 80),
  A('winner_50', 'Legend of the yard', 'Win 50 games', 'wins', 50, 250),
  A('shadow_1', 'Into the fog', 'Win as Mr. X', 'mrxWins', 1, 30),
  A('shadow_10', 'Master of disguise', 'Win 10 games as Mr. X', 'mrxWins', 10, 100),
  A('inspector_1', 'Good police work', 'Win as a detective', 'detectiveWins', 1, 30),
  A('inspector_10', 'Chief inspector', 'Win 10 games as a detective', 'detectiveWins', 10, 100),
  A('arrest_1', 'Gotcha', 'Make an arrest', 'captures', 1, 30),
  A('arrest_10', 'Ten collars', 'Make 10 arrests', 'captures', 10, 100),
  A('houdini_3', 'Too close to call', 'Escape a detective standing next to you 3 times', 'closeCalls', 3, 60),
  A('double_5', 'Twice as clever', 'Use 5 double moves', 'doubleMoves', 5, 40),
  A('blackout_10', 'Lights out', 'Use 10 black tickets', 'blackTickets', 10, 60),
  A('social_5', 'Good company', 'Play with 5 different people', 'friendsPlayed', 5, 50),
  A('social_25', 'The whole street', 'Play with 25 different people', 'friendsPlayed', 25, 150),
  A('marathon_5', 'Marathon', 'Play 5 long chases', 'longGames', 5, 80),
  A('sprint_3', 'Quick work', 'Make 3 quick arrests', 'quickCatches', 3, 60),
  A('late_3', 'Never give up', 'Make 3 arrests in the last rounds', 'lateCatches', 3, 80),
  A('table_3', 'Full house', 'Play 3 games with 5 or more real players', 'fullTable', 3, 60),
  A('tube_50', 'Mind the gap', 'Ride the underground 50 times', 'tubeRides', 50, 50),
  A('traveller', 'Seasoned traveller', 'Make 300 moves', 'moves', 300, 80),
  A('days_7', 'Habit forming', 'Play on 7 different days', 'daysPlayed', 7, 100),
  A('days_30', 'Part of the furniture', 'Play on 30 different days', 'daysPlayed', 30, 300),
];

/** How rare an achievement feels, worked out from its bonus so the two can never disagree. */
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export function rarityOf(a: Pick<Achievement, 'xp'>): Rarity {
  return a.xp >= 250 ? 'legendary' : a.xp >= 120 ? 'epic' : a.xp >= 50 ? 'rare' : 'common';
}

ACHIEVEMENTS.push(
  A('ghost_25', 'Ghost in the fog', 'Win 25 games as Mr. X', 'mrxWins', 25, 200),
  A('no_escape', 'No escape', 'Make 25 arrests', 'captures', 25, 200),
  A('razor', 'Razor\'s edge', 'Slip past a detective right next to you 10 times', 'closeCalls', 10, 150),
  A('double_25', 'Double trouble', 'Use 25 double moves', 'doubleMoves', 25, 120),
  A('blackout_50', 'Total blackout', 'Use 50 black tickets', 'blackTickets', 50, 200),
  A('long_15', 'The long game', 'Play 15 long chases', 'longGames', 15, 200),
  A('lightning', 'Lightning arrest', 'Make 10 quick arrests', 'quickCatches', 10, 180),
  A('last_breath', 'Last breath', 'Make 10 arrests in the final rounds', 'lateCatches', 10, 220),
  A('crowd_10', 'Packed house', 'Play 10 games with 5 or more real players', 'fullTable', 10, 200),
  A('citizen', 'Citizen of London', 'Play with 50 different people', 'friendsPlayed', 50, 300),
  A('tube_200', 'Underground royalty', 'Ride the underground 200 times', 'tubeRides', 200, 150),
  A('street_1000', 'A thousand streets', 'Make 1000 moves', 'moves', 1000, 250),
  A('days_60', 'Resident legend', 'Play on 60 different days', 'daysPlayed', 60, 500),
  A('hall_250', 'Hall of fame', 'Finish 250 games', 'games', 250, 600),
  A('untouchable', 'Untouchable', 'Win 100 games', 'wins', 100, 500),
);

export const ACHIEVEMENT_BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));

/** Achievements whose goal is met by these deeds. */
export function achievedFrom(deeds: Deeds): string[] {
  return ACHIEVEMENTS.filter((a) => (deeds[a.deed] ?? 0) >= a.need).map((a) => a.id);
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
  { id: 'hat_tweed', kind: 'hat', name: 'Tweed', how: 'Reach level 3', level: 3, value: '#7a6a4f' },
  { id: 'hat_navy', kind: 'hat', name: 'Harbour navy', how: 'Reach level 5', level: 5, value: '#23407a' },
  { id: 'hat_ember', kind: 'hat', name: 'Ember', how: 'Reach level 9', level: 9, value: '#e8741c' },
  { id: 'hat_rose', kind: 'hat', name: 'Rose', how: 'Reach level 14', level: 14, value: '#e0527f' },
  { id: 'hat_silver', kind: 'hat', name: 'Silver band', how: 'Reach level 18', level: 18, value: '#b8c2cc' },
  { id: 'hat_emerald', kind: 'hat', name: 'Emerald', how: 'Reach level 24', level: 24, value: '#13a05a' },
  { id: 'hat_royal', kind: 'hat', name: 'Royal', how: 'Reach level 32', level: 32, value: '#5b3bc4' },
  { id: 'hat_platinum', kind: 'hat', name: 'Platinum', how: 'Reach level 40', level: 40, value: '#e6ecf2' },
  { id: 'hat_crimson', kind: 'hat', name: 'Crimson', how: 'Win 25 games', deed: 'wins', need: 25, value: '#b3122e' },
  { id: 'hat_fog', kind: 'hat', name: 'Fog grey', how: 'Use 25 black tickets', deed: 'blackTickets', need: 25, value: '#8a949e' },

  // Showpieces: each one looks like nothing else, so earning it is worth showing off.
  { id: 'hat_deerstalker', kind: 'hat', name: 'Deerstalker', how: 'Make 5 arrests', deed: 'captures', need: 5, value: '#9a7b4f' },
  { id: 'hat_fedora', kind: 'hat', name: 'Noir fedora', how: 'Win 10 games as Mr. X', deed: 'mrxWins', need: 10, value: '#2b2b33' },
  { id: 'hat_tophat', kind: 'hat', name: 'Top hat', how: 'Reach level 28', level: 28, value: '#16161d' },
  { id: 'hat_crown', kind: 'hat', name: 'Crown of London', how: 'Reach level 50', level: 50, value: '#ffd24a' },
  { id: 'frame_aurora', kind: 'frame', name: 'Aurora', how: 'Reach level 20', level: 20 },
  { id: 'frame_glitch', kind: 'frame', name: 'Glitch', how: 'Slip past a detective right next to you 10 times', deed: 'closeCalls', need: 10 },
  { id: 'frame_galaxy', kind: 'frame', name: 'Galaxy', how: 'Finish 100 games', deed: 'games', need: 100 },
  { id: 'frame_phantom', kind: 'frame', name: 'Phantom', how: 'Win 25 games as Mr. X', deed: 'mrxWins', need: 25 },
  { id: 'frame_inferno', kind: 'frame', name: 'Inferno', how: 'Win 50 games', deed: 'wins', need: 50 },
  { id: 'title_nemesis', kind: 'title', name: 'Mr. X\'s nemesis', how: 'Make 25 arrests', deed: 'captures', need: 25 },
  { id: 'title_phantom', kind: 'title', name: 'Phantom of the Thames', how: 'Win 25 games as Mr. X', deed: 'mrxWins', need: 25 },
  { id: 'title_untouchable', kind: 'title', name: 'The Untouchable', how: 'Win 100 games', deed: 'wins', need: 100 },
  { id: 'title_legend', kind: 'title', name: 'Living legend', how: 'Reach level 45', level: 45 },

  // Card styles: how your whole player card is dressed, with a sticker pinned to the corner.
  { id: 'card_plain', kind: 'card', name: 'Plain', how: 'You start with this one' },
  { id: 'card_blueprint', kind: 'card', name: 'Blueprint', how: 'Reach level 4', level: 4 },
  { id: 'card_fog', kind: 'card', name: 'London fog', how: 'Finish 25 games', deed: 'games', need: 25 },
  { id: 'card_wanted', kind: 'card', name: 'Wanted poster', how: 'Make 10 arrests', deed: 'captures', need: 10 },
  { id: 'card_noir', kind: 'card', name: 'Film noir', how: 'Win 5 games as Mr. X', deed: 'mrxWins', need: 5 },
  { id: 'card_neon', kind: 'card', name: 'Neon night', how: 'Reach level 12', level: 12 },
  { id: 'card_gold', kind: 'card', name: 'Gold foil', how: 'Reach level 18', level: 18 },
  { id: 'card_holo', kind: 'card', name: 'Hologram', how: 'Reach level 26', level: 26 },
  { id: 'card_crown', kind: 'card', name: 'Royal warrant', how: 'Reach level 40', level: 40 },

  // Frames: the ring drawn around your photo or badge.
  { id: 'frame_none', kind: 'frame', name: 'No frame', how: 'You start with this one' },
  { id: 'frame_rope', kind: 'frame', name: 'Rope', how: 'Reach level 3', level: 3 },
  { id: 'frame_brass', kind: 'frame', name: 'Brass', how: 'Reach level 6', level: 6 },
  { id: 'frame_neon', kind: 'frame', name: 'Neon', how: 'Reach level 10', level: 10 },
  { id: 'frame_cuffs', kind: 'frame', name: 'Handcuffs', how: 'Catch Mr. X 10 times', deed: 'captures', need: 10 },
  { id: 'frame_smoke', kind: 'frame', name: 'Smoke', how: 'Get away as Mr. X 10 times', deed: 'escapes', need: 10 },
  { id: 'frame_gold', kind: 'frame', name: 'Gold leaf', how: 'Reach level 15', level: 15 },
  { id: 'frame_laurel', kind: 'frame', name: 'Laurel', how: 'Win 25 games', deed: 'wins', need: 25 },
  { id: 'frame_diamond', kind: 'frame', name: 'Diamond', how: 'Reach level 25', level: 25 },
  { id: 'frame_flame', kind: 'frame', name: 'Flame', how: 'Win 15 games as Mr. X', deed: 'mrxWins', need: 15 },
  { id: 'frame_royal', kind: 'frame', name: 'Royal', how: 'Reach level 40', level: 40 },

  // Trails: how your route is drawn behind you.
  { id: 'trail_plain', kind: 'trail', name: 'Plain line', how: 'You start with this one' },
  { id: 'trail_dots', kind: 'trail', name: 'Dotted', how: 'Reach level 5', level: 5 },
  { id: 'trail_steps', kind: 'trail', name: 'Footprints', how: 'Reach level 9', level: 9 },
  { id: 'trail_fog', kind: 'trail', name: 'Fog', how: 'Use 15 black tickets', deed: 'blackTickets', need: 15 },
  { id: 'trail_dashes', kind: 'trail', name: 'Long dashes', how: 'Reach level 12', level: 12 },
  { id: 'trail_comet', kind: 'trail', name: 'Comet', how: 'Reach level 20', level: 20 },
  { id: 'trail_ticker', kind: 'trail', name: 'Ticker tape', how: 'Make 300 moves', deed: 'moves', need: 300 },
  { id: 'trail_royal', kind: 'trail', name: 'Royal road', how: 'Reach level 35', level: 35 },

  // Titles: a line under your name in the lobby.
  { id: 'title_none', kind: 'title', name: 'No title', how: 'You start with this one' },
  { id: 'title_rookie', kind: 'title', name: 'Rookie', how: 'Finish your first game', deed: 'games', need: 1 },
  { id: 'title_shadow', kind: 'title', name: 'The Shadow', how: 'Win 5 games as Mr. X', deed: 'mrxWins', need: 5 },
  { id: 'title_inspector', kind: 'title', name: 'Inspector', how: 'Win 5 games as a detective', deed: 'detectiveWins', need: 5 },
  { id: 'title_regular', kind: 'title', name: 'The Regular', how: 'Finish 50 games', deed: 'games', need: 50 },
  { id: 'title_sociable', kind: 'title', name: 'Good company', how: 'Play with 20 different people', deed: 'friendsPlayed', need: 20 },
  { id: 'title_escape', kind: 'title', name: 'Houdini', how: 'Escape 5 detectives standing right next to you', deed: 'closeCalls', need: 5 },
  { id: 'title_constable', kind: 'title', name: 'Constable', how: 'Reach level 5', level: 5 },
  { id: 'title_sergeant', kind: 'title', name: 'Sergeant', how: 'Reach level 15', level: 15 },
  { id: 'title_commissioner', kind: 'title', name: 'Commissioner', how: 'Reach level 30', level: 30 },
  { id: 'title_ghost', kind: 'title', name: 'The Ghost', how: 'Win 15 games as Mr. X', deed: 'mrxWins', need: 15 },
  { id: 'title_bloodhound', kind: 'title', name: 'Bloodhound', how: 'Make 10 arrests', deed: 'captures', need: 10 },
  { id: 'title_marathon', kind: 'title', name: 'Long hauler', how: 'Play 5 long chases', deed: 'longGames', need: 5 },
  { id: 'title_tube', kind: 'title', name: 'Tube regular', how: 'Ride the underground 50 times', deed: 'tubeRides', need: 50 },
  { id: 'title_devoted', kind: 'title', name: 'Devoted', how: 'Play on 30 different days', deed: 'daysPlayed', need: 30 },
  { id: 'title_sprinter', kind: 'title', name: 'Quick on the draw', how: 'Make 3 quick arrests', deed: 'quickCatches', need: 3 },
  { id: 'title_late', kind: 'title', name: 'Last gasp', how: 'Make 3 last-minute arrests', deed: 'lateCatches', need: 3 },

  // Found, not earned: the telephone box on the home page.
  { id: 'frame_booth', kind: 'frame', name: 'Telephone box', how: 'Found by ringing the red telephone box' },
  { id: 'title_booth', kind: 'title', name: 'Line to the Yard', how: 'Found by ringing the red telephone box' },

  // Badges: a small mark on your lobby card.
  { id: 'badge_founder', kind: 'badge', name: 'Early player', how: 'Given to the first players' },
  { id: 'badge_coffee', kind: 'badge', name: 'Bought a coffee', how: 'Given by hand, with thanks' },
  { id: 'badge_party', kind: 'badge', name: 'Full house', how: 'Play 3 games with 5 or more real players', deed: 'fullTable', need: 3 },
  { id: 'badge_week', kind: 'badge', name: 'Seven days', how: 'Play on 7 different days', deed: 'daysPlayed', need: 7 },
  { id: 'badge_century', kind: 'badge', name: 'Centurion', how: 'Finish 100 games', deed: 'games', need: 100 },
  { id: 'badge_arrow', kind: 'badge', name: 'Sharp shooter', how: 'Make 25 arrests', deed: 'captures', need: 25 },
];

export const UNLOCK_BY_ID = new Map(UNLOCKS.map((u) => [u.id, u]));

/** What every account has from the start. */
export const STARTER_UNLOCKS = ['hat_classic', 'frame_none', 'trail_plain', 'title_none', 'card_plain'];

/** Unlocks that are only ever given by hand, never earned by playing. */
export const GRANTED_ONLY = new Set(['badge_founder', 'badge_coffee', 'frame_booth', 'title_booth']);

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
  card: string;
}

export const DEFAULT_LOADOUT: Loadout = { hat: 'hat_classic', frame: 'frame_none', trail: 'trail_plain', title: 'title_none', card: 'card_plain' };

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
    card: pick(want?.card, DEFAULT_LOADOUT.card, 'card'),
  };
}
