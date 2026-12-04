import assert from 'node:assert/strict';
import test from 'node:test';
import { assertCompleteCoverage, simulateStrict } from '../competitive-lab.js';
import { fromIds } from './decks.js';

const complete = fromIds('Meowscarada', [['me06-012',4],['me06-013',3],['me06-014',3],['mee-001',50]]);
const changed = {
  name: 'Unknown text',
  cards: complete.cards.map(e => e.frame.cardId === 'me06-014'
    ? { ...e, frame: { ...e.frame, attacks: [{ name:'Unknown attack',cost:'Grass,Grass',damage:'120',effect:'Unsupported test effect.' }] } }
    : e),
};
test('strict coverage accepts all Delta Reign copies', () => {
  const c = assertCompleteCoverage([complete]);
  assert.equal(c[0]?.covered, 60);
});
test('strict coverage refuses an unscripted attack for either side', () => {
  for (const [a,b] of [[complete,changed],[changed,complete]] as const) {
    assert.throws(() => simulateStrict({a,b,games:2}), /Incomplete simulation coverage.*Meowscarada ex/);
  }
});
