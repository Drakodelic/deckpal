import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash,randomBytes } from 'node:crypto';
import { chromium } from 'playwright';
const port=3717,origin='http://127.0.0.1:'+port,resource=origin+'/mcp',redirect_uri='https://chatgpt.com/connector_platform_oauth_redirect';
const password=randomBytes(32).toString('base64url'),key=randomBytes(32).toString('base64url');
const child=spawn(process.execPath,['--import','tsx','apps/mcp/lab/server.ts'],{env:{...process.env,LAB_ACCESS_TOKEN:key,LAB_OWNER_PASSWORD:password,LAB_PUBLIC_ORIGIN:origin,LAB_ALLOWED_HOSTS:'127.0.0.1,localhost',PORT:String(port),LAB_BIND_HOST:'127.0.0.1'},stdio:'inherit'});
let browser;
try{
 for(let i=0;i<80;i++){try{if((await fetch(origin+'/health')).ok)break;}catch{}if(i===79)throw Error('startup failed');await new Promise(r=>setTimeout(r,250));}
 const rr=await fetch(origin+'/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({redirect_uris:[redirect_uri],token_endpoint_auth_method:'none'})});assert.equal(rr.status,201);
 const {client_id}=await rr.json(), code_verifier=randomBytes(32).toString('base64url'),code_challenge=createHash('sha256').update(code_verifier).digest('base64url');
 const q={client_id,redirect_uri,resource,response_type:'code',code_challenge,code_challenge_method:'S256',scope:'lab:read',state:'browser-test'};
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage();
 // Intercept only the final trusted callback: no actual request to ChatGPT or production credentials.
 await page.route(redirect_uri+'?**',route=>route.fulfill({status:200,contentType:'text/html',body:'<h1>Mock callback received</h1>'}));
 await page.goto(origin+'/authorize?'+new URLSearchParams(q));
 await page.locator('input[name=password]').fill(password);
 await page.getByRole('button',{name:'Autorizar conexión'}).click();
 await page.waitForURL(redirect_uri+'?**',{timeout:15000});
 const u=new URL(page.url());assert.equal(u.searchParams.get('state'),'browser-test');
 const code=u.searchParams.get('code');assert.ok(code);
 assert.equal(await page.locator('h1').textContent(),'Mock callback received');
 const tr=await fetch(origin+'/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id,redirect_uri,resource,grant_type:'authorization_code',code,code_verifier})});
 assert.equal(tr.status,200);
 const {access_token}=await tr.json();
 const mr=await fetch(resource,{method:'POST',headers:{'content-type':'application/json',accept:'application/json, text/event-stream',authorization:'Bearer '+access_token},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})});
 assert.equal(mr.status,200);assert.ok((await mr.text()).includes('get_meta_snapshot'));
 console.log('Chromium form, cross-origin callback, token exchange and tool discovery passed');
}finally{await browser?.close();child.kill();}
