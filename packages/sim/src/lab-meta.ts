/** Stratified paired meta comparison. One independent RNG stream per opponent;
 * fixed dated shares, normalized only within the explicitly tested subset.
 * This is a CPU score estimate, not a human win rate or a confidence interval on meta shares.
 */
import { deriveSeed } from './rng.js';
import { gameScore, pairClusters, pairedDiff, t95 } from './compare.js';
import { recordOf } from './stats.js';
import type { SimulationResult } from './runner.js';
import { labDiagnostics } from './lab-telemetry.js';

export interface LabMetaPair {
  id:string; share:number; a:SimulationResult; b:SimulationResult;
}
export function opponentSeed(seed:number,id:string):number {
  let h=2166136261;
  for(const c of id) h=Math.imul(h^c.charCodeAt(0),16777619);
  return deriveSeed(seed,h);
}
export function weightedMeta(rows:readonly LabMetaPair[]) {
  if(!rows.length)throw new Error('No completed matchups');
  if(new Set(rows.map(r=>r.id)).size!==rows.length)throw new Error('Duplicate opponent');
  let mass=0,scoreA=0,scoreB=0,variance=0,minDf=Infinity;
  const seeds=new Set<number>();
  const matchups=rows.map(r=>{
    if(!Number.isFinite(r.share)||r.share<=0||r.share>1)throw new Error('Invalid share: '+r.id);
    if(r.a.seed!==r.b.seed||seeds.has(r.a.seed))throw new Error('Expected distinct opponent seeds and identical A/B seed');
    seeds.add(r.a.seed);
    const n=r.a.games.length;
    if(n<2||n%2||r.b.games.length!==n||r.a.played!==n||r.b.played!==n)throw new Error('Incomplete pair: '+r.id);
    if([r.a,r.b].some(x=>x.games.some(g=>['engine error','time limit','decision limit'].includes(g.reason))))throw new Error('Aborted game: '+r.id);
    const clusters=pairClusters(r.a,r.b);
    if(clusters.length!==n/2||clusters.some(c=>c.n!==2))throw new Error('Incomplete seed clusters: '+r.id);
    const means=clusters.map(c=>c.sum/2), k=means.length;
    const a=r.a.games.reduce((s,g)=>s+gameScore(g)!,0)/n;
    const b=r.b.games.reduce((s,g)=>s+gameScore(g)!,0)/n;
    const delta=b-a;
    mass+=r.share;scoreA+=r.share*a;scoreB+=r.share*b;
    minDf=Math.min(minDf,k-1);
    if(k>=2)variance+=r.share**2*means.reduce((s,x)=>s+(x-delta)**2,0)/(k*(k-1));
    return {id:r.id,share:r.share,seed:r.a.seed,requested:r.a.requested,gamesPerVersion:n,scoreA:a,scoreB:b,recordA:recordOf(r.a.games),recordB:recordOf(r.b.games),paired:pairedDiff(r.a,r.b),telemetryA:labDiagnostics(r.a),telemetryB:labDiagnostics(r.b)};
  });
  if(mass>1.00001)throw new Error('Meta shares exceed 100%');
  const a=scoreA/mass,b=scoreB/mass,delta=b-a;
  // Minimum stratum df is deliberately conservative. No inference with fewer
  // than six clusters per stratum or zero observed variance.
  const half=minDf>=5&&variance>0?t95(minDf)*Math.sqrt(variance)/mass:null;
  const interval=half===null?null:{lo:Math.max(-1,delta-half),hi:Math.min(1,delta+half)};
  return {testedMetaShare:mass,unrepresentedMetaShare:Math.max(0,1-mass),scoreA:a,scoreB:b,delta,interval,verdict:interval&&interval.lo>0?'b':interval&&interval.hi<0?'a':'inconclusive',matchups,
    caveat:'Fixed snapshot shares normalized over tested opponents only. Win=1, loss=0, draw/turn cap=0.5. Independent opponent streams; conservative stratified paired t interval, withheld for small samples or zero observed variance. CPU estimates, not human performance.'};
}
