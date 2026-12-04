import assert from 'node:assert/strict';
import test from 'node:test';
import { labObserver, labDiagnostics } from '../lab-telemetry.js';
import { simulate } from '../runner.js';
import { simulatePaired } from '../compare.js';
import { makePilot } from '../pilot/index.js';
import { scenario } from '../scenario.js';
import { topCard } from '../state.js';
import { fromIds } from './decks.js';

const deck = fromIds('Telemetry test fixture', [['me06-012',4],['me06-013',3],['me06-014',3],['me01-104',4],['sv06-025',2],['sv05-162',1],['mee-001',43]]);
const G='Grass Energy';
function fixture(bench:string, energy:string[], seat:0|1=0) {
 const attacker={active:'Meowscarada ex',energy:{active:energy}};
 const defender={active:'Mega Kangaskhan ex',bench:[bench],damage:{0:10}};
 const g=scenario(deck,deck,seat===0?[attacker,defender]:[defender,attacker],{events:true,current:seat,first:0,turn:seat===0?3:4},1);
 // Scenario helper bypasses normal setup. Seed the same setup/turn events the real runner records.
 for(const p of [0,1] as const){
  const ps=g.state.p[p];
  if(ps.active)g.events.push({type:'play_to_active',player:p,slot:ps.active.id,card:topCard(ps.active)});
  for(const sl of ps.bench)g.events.push({type:'play_to_bench',player:p,slot:sl.id,card:topCard(sl)});
 }
 g.events.push({type:'turn_start',player:seat,turn:g.state.turn});
 return g;
}
for(const seat of [0,1] as const){
 test('actual Magical Bullet damage to two targets, correct own turn, seat '+seat,()=>{
  const g=fixture('Mega Kangaskhan ex',[G,G],seat),o=labObserver(seat);o.observe(g);
  const i=g.decision!.actions!.findIndex(a=>a.t==='attack');assert.ok(i>=0);g.submit([i]);
  if(g.decision?.prompt==='Choose a damaged Benched Pokémon')g.submit([0]);
  const m=o.finish(g);
  assert.equal(m.evolved,2);assert.equal(m.powered,2);assert.equal(m.legalAttack,2);
  assert.equal(m.firstBullet,2);assert.equal(m.firstTwoTargets,2);assert.equal(m.firstBenchHit,2);
  assert.equal(m.bullets,1);assert.equal(m.dualHits,1);assert.equal(m.benchDamage,120);
 });
}
test('Tera protection is not a successful bench hit',()=>{
 const g=fixture('Teal Mask Ogerpon ex',[G,G]),o=labObserver(0);o.observe(g);
 const i=g.decision!.actions!.findIndex(a=>a.t==='attack');g.submit([i]);
 if(g.decision?.prompt==='Choose a damaged Benched Pokémon')g.submit([0]);
 const m=o.finish(g);assert.equal(m.firstBullet,2);assert.equal(m.firstTwoTargets,null);
 assert.equal(m.benchHits,0);assert.equal(m.benchDamage,0);
});
test('energy payable is not inferred from count: Neo Upper Energy vs one Grass',()=>{
 for(const [energy,powered] of [[[G],null],[['Neo Upper Energy'],2]] as const){
  const g=fixture('Mega Kangaskhan ex',[...energy]),o=labObserver(0);o.observe(g);
  const m=o.finish(g);assert.equal(m.evolved,2);assert.equal(m.powered,powered);assert.equal(m.legalAttack,powered);assert.equal(m.firstBullet,null);
 }
});
test('prize telemetry uses actual prize event counts, including opponent turn',()=>{
 const g=fixture('Mega Kangaskhan ex',[G,G]),o=labObserver(0);
 g.events.push({type:'prize_take',player:0,n:2},{type:'turn_start',player:1,turn:4},{type:'prize_take',player:0,n:1},{type:'turn_start',player:0,turn:5},{type:'prize_take',player:0,n:1});
 assert.deepEqual(o.finish(g).prizesByTurn,[0,3,4,4,4,4]);
});
test('opt-in telemetry is observational and paired runs retain deterministic results',()=>{
 const opts={a:deck,b:deck,games:4,seed:21,pilotFactory:(_side:0|1,seed:number)=>makePilot('greedy',seed)};
 const raw=simulate(opts),tracked=simulate({...opts,labTelemetry:true});
 assert.deepEqual(tracked.games.map(({lab,...g})=>g),raw.games);
 const d=labDiagnostics(tracked);assert.equal(d.games,4);assert.equal(d.excludedAborted,0);
 for(const g of tracked.games){assert.ok(g.lab);assert.ok(g.lab.dualHits<=g.lab.bullets);assert.ok(g.lab.benchHits<=g.lab.bullets);}
 const [a,b]=simulatePaired({...opts,opponent:deck,labTelemetry:true});
 assert.deepEqual(a.games,b.games);
});
