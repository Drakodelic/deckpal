import assert from 'node:assert/strict';
import test from 'node:test';
import { fromIds } from './decks.js';
import { generateCandidates } from '../lab-optimizer.js';
const base=fromIds('Base',[['me06-012',3],['me06-013',1],['me06-014',2],['mee-001',54]]);
test('reproducible distinct candidates, 60 cards, basic energy exemption, baseline unchanged',()=>{
  const ranges=[{card_id:'me06-013',min:2,max:3},{card_id:'mee-001',min:52,max:53}];
  const a=generateCandidates(base,ranges,10,123);
  assert.deepEqual(a,generateCandidates(base,ranges,10,123));
  assert.equal(a.length,2);
  for(const d of a){assert.equal(d.cards.reduce((n,c)=>n+c.count,0),60);assert.ok(d.cards.find(c=>c.frame.cardId==='me06-013')!.count>=2);}
  assert.equal(base.cards.find(c=>c.frame.cardId==='me06-013')!.count,1);
});
test('reject impossible ranges and duplicate ranges',()=>{
  assert.throws(()=>generateCandidates(base,[{card_id:'mee-001',min:1,max:2}],10,123),/60-card/);
  assert.throws(()=>generateCandidates(base,[{card_id:'mee-001',min:54,max:54},{card_id:'mee-001',min:54,max:54}],10,123),/Duplicate/);
});
