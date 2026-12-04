import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
const port=3716, origin='http://127.0.0.1:'+port, resource=origin+'/mcp';
const password=randomBytes(32).toString('base64url'), key=randomBytes(32).toString('base64url');
const child=spawn(process.execPath,['--import','tsx','apps/mcp/lab/server.ts'],{env:{...process.env,LAB_ACCESS_TOKEN:key,LAB_OWNER_PASSWORD:password,LAB_PUBLIC_ORIGIN:origin,LAB_ALLOWED_HOSTS:'127.0.0.1,localhost',PORT:String(port),LAB_BIND_HOST:'127.0.0.1'},stdio:'inherit'});
const post=(path,body,headers={})=>fetch(origin+path,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded',...headers},body:new URLSearchParams(body),redirect:'manual'});
try{
 for(let i=0;i<80;i++){try{if((await fetch(origin+'/health')).ok)break;}catch{}if(i===79)throw Error('startup failed');await new Promise(r=>setTimeout(r,250));}
 const m=await(await fetch(origin+'/.well-known/oauth-authorization-server')).json();
 assert.equal(m.issuer,origin);assert.deepEqual(m.code_challenge_methods_supported,['S256']);
 const p=await(await fetch(origin+'/.well-known/oauth-protected-resource/mcp')).json();assert.equal(p.resource,resource);
 const challengeResponse=await fetch(resource,{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
 assert.equal(challengeResponse.status,401);assert.ok(challengeResponse.headers.get('www-authenticate').includes('resource_metadata'));
 const register=async redirect=>fetch(origin+'/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({redirect_uris:[redirect],token_endpoint_auth_method:'none'})});
 assert.equal((await register('https://example.com/callback')).status,400);
 const redirect_uri='https://chatgpt.com/connector_platform_oauth_redirect';
 const rr=await register(redirect_uri);assert.equal(rr.status,201);
 const {client_id}=await rr.json();
 const code_verifier=randomBytes(32).toString('base64url'),code_challenge=createHash('sha256').update(code_verifier).digest('base64url');
 const q={client_id,redirect_uri,resource,response_type:'code',code_challenge,code_challenge_method:'S256',scope:'lab:read',state:'test-state'};
 const authorize=async()=>{const page=await fetch(origin+'/authorize?'+new URLSearchParams(q));assert.equal(page.status,200);assert.equal(page.headers.get('referrer-policy'),'same-origin');const html=await page.text();return html.match(/name="nonce" value="([^"]+)"/)[1];};
 assert.equal((await post('/authorize',{nonce:await authorize(),password},{origin:'https://example.com'})).status,403);
 assert.equal((await post('/authorize',{nonce:await authorize(),password:'wrong'},{origin})).status,403);
 const ar=await post('/authorize',{nonce:await authorize(),password},{origin});assert.equal(ar.status,200);
 const success=await ar.text();assert.ok(success.includes('Autorización correcta'));
 assert.ok(ar.headers.get('content-security-policy').includes("form-action 'none'"));
 const href=success.match(/id="continue" rel="noreferrer" href="([^"]+)"/)[1].replaceAll('&amp;','&');
 const u=new URL(href);assert.equal(u.origin,'https://chatgpt.com');assert.equal(u.searchParams.get('iss'),origin);assert.equal(u.searchParams.get('state'),'test-state');
 const body={client_id,redirect_uri,resource,grant_type:'authorization_code',code:u.searchParams.get('code'),code_verifier};
 const tr=await post('/token',body);assert.equal(tr.status,200);const {access_token,expires_in}=await tr.json();assert.ok(expires_in>0);
 assert.equal((await post('/token',body)).status,400);
 const mcp=async token=>fetch(resource,{method:'POST',headers:{'content-type':'application/json','accept':'application/json, text/event-stream',authorization:'Bearer '+token},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})});
 assert.equal((await mcp(key)).status,401);assert.equal((await mcp(access_token+'x')).status,401);
 const mr=await mcp(access_token);assert.equal(mr.status,200);const wire=await mr.text();
 const result=JSON.parse(wire.startsWith('{')?wire:wire.split(/\r?\n/).find(l=>l.startsWith('data:')).slice(5));
 assert.equal(result.result.tools.length,10);
 for(const tool of result.result.tools){assert.ok(tool.title);assert.deepEqual(tool._meta.securitySchemes,[{type:'oauth2',scopes:['lab:read']}]);assert.equal(tool.inputSchema.type,'object');}
 assert.ok(result.result.tools.some(t=>t.name==='simulate_battles'));
 console.log('OAuth discovery, redirect allowlist, login, PKCE, one-time code and token gate passed');
}finally{child.kill();}
