/**
 * The game's name. To rename the game run `npm run rename -- "New Name"` from the project root (see RENAME.md);
 * it rewrites this line and the other places the name appears.
 */
export const GAME_NAME = 'Scotland Yard';

const cut = GAME_NAME.lastIndexOf(' ');
/** The name split for the two-part headline: everything but the last word, then the last word. A one-word name has no first part. */
export const NAME_FIRST = cut > 0 ? GAME_NAME.slice(0, cut) : '';
export const NAME_LAST = cut > 0 ? GAME_NAME.slice(cut + 1) : GAME_NAME;
