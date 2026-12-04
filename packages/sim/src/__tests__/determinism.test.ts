/**
 * Speed work must not change a single game: 40 seeded games across the meta lists (heuristic pilots, and the search pilot for every
 * fifth) hash their full event logs, and the hashes are pinned. Changing a rule or a card on purpose changes them: regenerate with
 *   DETERMINISM_PRINT=1 node --import tsx --test src/__tests__/determinism.test.ts
 * and paste the printed list over GOLDEN, in the same commit as the rule change.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { createContext } from '../context.js';
import { Game } from '../game.js';
import { playOut } from '../play.js';
import { makePilot } from '../pilot/index.js';
import { fromIds } from './decks.js';
import { META_LISTS } from './meta/index.js';

const NAMES = Object.keys(META_LISTS);
const GAMES = 40;

function hashGame(i: number): string {
  const a = fromIds(NAMES[i % NAMES.length] as string, META_LISTS[NAMES[i % NAMES.length] as string] as [string, number][]);
  const bn = NAMES[(i * 3 + 1) % NAMES.length] as string;
  const b = fromIds(bn, META_LISTS[bn] as [string, number][]);
  const ctx = createContext(a, b, { first: (i % 2) as 0 | 1, maxTurns: 60, events: true });
  const seed = 9000 + i;
  const kind = i % 5 === 0 ? 'search' : i % 2 === 0 ? 'greedy' : 'policy';
  const g = playOut(new Game(ctx, null, seed), [makePilot(kind, seed * 2 + 1), makePilot(kind, seed * 2 + 2)]);
  const h = createHash('sha1');
  h.update(JSON.stringify(g.events));
  h.update(`|${g.state.winner}|${g.state.turn}|${g.state.winReason}`);
  return h.digest('hex').slice(0, 16);
}

// v0.4: intentional target-aware pilot damage estimation correction.
// Values from CI run 47385443012; repeat each seed below to confirm reproducibility.
const GOLDEN: string[] = [
  '15a7df9532c471ba',
  '463875b18814e9fa',
  '99322547f6eea095',
  'aa539e53fdf96adf',
  'dcc5ac3125accd87',
  'b593604273f61512',
  '055827c938dc7586',
  '24c29969750d08f6',
  '23ef9a2b552ce1af',
  'c57a5370641dba5f',
  'b1b4f3df05991f7e',
  '34e358e2e1763e8b',
  'be8711f982fb1de9',
  'e992aab78bd33ef7',
  '185ccabccfb80336',
  '4dcf805edb9d54ef',
  'dc075e4945d5fc83',
  '034e44821e539f37',
  '4756a08e3fcd6222',
  '3ed9aa059fe450f5',
  '058931d5ab07bd6e',
  '3b74920f7b399a5d',
  '19a63ccd8d1e4705',
  '3cf599650964bdeb',
  '461d85fa7a56804f',
  '5a455595abe169c6',
  'a04f6d9e361139b2',
  '36953fd9be87043b',
  '259c54b569019a68',
  '8776f264c4763956',
  'e881e76ff867e560',
  'be4cea372019cc32',
  'cc9d53347f842f53',
  '86ee0999f3bbe308',
  '5d5f6753834b926f',
  '0c004574b9b141bf',
  '21df4f4eb88747f8',
  '7a470169ab4ea133',
  'de4197e6c6a4bafe',
  'b4e6fab87435e66f',
];

test('seeded meta games produce byte-identical event logs', () => {
  const got = Array.from({ length: GAMES }, (_, i) => hashGame(i));
  if (process.env.DETERMINISM_PRINT) {
    console.log(JSON.stringify(got, null, 2));
    return;
  }
  assert.deepEqual(got, GOLDEN);
  const repeated = Array.from({ length: GAMES }, (_, i) => hashGame(i));
  assert.deepEqual(repeated, got, 'Identical seeds and pilots must reproduce identical full event logs');
});
