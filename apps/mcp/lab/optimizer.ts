/** Single-job, bounded, in-process optimizer. No external writes and no automatic deck changes.
 * Results are volatile across process restarts; callers must export completed results.
 */
import { randomUUID } from 'node:crypto';
import { simulatePairedAsync, type DeckInput, type SimulationResult, type PilotFactory } from '../../../packages/sim/src/index.js';
import { weightedMeta, opponentSeed, type LabMetaPair } from '../../../packages/sim/src/lab-meta.js';
import { assertCompleteCoverage } from '../../../packages/sim/src/competitive-lab.js';
type Opp={id:string;share:number;deck:DeckInput};
type Phase='screen'|'validation';
type Row={name:string;cards:{card_id:string;quantity:number}[];score:ReturnType<typeof weightedMeta>;phase:Phase};
type Job={id:string;state:'running'|'completed'|'failed'|'cancelled';phase:Phase;startedAt:string;finishedAt?:string;error?:string;cancel:boolean;games:number;plannedGames:number;generated:number;candidate?:string;opponent?:string;screen:Row[];validation:Row[]};
type Options={baseline:DeckInput;candidates:DeckInput[];opponents:Opp[];screenGames:number;validationGames:number;finalists:number;seed:number;validationSeed:number;screenFactory:PilotFactory;validationFactory:PilotFactory;validationPilot:string;validationOpponentPilot:string};
let current:Job|undefined;
export const optimizerBusy=()=>current?.state==='running';
const brief=(r:Row)=>({name:r.name,cards:r.cards,scoreA:r.score.scoreA,scoreB:r.score.scoreB,delta:r.score.delta,interval:r.score.interval,verdict:r.score.verdict,testedMetaShare:r.score.testedMetaShare,gamesPerVersion:r.score.matchups.reduce((s,m)=>s+m.gamesPerVersion,0)});
function append(x:SimulationResult|undefined,y:SimulationResult):SimulationResult {
  return x?{...x,requested:x.requested+y.requested,played:x.played+y.played,elapsedMs:x.elapsedMs+y.elapsedMs,games:[...x.games,...y.games]}:y;
}
function requireJob(id:string){if(!current||current.id!==id)throw new Error('Unknown job (results are process-local)');return current;}
export function optimizerStatus(id:string,detail?:string){
  const j=requireJob(id);
  const {screen,validation,cancel,...state}=j;
  const sort=(rows:Row[])=>[...rows].sort((a,b)=>b.score.scoreB-a.score.scoreB||a.name.localeCompare(b.name));
  const row=detail?[...validation,...screen].find(r=>r.name===detail):undefined;
  return {...state,cancellationRequested:cancel,screen:sort(screen).map(brief),validation:sort(validation).map(brief),detail:row??null,
    caveat:'CPU only; ranking is exploratory, validation is a separate seed. No deck is saved. Jobs/results are in memory and are lost on restart. Verify tournament legality separately.'};
}
export function cancelOptimizer(id:string){const j=requireJob(id);if(j.state==='running')j.cancel=true;return optimizerStatus(id);}
export function startOptimizer(o:Options){
  if(optimizerBusy())throw new Error('Optimizer busy');
  if(!o.candidates.length)throw new Error('No distinct candidates found');
  if(o.seed===o.validationSeed)throw new Error('Validation seed must differ from screening seed');
  assertCompleteCoverage([o.baseline,...o.candidates,...o.opponents.map(x=>x.deck)]);
  const j:Job={id:randomUUID(),state:'running',phase:'screen',startedAt:new Date().toISOString(),cancel:false,games:0,generated:o.candidates.length,
    plannedGames:2*o.opponents.length*(o.candidates.length*o.screenGames+Math.min(o.finalists,o.candidates.length)*o.validationGames),screen:[],validation:[]};
  current=j;
  const stop=Date.now()+6*60*60*1000;
  const check=()=>{if(j.cancel)throw new Error('Cancelled');if(Date.now()>=stop)throw new Error('Job reached six-hour limit');};
  async function evaluate(candidate:DeckInput,phase:Phase){
    const n=phase==='screen'?o.screenGames:o.validationGames;
    const seed=phase==='screen'?o.seed:o.validationSeed;
    const pilotFactory=phase==='screen'?o.screenFactory:o.validationFactory;
    const rows:LabMetaPair[]=[];
    j.candidate=candidate.name;
    for(const opp of o.opponents){
      j.opponent=opp.id;
      let a:SimulationResult|undefined,b:SimulationResult|undefined;
      // Atomic seat-swapped A/B pair. Long expert games are not constrained by HTTP's 15s budget.
      for(let firstPair=0;firstPair<n/2;firstPair++){
        check();
        const pair=await simulatePairedAsync({a:o.baseline,b:candidate,opponent:opp.deck,games:2,seed:opponentSeed(seed,opp.id),firstPair,labTelemetry:true,
          deadline:Math.min(stop,Date.now()+120000),timeBudgetMs:120000,pilotFactory});
        if(pair.some(r=>r.played!==2||r.games.some(g=>['engine error','time limit','decision limit'].includes(g.reason))))throw new Error('Incomplete or aborted pair: '+candidate.name+' / '+opp.id+' / '+firstPair);
        a=append(a,pair[0]);b=append(b,pair[1]);j.games+=4;
      }
      rows.push({id:opp.id,share:opp.share,a:a!,b:b!});
    }
    const row:Row={name:candidate.name,cards:candidate.cards.map(c=>({card_id:c.frame.cardId,quantity:c.count})),score:weightedMeta(rows),phase};
    (phase==='screen'?j.screen:j.validation).push(row);
  }
  // HTTP returns the job identifier before CPU work starts. One job owns the simulator at a time.
  setImmediate(()=>{void(async()=>{
    try{
      for(const c of o.candidates)await evaluate(c,'screen');
      check();j.phase='validation';
      const ranked=[...j.screen].sort((a,b)=>b.score.scoreB-a.score.scoreB||a.name.localeCompare(b.name)).slice(0,o.finalists);
      for(const r of ranked)await evaluate(o.candidates.find(c=>c.name===r.name)!,'validation');
      j.state='completed';
    }catch(e){j.state=j.cancel?'cancelled':'failed';j.error=e instanceof Error?e.message:String(e);}
    finally{j.finishedAt=new Date().toISOString();}
  })();});
  return {...optimizerStatus(j.id),screenPilot:'greedy',validationPilot:o.validationPilot,validationOpponentPilot:o.validationOpponentPilot,seed:o.seed,validationSeed:o.validationSeed};
}
