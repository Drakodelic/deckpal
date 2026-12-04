/** Standalone Competitive Lab MCP. No database, account token, or external network calls. */
import { timingSafeEqual } from 'node:crypto';
import { mountLabOAuth } from './oauth.js';
import { createMcpExpressApp } from '@modelcontextprotocol/express';
import { toNodeHandler } from '@modelcontextprotocol/node';
import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { FRAMES, deckCoverage, makePilot, simulateAsync, simulatePairedAsync, buildReport, renderReport, buildComparison, renderComparison, type DeckInput } from '../../../packages/sim/src/index.js';
import { LAB_DECEMBER } from '../../../packages/sim/src/meta/lab-december.js';
import { assertCompleteCoverage } from '../../../packages/sim/src/competitive-lab.js';
import { weightedMeta, opponentSeed, type LabMetaPair } from '../../../packages/sim/src/lab-meta.js';
import { DEFAULT_WEIGHTS } from '../../../packages/sim/src/pilot/eval.js';
import { renderLabDiagnostics } from '../../../packages/sim/src/lab-telemetry.js';

import { generateCandidates } from '../../../packages/sim/src/lab-optimizer.js';
import { startOptimizer, optimizerStatus, cancelOptimizer, optimizerBusy, savedOptimizerRequest, latestOptimizerId, discardOptimizer } from './optimizer.js';

const entry = z.object({card_id:z.string().min(1).max(50),quantity:z.number().int().min(1).max(60)}).strict();
const deckSchema = z.object({name:z.string().min(1).max(100),cards:z.array(entry).min(1).max(60)}).strict();
type List = z.infer<typeof deckSchema>;
function deck(input: List): DeckInput {
  const ids = new Set<string>();
  let n = 0;
  const cards = input.cards.map(({card_id,quantity})=>{
    if(ids.has(card_id)) throw new Error('Duplicate card id: '+card_id);
    ids.add(card_id);
    const frame=FRAMES[card_id];
    if(!frame || !Object.hasOwn(FRAMES,card_id)) throw new Error('Missing snapshot card: '+card_id);
    n+=quantity;
    return {frame,count:quantity};
  });
  if(n!==60) throw new Error('Deck must contain 60 cards, got '+n);
  return {name:input.name,cards};
}
function opponent(id:string): DeckInput {
  const d=LAB_DECEMBER.decks.find(d=>d.id===id || d.name.toLowerCase()===id.toLowerCase());
  if(!d) throw new Error('Unknown or ambiguous meta archetype: '+id);
  if(!d.ready) throw new Error('Opponent has incomplete audited coverage: '+d.name+'; missing '+d.missing.map(x=>x.name).join(', '));
  return deck({name:'December: '+d.name+' ('+d.from.date+', '+d.from.record+')',cards:(d.list as [string,number][]).map(([card_id,quantity])=>({card_id,quantity}))});
}
const pilotSchema = z.enum(['greedy','search','spread','expert']);
type LabPilot = z.infer<typeof pilotSchema>;
const settings={opponent_id:z.string().min(1).max(100),games:z.number().int().min(2).max(100).refine(n=>n%2===0,'Use an even number of games').default(20),seed:z.number().int().min(1).max(2147483647).default(1),first_pair:z.number().int().min(0).max(1000000).default(0),pilot:pilotSchema.default('greedy'),opponent_pilot:pilotSchema.optional()};
const factory=(subject:LabPilot,opponentPilot:LabPilot=subject)=>(side:0|1,seed:number)=>{
  const pilot=side===0?subject:opponentPilot;
  if(pilot==='expert'){const p=makePilot('search',seed,{nodes:300,worlds:2,verify:4,weights:{...DEFAULT_WEIGHTS,benchSpread:130}});return {name:'expert-search (experimental)',choose:p.choose.bind(p)};}
  if(pilot==='spread'){const p=makePilot('search',seed,{nodes:100,worlds:1,verify:2,weights:{...DEFAULT_WEIGHTS,benchSpread:130}});return {name:'spread-search (experimental)',choose:p.choose.bind(p)};}
  return makePilot(pilot,seed,pilot==='search'?{nodes:80,worlds:1,verify:2}:{});
};
const ok=(text:string)=>({content:[{type:'text' as const,text}]});
const fail=(err:unknown)=>({...ok(err instanceof Error?err.message:String(err)),isError:true as const});
const annotations={readOnlyHint:true,openWorldHint:false,destructiveHint:false,idempotentHint:true};
const authMeta={securitySchemes:[{type:'oauth2',scopes:['lab:read']}]};
let busy=false;
async function exclusive(fn:()=>Promise<string>){
  if(busy||optimizerBusy()) return fail('Simulator busy. Retry later.');
  busy=true;
  try{return ok(await fn());}catch(err){return fail(err);}finally{busy=false;}
}
export function buildLabServer(): McpServer {
  const server=new McpServer({name:'pokemon-competitive-lab',version:'0.5.1'},{instructions:'Read-only simulator. All games are CPU simulations; verify deck legality with DeckPal separately. Meta is a dated snapshot, not live. Strict coverage is mandatory; never interpret bot results as human win rates.'});
  server.registerTool('get_meta_snapshot',{title:'Get competitive meta snapshot',_meta:authMeta,inputSchema:z.object({}).strict(),description:'List the dated tournament snapshot and representative archetypes, with strict script coverage. This is not live data.',annotations},async()=>ok(JSON.stringify({asOf:LAB_DECEMBER.asOf,window:LAB_DECEMBER.window,source:LAB_DECEMBER.source,decks:LAB_DECEMBER.decks.map(d=>({id:d.id,name:d.name,share:d.share,from:d.from,ready:d.ready,covered:d.covered,missing:d.missing,approx:d.approx,none:d.none}))})));
  server.registerTool('check_simulation_coverage',{title:'Check simulation coverage',_meta:authMeta,description:'Check simulator coverage for a 60-card list of snapshot card IDs. Does not verify tournament legality.',annotations,inputSchema:z.object({deck:deckSchema}).strict()},async args=>{
    try{return ok(JSON.stringify(deckCoverage(deck(args.deck))));}catch(err){return fail(err);}
  });
  server.registerTool('simulate_battles',{title:'Simulate Pokemon TCG battles',_meta:authMeta,description:'Strict simulation against one dated meta archetype. Greedy CPU by default; search, spread and expert (300 nodes, two sampled worlds) are slower. Select opponent_pilot independently. Meowscarada-specific telemetry. Paired seats, up to 100 games and 15 seconds.',annotations,inputSchema:z.object({deck:deckSchema,...settings}).strict()},async args=>exclusive(async()=>{
    const a=deck(args.deck),b=opponent(args.opponent_id);
    assertCompleteCoverage([a,b]);
    const result=await simulateAsync({a,b,games:args.games,seed:args.seed,firstPair:args.first_pair,labTelemetry:true,timeBudgetMs:12000,deadline:Date.now()+15000,pilotFactory:factory(args.pilot,args.opponent_pilot)});
    if(result.games.some(g=>g.reason==='engine error')) throw new Error('Engine error: results rejected.');
    if(result.played<2||result.played%2||result.games.some(g=>g.reason==='time limit'||g.reason==='decision limit')) throw new Error('Incomplete or aborted seed pair: reduce games or use greedy pilot.');
    return 'Meta snapshot: '+LAB_DECEMBER.asOf+'\nPilots: '+args.pilot+' vs '+(args.opponent_pilot??args.pilot)+'\n'+renderReport(buildReport({subject:a,opponents:[b],results:[result]}))+renderLabDiagnostics(result)+'\nSeed pairs: first='+args.first_pair+', next='+(args.first_pair+result.played/2);
  }));
  server.registerTool('compare_decks',{title:'Compare two Pokemon TCG decks',_meta:authMeta,description:'Strict paired A/B experiment against one dated archetype. Same seeds and seats, Meowscarada telemetry, greedy, search, spread or experimental expert CPU with optional independent opponent pilot, up to 100 games per version, 15-second deadline.',annotations,inputSchema:z.object({a:deckSchema,b:deckSchema,...settings}).strict()},async args=>exclusive(async()=>{
    const a=deck(args.a),b=deck(args.b),opp=opponent(args.opponent_id);
    assertCompleteCoverage([a,b,opp]);
    const pair=await simulatePairedAsync({a,b,opponent:opp,games:args.games,seed:args.seed,firstPair:args.first_pair,labTelemetry:true,timeBudgetMs:12000,deadline:Date.now()+15000,pilotFactory:factory(args.pilot,args.opponent_pilot)});
    if(pair.some(r=>r.games.some(g=>g.reason==='engine error'))) throw new Error('Engine error: comparison rejected.');
    if(pair[0].played<2||pair[0].played%2||pair[0].played!==pair[1].played||pair.some(r=>r.games.some(g=>g.reason==='time limit'||g.reason==='decision limit'))) throw new Error('Incomplete or aborted paired comparison. Reduce games or use greedy pilot.');
    return 'Meta snapshot: '+LAB_DECEMBER.asOf+'\nPilots: '+args.pilot+' vs '+(args.opponent_pilot??args.pilot)+'\n'+renderComparison(buildComparison({a,b,opponents:[opp],results:[pair]}))+pair.map(renderLabDiagnostics).join('')+'\nSeed pairs: first='+args.first_pair+', next='+(args.first_pair+pair[0].played/2);
  }));
  server.registerTool('compare_meta',{title:'Compare decks across dated meta',_meta:authMeta,description:'Weighted paired CPU comparison across selected supported snapshot opponents; separate RNG streams, strict coverage, explicit subset/partial status. Small batches only; use greedy for throughput. Not a human win rate.',annotations,inputSchema:z.object({a:deckSchema,b:deckSchema,opponent_ids:z.array(z.string().min(1).max(100)).min(1).max(12).optional(),games_per_opponent:z.number().int().min(2).max(20).refine(n=>n%2===0).default(2),seed:z.number().int().min(1).max(2147483647).default(1),first_pair:z.number().int().min(0).max(1000000).default(0),pilot:pilotSchema.default('greedy'),opponent_pilot:pilotSchema.optional()}).strict()},async args=>exclusive(async()=>{
    const a=deck(args.a),b=deck(args.b);
    const ids=args.opponent_ids??LAB_DECEMBER.decks.filter(d=>d.ready).map(d=>d.id);
    if(new Set(ids).size!==ids.length)throw new Error('Duplicate opponents');
    const selected=ids.map(id=>{const d=LAB_DECEMBER.decks.find(d=>d.id===id);if(!d||!d.ready)throw new Error('Unsupported opponent: '+id);return {d,deck:opponent(id)};});
    assertCompleteCoverage([a,b,...selected.map(x=>x.deck)]);
    const deadline=Date.now()+15000,rows:LabMetaPair[]=[];
    let stopReason:string|null=null;
    for(const {d,deck:opp} of selected){
      if(Date.now()+1500>=deadline){stopReason='Time budget before next matchup';break;}
      const pair=await simulatePairedAsync({a,b,opponent:opp,games:args.games_per_opponent,seed:opponentSeed(args.seed,d.id),firstPair:args.first_pair,labTelemetry:true,timeBudgetMs:Math.max(0,deadline-Date.now()-1200),deadline,pilotFactory:factory(args.pilot,args.opponent_pilot)});
      if(pair.some(r=>r.games.some(g=>g.reason==='engine error')))throw new Error('Engine error: '+d.id);
      if(pair.some(r=>r.played!==args.games_per_opponent||r.games.some(g=>g.reason==='time limit'||g.reason==='decision limit'))){stopReason='Incomplete matchup: '+d.id;break;}
      rows.push({id:d.id,share:d.share,a:pair[0],b:pair[1]});
    }
    const completed=rows.map(r=>r.id),missing=ids.filter(id=>!completed.includes(id));
    return JSON.stringify({asOf:LAB_DECEMBER.asOf,pilot:args.pilot,opponentPilot:args.opponent_pilot??args.pilot,baseSeed:args.seed,firstPair:args.first_pair,nextPair:missing.length?null:args.first_pair+args.games_per_opponent/2,requested:ids,completed,missing,stopReason,unsupported:LAB_DECEMBER.decks.filter(d=>!d.ready).map(d=>({id:d.id,share:d.share,missing:d.missing})),weighted:rows.length?weightedMeta(rows):null,complete:missing.length===0,warning:missing.length?'Partial subset only. Do not compare aggregate against a different subset. Retry missing opponents in separate requests.':null});
  }));
  const even=z.number().int().min(2).max(100).refine(n=>n%2===0);
  const range=z.object({card_id:z.string().min(1).max(50),min:z.number().int().min(0).max(60),max:z.number().int().min(0).max(60)}).strict();
  const optimizerSchema=z.object({baseline:deckSchema,ranges:z.array(range).min(2).max(60),candidates:z.number().int().min(1).max(100).default(50),
      finalists:z.number().int().min(1).max(5).default(3),opponent_ids:z.array(z.string().min(1).max(100)).min(1).max(12).optional(),
      screen_games:even.default(4),validation_games:even.default(20),seed:z.number().int().min(1).max(2147483647).default(1),
      validation_seed:z.number().int().min(1).max(2147483647).default(2),validation_pilot:pilotSchema.default('search'),validation_opponent_pilot:pilotSchema.optional(),
      pair_budget_seconds:z.number().int().min(120).max(600).default(120)}).strict();
  const mutation={readOnlyHint:false,openWorldHint:false,destructiveHint:false,idempotentHint:false};
  function launch(args:z.infer<typeof optimizerSchema>,resumeId?:string){
      if(busy||optimizerBusy())throw new Error('Simulator busy');
      const ids=args.opponent_ids??LAB_DECEMBER.decks.filter(d=>d.ready).map(d=>d.id);
      if(new Set(ids).size!==ids.length)throw new Error('Duplicate opponents');
      const selected=ids.map(id=>{const d=LAB_DECEMBER.decks.find(x=>x.id===id&&x.ready);if(!d)throw new Error('Unsupported opponent: '+id);return {id,share:d.share,deck:opponent(id)};});
      const baseline=deck(args.baseline);
      const candidates=generateCandidates(baseline,args.ranges,args.candidates,args.seed);
      const budget=2*selected.length*(candidates.length*args.screen_games+Math.min(args.finalists,candidates.length)*args.validation_games);
      if(budget>20000)throw new Error('Job exceeds 20,000 planned A/B games');
      const vp=args.validation_opponent_pilot??args.validation_pilot;
      return startOptimizer({baseline,candidates,opponents:selected,screenGames:args.screen_games,validationGames:args.validation_games,
        finalists:args.finalists,seed:args.seed,validationSeed:args.validation_seed,screenFactory:factory('greedy'),validationFactory:factory(args.validation_pilot,vp),
        validationPilot:args.validation_pilot,validationOpponentPilot:vp,pairBudgetMs:args.pair_budget_seconds*1000},args,resumeId);
  }
  server.registerTool('start_optimization',{title:'Start bounded deck optimization',_meta:authMeta,
    description:'Generate up to 100 distinct 60-card candidates from explicit ranges. Greedy screening then independent paired validation of finalists. No deck is changed. Optional mounted checkpoint; verify tournament legality in DeckPal.',
    annotations:mutation,inputSchema:optimizerSchema},async args=>{try{return ok(JSON.stringify(launch(args)));}catch(e){return fail(e);}});
  server.registerTool('resume_optimization',{title:'Resume interrupted optimizer job',_meta:authMeta,annotations:mutation,
    description:'Resume the same experiment and seeds from completed matchups. An interrupted matchup is replayed. Requires its saved request and matching engine revision.',
    inputSchema:z.object({job_id:z.string().uuid()}).strict()},async args=>{
      try{return ok(JSON.stringify(launch(optimizerSchema.parse(savedOptimizerRequest(args.job_id)),args.job_id)));}catch(e){return fail(e);}
    });
  server.registerTool('discard_optimization',{title:'Discard saved optimizer job',_meta:authMeta,annotations:{...mutation,destructiveHint:true},
    description:'Explicitly discard the latest non-running optimization and its checkpoint. Export results first. Does not change decks.',
    inputSchema:z.object({job_id:z.string().uuid()}).strict()},async args=>{
      try{return ok(JSON.stringify(discardOptimizer(args.job_id)));}catch(e){return fail(e);}
    });
  server.registerTool('optimization_status',{title:'Get optimizer progress and results',_meta:authMeta,annotations,
    description:'Read current job progress, comparable completed rankings and optional per-candidate detailed telemetry. Does not start a new job.',
    inputSchema:z.object({job_id:z.string().uuid().optional(),candidate:z.string().max(100).optional()}).strict()},async args=>{
    try{return ok(JSON.stringify(optimizerStatus(args.job_id??latestOptimizerId()??'',args.candidate)));}catch(e){return fail(e);}
  });
  server.registerTool('cancel_optimization',{title:'Cancel optimizer job',_meta:authMeta,annotations:{readOnlyHint:false,openWorldHint:false,destructiveHint:false,idempotentHint:true},
    description:'Request cancellation after the current atomic seed pair. Completed results remain readable. Resume or explicitly discard before starting another job.',
    inputSchema:z.object({job_id:z.string().uuid()}).strict()},async args=>{
    try{return ok(JSON.stringify(cancelOptimizer(args.job_id)));}catch(e){return fail(e);}
  });
  return server;
}

const secret=process.env.LAB_ACCESS_TOKEN;
const origin=process.env.LAB_PUBLIC_ORIGIN;
if(!origin && (!secret || Buffer.byteLength(secret)<32)) throw new Error('LAB_ACCESS_TOKEN must be at least 32 bytes.');
const hosts=(process.env.LAB_ALLOWED_HOSTS??'localhost,127.0.0.1').split(',').map(h=>h.trim()).filter(Boolean);
if(!hosts.length||hosts.includes('*')) throw new Error('Explicit host allowlist required.');
const app=createMcpExpressApp({host:'0.0.0.0',allowedHosts:hosts});
const handler=createMcpHandler(()=>buildLabServer());
const nodeHandler=toNodeHandler(handler);
app.get('/health',(_req,res)=>{res.json({ok:true,version:'0.5.1',metaAsOf:LAB_DECEMBER.asOf});});
if(origin) app.use('/mcp',mountLabOAuth(app,origin,process.env.LAB_OWNER_PASSWORD,secret));
else app.use('/mcp',(req,res,next)=>{
  const actual=Buffer.from(req.header('authorization')??'');
  const expected=Buffer.from('Bearer '+secret);
  if(actual.length!==expected.length||!timingSafeEqual(actual,expected)){res.status(401).end();return;}
  next();
});
app.all('/mcp',(req,res)=>{void nodeHandler(req,res,req.body);});
app.listen(Number(process.env.PORT??3705),process.env.LAB_BIND_HOST??'127.0.0.1',()=>console.log('Competitive Lab listening'));
