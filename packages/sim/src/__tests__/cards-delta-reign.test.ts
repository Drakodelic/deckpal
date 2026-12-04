import assert from 'node:assert/strict';
import test from 'node:test';
import { describeOptions } from '../describe.js';
import { Game } from '../game.js';
import { scenario, type SideLayout } from '../scenario.js';
import type { Decision } from '../types.js';
import { FRAMES, scriptFor } from '../cards/registry.js';
import { fromIds } from './decks.js';
import { attackDamage } from '../pilot/knowledge.js';
import { statics, hasNoAbilities } from '../query.js';
import { def } from '../context.js';
import { LAB_DECEMBER } from '../meta/lab-december.js';
import { assertCompleteCoverage } from '../competitive-lab.js';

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

test('Pilot must not estimate Magical Bullet as 240 damage to the Active Pokémon', () => {
  const g = S(attacker, { active: tank, bench: [tank], damage: { 0: 10 } });
  assert.equal(attackDamage(g.env,g.state,g.state.p[0].active!,0,0,g.state.p[1].active!,statics(g.env,g.state),0),120);
});

const D = fromIds('Delta full coverage fixture', [
  ['me06-080',2],['me06-084',3],['me06-088',3],['me06-090',2],
  ['me06-094',2],['me06-095',2],['me06-101',4],['me01-104',4],['sv06-025',2],
  ['sv06-053',2],['me01-127',2],['mee-004',16],['mee-010',16],
]);
const fire=FRAMES['mee-010']!.name, lightning=FRAMES['mee-004']!.name;
const N=(a:SideLayout,b:SideLayout)=>scenario(D,D,[a,b],{},1);

test('Every December opponent has 60 cards and strict script coverage', () => {
  assert.equal(LAB_DECEMBER.decks.length,12);
  for(const d of LAB_DECEMBER.decks){
    assert.equal(d.ready,true);
    assertCompleteCoverage([fromIds(d.name,d.list as [string,number][])]);
  }
});

test('Legendary Pyroduct requires both physical halves and replaces as a single Stadium', () => {
  const g=N({active:tank,bench:['Froslass'],hand:['Legendary Pyroduct','Legendary Pyroduct','Legendary Pyroduct','Legendary Pyroduct']},{active:tank,bench:['Froslass'],hand:['Risky Ruins']});
  choose(g,'Legendary Pyroduct');
  assert.ok(g.state.stadium);
  const st=g.state.stadium!;
  assert.ok(st.partner!==undefined);
  assert.notEqual(def(g.ctx,st.card).id,def(g.ctx,st.partner!).id);
  assert.equal(hasNoAbilities(g.env,g.state,g.state.p[0].bench[0]!),true);
  assert.equal(hasNoAbilities(g.env,g.state,g.state.p[1].bench[0]!),true);
  assert.equal(hasNoAbilities(g.env,g.state,g.state.p[0].active!),false);
  choose(g,'End turn');
  choose(g,'Risky Ruins');
  assert.ok(g.state.p[0].discard.includes(st.card));
  assert.ok(g.state.p[0].discard.includes(st.partner!));
});

test('Legendary Pyroduct is not playable with one half alone',()=>{
  const g=N({active:tank,hand:['Legendary Pyroduct']},{active:tank});
  assert.ok(!labels(g).some(l=>l.includes('Legendary Pyroduct')));
});

test('Storm Emerald counts both types across the Active and Bench',()=>{
  const g=N({active:'Mega Rayquaza ex',bench:[tank],energy:{active:[fire,lightning,fire],0:[lightning]}},{active:tank});
  choose(g,'Attack: Storm Emerald');
  assert.equal(g.state.p[1].active!.damage,200);
});

test('Tasty Rice Ball heals based on copies previously discarded',()=>{
  const g=N({active:tank,damage:{active:150},discard:['Tasty Rice Ball','Tasty Rice Ball'],hand:['Tasty Rice Ball']},{active:tank});
  choose(g,'Tasty Rice Ball');
  assert.equal(g.state.p[0].active!.damage,60);
});

test('Azurill has a zero-energy attack rather than a free activated Ability',()=>{
  const g=N({active:'Azurill',bench:[tank]},{active:tank});
  assert.ok(labels(g).some(l=>l.includes('Attack: Bouncy-Bounce Charge')));
  assert.ok(!labels(g).some(l=>l.includes('Ability: Bouncy-Bounce Charge')));
  choose(g,'Attack: Bouncy-Bounce Charge');
  if(g.decision?.kind==='slots')g.submit([0]);
  if(g.decision?.kind==='cards')g.submit([0]);
  assert.equal(g.state.p[0].bench[0]!.energy.length,1);
});

test('Ruler’s Roar attaches from the top four and preserves the rest of the deck order',()=>{
  const g=N({active:tank,hand:['Mega Rayquaza ex'],deckTop:[fire,'Tasty Rice Ball','Adventure Lantern','Talonflame ex',lightning]},{active:tank});
  const before=g.state.p[0].deck.slice();
  choose(g,'Bench Mega Rayquaza ex');
  // Accept the optional trigger.
  if(g.decision?.labels)g.submit([0]);
  assert.equal(g.state.p[0].bench[0]!.energy.length,1);
  assert.equal(def(g.ctx,g.state.p[0].bench[0]!.energy[0]!).name,fire);
  const after=g.state.p[0].deck;
  assert.deepEqual(after.slice(3),before.slice(0,-4));
  assert.deepEqual(after.slice(0,3).sort((a,b)=>a-b),before.slice(-4,-1).sort((a,b)=>a-b));
});

test('Excited Dive requires a Colorless Mega ex and bypasses ordinary evolution',()=>{
  const g=N({active:tank,hand:['Talonflame ex']},{active:tank});
  choose(g,'Excited Dive');
  assert.equal(g.state.p[0].bench.length,1);
  const blocked=N({active:'Azurill',hand:['Talonflame ex']},{active:tank});
  assert.ok(!labels(blocked).some(l=>l.includes('Excited Dive')));
});

test('Adventure Lantern searches one of each Basic Energy type',()=>{
  const g=N({active:tank,hand:['Adventure Lantern']},{active:tank});
  choose(g,'Adventure Lantern');
  for(const energy of [fire,lightning]){
    assert.equal(g.decision?.kind,'cards');
    const ls=labels(g);
    assert.ok(ls.length && ls.every(l=>l===energy));
    g.submit([0]);
  }
  const names=g.state.p[0].hand.map(x=>def(g.ctx,x).name);
  assert.ok(names.includes(fire)&&names.includes(lightning));
});
