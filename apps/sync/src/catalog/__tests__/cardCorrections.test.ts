import assert from 'node:assert/strict';
import test from 'node:test';
import { correctCatalogCard } from '../cardCorrections.js';
import type { RawCard } from '../transform.js';
const bad:RawCard={id:'me06-014',localId:'014',name:'Meowscarada ex',category:'Pokemon',stage:'Basic',hp:320,set:{id:'me06'}};
test('Delta Reign Meowscarada ex is Stage 2, not Basic',()=>{
 const fixed=correctCatalogCard(bad);
 assert.equal(fixed.stage,'Stage2');assert.equal(fixed.evolveFrom,'Floragato');
 assert.equal(bad.stage,'Basic');assert.deepEqual(correctCatalogCard(fixed),fixed);
});
test('other printings or mismatched identity remain unchanged',()=>{
 for(const c of [{...bad,id:'me06-999'},{...bad,name:'Other Pokémon'},{...bad,set:{id:'other'}}])assert.equal(correctCatalogCard(c),c);
});
