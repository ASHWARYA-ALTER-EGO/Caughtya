import { describe, expect, it } from 'vitest';
import { defaultRules, validateRules } from './engine';

// The special modes on the create page are plain rule sets; each must pass the same check the server runs.
describe('special mode rules', () => {
  const base = defaultRules();
  const timer = base.timer;
  const sets = {
    twists: { variety: { twists: true, decoy: false, junior: false } },
    decoy: { variety: { twists: false, decoy: true, junior: false } },
    blitz: { rounds: 12, revealRounds: [3, 6, 9, 12], timer: { ...timer, detectiveSeconds: 15, mrxSeconds: 15, doubleMoveSeconds: 15, warningSeconds: 5 }, variety: { twists: true, decoy: false, junior: false } },
    marathon: { rounds: 36, revealRounds: [5, 10, 15, 20, 25, 30, 36] },
  };
  for (const [name, over] of Object.entries(sets)) {
    it(`${name} is valid`, () => expect(validateRules({ ...base, ...over })).toBeNull());
  }
});
