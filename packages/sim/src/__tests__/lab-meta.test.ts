import assert from 'node:assert/strict';
import test from 'node:test';
import { weightedMeta, opponentSeed } from '../lab-meta.js';
import { simulatePaired } from '../compare.js';
import { fromIds } from './decks.js';
import { makePilot } from '../pilot/index.js';
import { scenario } from '../scenario.js';
import { evaluate, DEFAULT_WEIGHTS } from '../pilot/eval.js';
const deck=fromIds('fixture',[['me06-012',4],['me06-013',3],['me06-014',3],['me01-104',4],['sv06-025',2],['mee-001',44]]);
const pilotFactory=(_s:0|1,seed:number)=>makePilot('greedy',seed);
test('weighted subset with independent seeds and identical control',()=>{
 const rows=['a','b'].map((id,i)=>{const seed=opponentSeed(17,id);const [a,b]=simulatePaired({a:deck,b:deck,opponent:deck,games:2,seed,pilotFactory,labTelemetry:true});return {id,share:i===0?.1:.2,a,b};});
 const r=weightedMeta(rows);
 assert.ok(Math.abs(r.testedMetaShare-.3)<1e-12);assert.equal(r.delta,0);assert.equal(r.interval,null);assert.equal(r.verdict,'inconclusive');
 assert.notEqual(rows[0]!.a.seed,rows[1]!.a.seed);
 assert.throws(()=>weightedMeta([rows[0]!,rows[0]!]),/Duplicate/);
 assert.throws(()=>weightedMeta([{...rows[0]!,b:{...rows[0]!.b,games:[]}}]),/Incomplete/);
});
test('spread evaluation rewards payable bench threat, not protected or undamaged target',()=>{
 const bonus=(bench:string,damage:number,energy:string[])=>{
   const g=scenario(deck,deck,[{active:'Meowscarada ex',energy:{active:energy}},{active:'Mega Kangaskhan ex',bench:[bench],damage:{0:damage}}],{},1);
   return evaluate(g.env,g.state,0,{...DEFAULT_WEIGHTS,benchSpread:130},0)-evaluate(g.env,g.state,0,DEFAULT_WEIGHTS,0);
 };
 assert.ok(bonus('Mega Kangaskhan ex',10,['Grass Energy','Grass Energy'])>0);
 assert.equal(bonus('Mega Kangaskhan ex',0,['Grass Energy','Grass Energy']),0);
 assert.equal(bonus('Teal Mask Ogerpon ex',10,['Grass Energy','Grass Energy']),0);
 assert.equal(bonus('Mega Kangaskhan ex',10,['Grass Energy']),0);
});
