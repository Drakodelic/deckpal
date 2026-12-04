/** Initial skill screen: same deck on both sides, equal first-player opportunities.
 * Four games per archetype per baseline; not a human win rate or a definitive strength estimate.
 * A full head-to-head calibration should also use cross-archetype and independent held-out seeds.
 */
import { makePilot, FRAMES, type DeckInput } from '../src/index.js';
import { DEFAULT_WEIGHTS } from '../src/pilot/eval.js';
import { LAB_DECEMBER } from '../src/meta/lab-december.js';
import { assertCompleteCoverage, simulateStrict } from '../src/competitive-lab.js';
import { wilson } from '../src/stats.js';
const decks: DeckInput[] = LAB_DECEMBER.decks.map(d=>({name:d.id,cards:d.list.map(([id,n])=>({frame:FRAMES[String(id)]!,count:Number(n)}))}));
assertCompleteCoverage(decks);
for(const baseline of ['greedy','search'] as const){
  const rows=[];
  for(const [i,deck] of decks.entries()){
    const r=simulateStrict({a:deck,b:deck,games:4,seed:20261204+i*7919,
      pilotFactory:(side,seed)=>side===0?makePilot('search',seed,{nodes:300,worlds:2,verify:4,weights:{...DEFAULT_WEIGHTS,benchSpread:130}}):makePilot(baseline,seed,baseline==='search'?{nodes:80,worlds:1,verify:2}:{}),
    });
    if(r.games.length!==4 || r.games.some(g=>['engine error','time limit','decision limit'].includes(g.reason)))throw Error('Incomplete pilot experiment: '+deck.name);
    const wins=r.games.filter(g=>g.winner===0).length, losses=r.games.filter(g=>g.winner===1).length;
    rows.push({deck:deck.name,wins,losses,draws:4-wins-losses});
  }
  const wins=rows.reduce((n,r)=>n+r.wins,0),losses=rows.reduce((n,r)=>n+r.losses,0),draws=rows.reduce((n,r)=>n+r.draws,0);
  console.log(JSON.stringify({candidate:'expert',baseline,games:wins+losses+draws,wins,losses,draws,decisiveWinRate:wins+losses?wins/(wins+losses):null,descriptiveWilson95:wilson(wins,wins+losses),rows,warning:'CPU mirror screening only; paired games may be correlated, not a calibrated human win rate.'}));
}
