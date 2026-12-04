import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
const secret='test-only-credential-not-for-production-123456';
const port=3717;
const base='http://127.0.0.1:'+port;
const child=spawn(process.execPath,['--import','tsx','apps/mcp/lab/server.ts'],{env:{...process.env,LAB_ACCESS_TOKEN:secret,LAB_ALLOWED_HOSTS:'127.0.0.1,localhost',PORT:String(port),LAB_BIND_HOST:'127.0.0.1'},stdio:'inherit'});
try{
  for(let i=0;i<80;i++){
    try{const r=await fetch(base+'/health');if(r.ok)break;}catch{}
    if(i===79)throw new Error('Lab server failed to start');
    await new Promise(r=>setTimeout(r,250));
  }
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
  const started=await call('tools/call',{name:'start_optimization',arguments:{baseline:deck,ranges:[{card_id:'me06-013',min:3,max:3},{card_id:'mee-001',min:2,max:2}],candidates:1,finalists:1,opponent_ids:['dragapult-ex'],screen_games:2,validation_games:2,seed:719,validation_seed:720,validation_pilot:'expert',validation_opponent_pilot:'greedy',pair_budget_seconds:600}});
  assert.ok(!started.result.isError,JSON.stringify(started.result));const job=JSON.parse(started.result.content[0].text);
  let done;
  for(let i=0;i<720;i++){
    const status=await call('tools/call',{name:'optimization_status',arguments:{job_id:job.id,candidate:'Candidate 1'}});
    assert.ok(!status.result.isError,JSON.stringify(status.result));done=JSON.parse(status.result.content[0].text);
    if(done.state!=='running')break;
    await new Promise(r=>setTimeout(r,1000));
  }
  assert.equal(done.state,'completed',JSON.stringify(done));assert.equal(done.games,8);assert.equal(done.validation.length,1);
  console.log('Expert pilot validation smoke passed',JSON.stringify(done.validation[0]));
}finally{child.kill();}
