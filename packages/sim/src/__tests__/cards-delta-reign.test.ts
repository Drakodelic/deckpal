import assert from 'node:assert/strict';
import test from 'node:test';
import { describeOptions } from '../describe.js';
import { Game } from '../game.js';
import { scenario, type SideLayout } from '../scenario.js';
import type { Decision } from '../types.js';
import { FRAMES, scriptFor } from '../cards/registry.js';
import { fromIds } from './decks.js';

const DECK = fromIds('Delta Reign test fixture', [
  ['me06-012', 4], ['me06-013', 3], ['me06-014', 3],
  ['me01-104', 4], ['sv06-025', 2], ['mee-001', 44],
]);
const G = 'Grass Energy';
const S = (a: SideLayout, b: SideLayout, seed = 1) => scenario(DECK, DECK, [a, b], {}, seed);
function labels(g: Game): string[] {
  return describeOptions(g.ctx, g.state, g.decision as Decision);
}
function choose(g: Game, label: string): void {
  const ls = labels(g);
  const i = ls.findIndex(l => l.includes(label));
  assert.ok(i >= 0, 'Missing ' + label + ': ' + ls.join(' | '));
  g.submit([i]);
}
const attacker: SideLayout = { active: 'Meowscarada ex', energy: { active: [G, G] } };
const tank = 'Mega Kangaskhan ex';

test('Delta Reign frames resolve to their correct scripts', () => {
  assert.equal(scriptFor(FRAMES['me06-012']!)?.id, 'me06-012');
  assert.equal(scriptFor(FRAMES['me06-014']!)?.id, 'me06-014');
});

test('Magical Bullet: 120 to active with no damaged bench', () => {
  for (const bench of [[], [tank]]) {
    const g = S(attacker, { active: tank, bench });
    choose(g, 'Attack: Magical Bullet');
    assert.equal(g.state.p[1].active!.damage, 120);
    if (bench.length) assert.equal(g.state.p[1].bench[0]!.damage, 0);
  }
});

test('Magical Bullet: only already damaged bench is eligible, adds 120 damage', () => {
  const g = S(attacker, { active: tank, bench: [tank, 'Meowscarada ex'], damage: { 0: 10 } });
  choose(g, 'Attack: Magical Bullet');
  // A forced single target may be auto-resolved by the engine.
  if (g.decision?.prompt === 'Choose a damaged Benched Pokémon') {
    assert.ok(labels(g).every(l => !l.includes('Meowscarada ex')));
    choose(g, tank);
  }
  assert.equal(g.state.p[1].active!.damage, 120);
  assert.equal(g.state.p[1].bench[0]!.damage, 130);
  assert.equal(g.state.p[1].bench[1]!.damage, 0);
});

test('Magical Bullet: choose just one of two damaged bench Pokémon', () => {
  const g = S(attacker, { active: tank, bench: [tank, 'Meowscarada ex'], damage: { 0: 10, 1: 30 } });
  choose(g, 'Attack: Magical Bullet');
  choose(g, 'Meowscarada ex');
  assert.equal(g.state.p[1].active!.damage, 120);
  assert.equal(g.state.p[1].bench[0]!.damage, 10);
  assert.equal(g.state.p[1].bench[1]!.damage, 150);
});

test('Magical Bullet: Tera Pokémon on bench is protected from attack damage', () => {
  const g = S(attacker, { active: tank, bench: ['Teal Mask Ogerpon ex'], damage: { 0: 10 } });
  choose(g, 'Attack: Magical Bullet');
  if (g.decision?.prompt === 'Choose a damaged Benched Pokémon') choose(g, 'Teal Mask Ogerpon ex');
  assert.equal(g.state.p[1].active!.damage, 120);
  assert.equal(g.state.p[1].bench[0]!.damage, 10);
});

test('Play Rough: both coin outcomes deal 10 or 30', () => {
  const seen = new Set<number>();
  for (let seed = 1; seed <= 24; seed++) {
    const g = S({ active: 'Sprigatito', energy: { active: [G] } }, { active: tank }, seed);
    choose(g, 'Attack: Play Rough');
    const damage = g.state.p[1].active!.damage;
    assert.ok(damage === 10 || damage === 30);
    seen.add(damage);
  }
  assert.deepEqual([...seen].sort((a,b) => a-b), [10,30]);
});
