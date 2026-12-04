/** Reproducible first benchmark; built-in meta is a historical snapshot. */
import { FRAMES, META_POOL, topMetaDecks, metaLabel, makePilot, buildReport, renderReport, type DeckInput } from '../src/index.js';
import { assertCompleteCoverage, simulateStrict } from '../src/competitive-lab.js';

const list: [string,number][] = [
  ['me06-012',4],['me06-013',2],['me06-014',3],['me02.5-046',3],['sv06-053',2],['sv06-095',2],
  ['me02.5-016',1],['me02.5-142',1],['me03-062',1],['me02.5-039',1],
  ['me02.5-192',4],['me02.5-183',2],['me02-087',2],['sv10.5w-084',2],['me02.5-184',4],
  ['30th-126',3],['30th-128',3],['me01-125',2],['me02.5-196',2],['me04-082',1],['me02.5-181',1],
  ['me03-109',3],['me01-127',1],['me03-086',4],['mee-001',3],['mee-015',2],['sv05-162',1],
];
// mee-001 is the snapshot's equivalent Basic Grass Energy printing.
function makeDeck(name: string, entries: readonly (readonly [string,number])[]): DeckInput {
  if (entries.reduce((n,[,count])=>n+count,0)!==60) throw new Error(name+': expected 60 cards');
  return {name,cards:entries.map(([id,count])=>{
    const frame=FRAMES[id];
    if(!frame) throw new Error(name+': missing frame '+id);
    return {frame,count};
  })};
}
const subject = makeDeck('Meowscarada ex V1.0',list);
const opponents = topMetaDecks(6).map(d=>makeDeck(metaLabel(d),d.list));
console.log('Meta snapshot:',META_POOL.asOf);
console.log('Strict coverage:',JSON.stringify(assertCompleteCoverage([subject,...opponents])));
const results = opponents.map(b=>simulateStrict({a:subject,b,games:12,seed:1,pilotFactory:(_side,seed)=>makePilot('greedy',seed)}));
if(results.some(r=>r.games.some(g=>g.reason==='engine error'))) throw new Error('Engine error in benchmark');
console.log(renderReport(buildReport({subject,opponents,results})));
