/** Single-job, bounded, in-process optimizer. No external writes and no automatic deck changes.
 * Optional atomic checkpoints preserve completed candidates and matchups. No auto-resume on startup.
 */
import { randomUUID, createHash } from 'node:crypto';
import { checkpointEnabled, checkpointRevision, loadCheckpoint, saveCheckpoint } from './checkpoint.js';
import { simulatePairedAsync, type DeckInput, type SimulationResult, type PilotFactory } from '../../../packages/sim/src/index.js';
import { weightedMeta, opponentSeed, type LabMetaPair } from '../../../packages/sim/src/lab-meta.js';
import { assertCompleteCoverage } from '../../../packages/sim/src/competitive-lab.js';
type Opp={id:string;share:number;deck:DeckInput};
type Phase='screen'|'validation';
type Row={name:string;cards:{card_id:string;quantity:number}[];score:ReturnType<typeof weightedMeta>;phase:Phase};
type Job={id:string;state:'running'|'completed'|'failed'|'cancelled'|'interrupted';phase:Phase;startedAt:string;finishedAt?:string;error?:string;cancel:boolean;games:number;plannedGames:number;generated:number;candidate?:string;opponent?:string;screen:Row[];validation:Row[];active?:{phase:Phase;name:string;rows:LabMetaPair[]}};
type Options={baseline:DeckInput;candidates:DeckInput[];opponents:Opp[];screenGames:number;validationGames:number;finalists:number;seed:number;validationSeed:number;screenFactory:PilotFactory;validationFactory:PilotFactory;validationPilot:string;validationOpponentPilot:string;pairBudgetMs:number};
type Stored={job:Job;request:unknown;fingerprint:string};
const loaded=loadCheckpoint<Stored|null>();
let stored:Stored|undefined=loaded?.value??undefined;
let storedRevision=loaded?.revision??checkpointRevision;
let current:Job|undefined=stored?.job;
if(current?.state==='running'){current.state='interrupted';current.error='Process stopped; resume explicitly';}
function persist(){if(stored)saveCheckpoint(stored);}
export function savedOptimizerRequest(id:string):unknown{requireJob(id);if(!stored)throw new Error('No stored request');return stored.request;}
export const latestOptimizerId=()=>current?.id??null;
export const optimizerBusy=()=>current?.state==='running';
const brief=(r:Row)=>({name:r.name,cards:r.cards,scoreA:r.score.scoreA,scoreB:r.score.scoreB,delta:r.score.delta,interval:r.score.interval,verdict:r.score.verdict,testedMetaShare:r.score.testedMetaShare,gamesPerVersion:r.score.matchups.reduce((s,m)=>s+m.gamesPerVersion,0)});
function append(x:SimulationResult|undefined,y:SimulationResult):SimulationResult {
  return x?{...x,requested:x.requested+y.requested,played:x.played+y.played,elapsedMs:x.elapsedMs+y.elapsedMs,games:[...x.games,...y.games]}:y;
}
function requireJob(id:string){if(!current||current.id!==id)throw new Error('Unknown job (only the latest job is retained)');return current;}
export function optimizerStatus(id:string,detail?:string){
  const j=requireJob(id);
  const {screen,validation,cancel,active,...state}=j;
  const sort=(rows:Row[])=>[...rows].sort((a,b)=>b.score.scoreB-a.score.scoreB||a.name.localeCompare(b.name));
  const row=detail?[...validation,...screen].find(r=>r.name===detail):undefined;
  return {...state,checkpointEnabled,checkpointRevision:storedRevision,resumable:storedRevision===checkpointRevision,committedMatchups:active?.rows.length??0,cancellationRequested:cancel,screen:sort(screen).map(brief),validation:sort(validation).map(brief),detail:row??null,
    request:stored?.request,caveat:'CPU only; ranking is exploratory, validation is a separate seed. No deck is saved. Durability requires a mounted LAB_CHECKPOINT_PATH. Only the latest job is retained; at most the unfinished matchup is replayed. Verify tournament legality separately.'};
}
export function discardOptimizer(id:string){const j=requireJob(id);if(j.state==='running')throw new Error('Cancel and wait before discarding');saveCheckpoint(null);stored=undefined;current=undefined;storedRevision=checkpointRevision;return {discarded:id};}
export function cancelOptimizer(id:string){const j=requireJob(id);if(j.state==='running')j.cancel=true;return optimizerStatus(id);}
export function startOptimizer(o:Options,request:unknown,resumeId?:string){
  if(optimizerBusy())throw new Error('Optimizer busy');
  if(!o.candidates.length)throw new Error('No distinct candidates found');
  if(o.seed===o.validationSeed)throw new Error('Validation seed must differ from screening seed');
  assertCompleteCoverage([o.baseline,...o.candidates,...o.opponents.map(x=>x.deck)]);
  const fingerprint=createHash('sha256').update(JSON.stringify({request,baseline:o.baseline.cards.map(c=>[c.frame.cardId,c.count]),candidates:o.candidates.map(c=>c.cards.map(x=>[x.frame.cardId,x.count])),opponents:o.opponents.map(x=>[x.id,x.share,x.deck.cards.map(c=>[c.frame.cardId,c.count])])})).digest('hex');
  let j:Job;
  if(resumeId){
    j=requireJob(resumeId);
    if(j.state==='completed')throw new Error('Job is already completed');
    if(storedRevision!==checkpointRevision)throw new Error('Checkpoint belongs to another engine revision; export results before discarding');
    if(!stored||stored.fingerprint!==fingerprint)throw new Error('Checkpoint experiment does not match the requested configuration');
    j.state='running';j.cancel=false;delete j.error;delete j.finishedAt;
  }else{
    if(current&&['interrupted','failed','cancelled'].includes(current.state))throw new Error('Resume the previous job or explicitly discard it before starting another');
    j={id:randomUUID(),state:'running',phase:'screen',startedAt:new Date().toISOString(),cancel:false,games:0,generated:o.candidates.length,
      plannedGames:2*o.opponents.length*(o.candidates.length*o.screenGames+Math.min(o.finalists,o.candidates.length)*o.validationGames),screen:[],validation:[]};
    stored={job:j,request,fingerprint};current=j;storedRevision=checkpointRevision;
  }
  try{persist();}catch(e){j.state='failed';j.error='Checkpoint write failed: '+String(e);throw e;}
  const stop=Date.now()+6*60*60*1000;
  const check=()=>{if(j.cancel)throw new Error('Cancelled');if(Date.now()>=stop)throw new Error('Job reached six-hour limit');};
  async function evaluate(candidate:DeckInput,phase:Phase){
    const n=phase==='screen'?o.screenGames:o.validationGames;
    const seed=phase==='screen'?o.seed:o.validationSeed;
    const pilotFactory=phase==='screen'?o.screenFactory:o.validationFactory;
    if(!j.active)j.active={phase,name:candidate.name,rows:[]};
    if(j.active.phase!==phase||j.active.name!==candidate.name)throw new Error('Checkpoint candidate mismatch');
    const rows=j.active.rows;
    j.candidate=candidate.name;
    for(const opp of o.opponents){
      if(rows.some(r=>r.id===opp.id))continue;
      j.opponent=opp.id;
      let a:SimulationResult|undefined,b:SimulationResult|undefined;
      // Atomic seat-swapped A/B pair. Long expert games are not constrained by HTTP's 15s budget.
      for(let firstPair=0;firstPair<n/2;firstPair++){
        check();
        const pair=await simulatePairedAsync({a:o.baseline,b:candidate,opponent:opp.deck,games:2,seed:opponentSeed(seed,opp.id),firstPair,labTelemetry:true,
          deadline:Math.min(stop,Date.now()+o.pairBudgetMs),timeBudgetMs:o.pairBudgetMs,pilotFactory});
        if(pair.some(r=>r.played!==2||r.games.some(g=>['engine error','time limit','decision limit'].includes(g.reason))))throw new Error('Incomplete or aborted pair: '+candidate.name+' / '+opp.id+' / '+firstPair);
        a=append(a,pair[0]);b=append(b,pair[1]);
      }
      rows.push({id:opp.id,share:opp.share,a:a!,b:b!});j.games+=2*n;persist();
    }
    const row:Row={name:candidate.name,cards:candidate.cards.map(c=>({card_id:c.frame.cardId,quantity:c.count})),score:weightedMeta(rows),phase};
    (phase==='screen'?j.screen:j.validation).push(row);delete j.active;persist();
  }
  // HTTP returns the job identifier before CPU work starts. One job owns the simulator at a time.
  setImmediate(()=>{void(async()=>{
    try{
      for(const c of o.candidates)if(!j.screen.some(r=>r.name===c.name))await evaluate(c,'screen');
      check();j.phase='validation';persist();
      const ranked=[...j.screen].sort((a,b)=>b.score.scoreB-a.score.scoreB||a.name.localeCompare(b.name)).slice(0,o.finalists);
      for(const r of ranked)if(!j.validation.some(v=>v.name===r.name))await evaluate(o.candidates.find(c=>c.name===r.name)!,'validation');
      j.state='completed';
    }catch(e){j.state=j.cancel?'cancelled':'failed';j.error=e instanceof Error?e.message:String(e);}
    finally{j.finishedAt=new Date().toISOString();try{persist();}catch(e){j.state='failed';j.error='Checkpoint write failed: '+String(e);}}
  })();});
  return {...optimizerStatus(j.id),screenPilot:'greedy',validationPilot:o.validationPilot,validationOpponentPilot:o.validationOpponentPilot,seed:o.seed,validationSeed:o.validationSeed};
}
