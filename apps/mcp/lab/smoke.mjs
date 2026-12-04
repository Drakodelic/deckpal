import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const secret='test-only-credential-not-for-production-123456';
const port=3715;
const base='http://127.0.0.1:'+port;
const dir=mkdtempSync(join(tmpdir(),'lab-checkpoint-'));
const launch=()=>spawn(process.execPath,['--import','tsx','apps/mcp/lab/server.ts'],{env:{...process.env,LAB_ACCESS_TOKEN:secret,LAB_ALLOWED_HOSTS:'127.0.0.1,localhost',PORT:String(port),LAB_BIND_HOST:'127.0.0.1',LAB_CHECKPOINT_PATH:join(dir,'job.json'),LAB_ENGINE_REVISION:'smoke-v1'},stdio:'inherit'});
let child=launch();
async function ready(){
  for(let i=0;i<80;i++){
    try{const r=await fetch(base+'/health');if(r.ok)break;}catch{}
    if(i===79)throw new Error('Lab server failed to start');
    await new Promise(r=>setTimeout(r,250));
  }
}
try{
  await ready();
  const headers={'content-type':'application/json','accept':'application/json, text/event-stream','authorization':'Bearer '+secret};
  const call=async(method,params={})=>{
    const r=await fetch(base+'/mcp',{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
    assert.ok(r.ok,'HTTP '+r.status);
    const s=await r.text();
    if(s.startsWith('{'))return JSON.parse(s);
    const data=s.split(/\r?\n/).find(l=>l.startsWith('data:'));
    assert.ok(data,s);return JSON.parse(data.slice(5));
  };
  const denied=await fetch(base+'/mcp',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  assert.equal(denied.status,401);
  const init=await call('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'lab-smoke',version:'1'}});
  assert.equal(init.result.serverInfo.name,'pokemon-competitive-lab');
  const list=await call('tools/list');
  assert.equal(list.result.tools.length,10);
  const meta=await call('tools/call',{name:'get_meta_snapshot',arguments:{}});
  assert.ok(meta.result.content[0].text.includes('asOf'));
  const coverage=await call('tools/call',{name:'check_simulation_coverage',arguments:{deck:{name:'fixture',cards:[{card_id:'me06-014',quantity:3},{card_id:'mee-001',quantity:57}]}}});
  assert.equal(JSON.parse(coverage.result.content[0].text).covered,60);
  const deck={name:'Meowscarada V5A',cards:[["me06-012",4],["me06-013",2],["me06-014",3],["me02.5-046",2],["sv06-053",2],["sv06-095",2],["me02.5-016",1],["me02.5-142",1],["me03-062",1],["me02.5-039",1],["me02.5-192",4],["me02.5-183",2],["me02-087",2],["sv10.5w-084",2],["me02.5-184",4],["30th-126",3],["30th-128",4],["me01-125",3],["me02.5-196",2],["me02.5-181",1],["me03-109",1],["me01-127",3],["me03-086",4],["mee-001",3],["mee-015",2],["sv05-162",1]].map(([card_id,quantity])=>({card_id,quantity}))};
  const simArgs={opponent_id:'dragapult-ex',games:2,seed:712601,first_pair:4,pilot:'greedy'};
  const sim=await call('tools/call',{name:'simulate_battles',arguments:{deck,...simArgs}});
  assert.ok(!sim.result.isError,JSON.stringify(sim.result));const output=sim.result.content[0].text;
  assert.match(output,/MEOWSCARADA TELEMETRY/);assert.match(output,/"firstBullet"/);assert.match(output,/Seed pairs: first=4, next=5/);
  const cmp=await call('tools/call',{name:'compare_decks',arguments:{a:deck,b:{...deck,name:'Identical control'},...simArgs}});
  assert.ok(!cmp.result.isError,JSON.stringify(cmp.result));assert.equal(cmp.result.content[0].text.split('MEOWSCARADA TELEMETRY').length,3);
  const weighted=await call('tools/call',{name:'compare_meta',arguments:{a:deck,b:{...deck,name:'Identical control'},opponent_ids:['dragapult-ex'],games_per_opponent:2,seed:17}});
  assert.ok(!weighted.result.isError,JSON.stringify(weighted.result));const wr=JSON.parse(weighted.result.content[0].text);
  assert.equal(wr.complete,true);assert.equal(wr.weighted.delta,0);assert.equal(wr.weighted.testedMetaShare,0.0986);assert.equal(wr.weighted.interval,null);
  const started=await call('tools/call',{name:'start_optimization',arguments:{baseline:deck,ranges:[{card_id:'me06-013',min:3,max:3},{card_id:'mee-001',min:2,max:2}],candidates:1,finalists:1,opponent_ids:['dragapult-ex'],screen_games:2,validation_games:2,seed:19,validation_seed:20,validation_pilot:'greedy'}});
  assert.ok(!started.result.isError,JSON.stringify(started.result));
  const job=JSON.parse(started.result.content[0].text);assert.equal(job.generated,1);
  let done;
  for(let i=0;i<120;i++){
    const status=await call('tools/call',{name:'optimization_status',arguments:{job_id:job.id}});
    assert.ok(!status.result.isError,JSON.stringify(status.result));done=JSON.parse(status.result.content[0].text);
    if(done.state!=='running')break;
    await new Promise(r=>setTimeout(r,250));
  }
  assert.equal(done.state,'completed',JSON.stringify(done));assert.equal(done.games,8);assert.equal(done.validation.length,1);
  assert.equal(done.checkpointEnabled,true);
  // Cancel a real second job, restart the server, then resume the same job ID.
  const resumable=await call('tools/call',{name:'start_optimization',arguments:{baseline:deck,ranges:[{card_id:'me06-013',min:3,max:3},{card_id:'mee-001',min:2,max:2}],candidates:1,finalists:1,opponent_ids:['dragapult-ex','mega-rayquaza-ex'],screen_games:20,validation_games:2,seed:31,validation_seed:32,validation_pilot:'greedy'}});
  assert.ok(!resumable.result.isError,JSON.stringify(resumable.result));
  const rid=JSON.parse(resumable.result.content[0].text).id;
  const getStatus=async()=>{const s=await call('tools/call',{name:'optimization_status',arguments:{job_id:rid}});assert.ok(!s.result.isError,JSON.stringify(s.result));return JSON.parse(s.result.content[0].text);};
  // Wait for the first committed matchup, then interrupt. If the job is already
  // complete on a very fast runner, retain the completed status across restart.
  let before;
  for(let i=0;i<600;i++){
    before=await getStatus();if(before.games>=40||before.state!=='running')break;
    await new Promise(r=>setTimeout(r,20));
  }
  assert.ok(before.games>=40,JSON.stringify(before));
  const exited=once(child,'exit');child.kill('SIGKILL');await exited;
  child=launch();await ready();
  const recovered=await getStatus();assert.ok(recovered.games>=40);
  assert.ok(['interrupted','completed'].includes(recovered.state),JSON.stringify(recovered));
  if(recovered.state==='interrupted'){
    const resume=await call('tools/call',{name:'resume_optimization',arguments:{job_id:rid}});
    assert.ok(!resume.result.isError,JSON.stringify(resume.result));
    assert.equal(JSON.parse(resume.result.content[0].text).id,rid);
  }
  let final;
  for(let i=0;i<600;i++){final=await getStatus();if(final.state!=='running')break;await new Promise(r=>setTimeout(r,100));}
  assert.equal(final.state,'completed',JSON.stringify(final));assert.equal(final.games,88);assert.equal(final.validation.length,1);
  console.log('MCP smoke checks passed, including checkpoint restart/recovery');
}finally{if(child.exitCode===null&&child.signalCode===null){const exited=once(child,'exit');child.kill();await exited;}rmSync(dir,{recursive:true,force:true});}
