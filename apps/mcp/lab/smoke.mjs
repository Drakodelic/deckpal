import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
const secret='test-only-credential-not-for-production-123456';
const port=3715;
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
  assert.equal(list.result.tools.length,4);
  const meta=await call('tools/call',{name:'get_meta_snapshot',arguments:{}});
  assert.ok(meta.result.content[0].text.includes('asOf'));
  const coverage=await call('tools/call',{name:'check_simulation_coverage',arguments:{deck:{name:'fixture',cards:[{card_id:'me06-014',quantity:3},{card_id:'mee-001',quantity:57}]}}});
  assert.equal(JSON.parse(coverage.result.content[0].text).covered,60);
  console.log('MCP smoke checks passed');
}finally{child.kill();}
