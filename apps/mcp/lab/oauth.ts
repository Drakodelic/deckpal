/** Single-owner OAuth adapter for the read-only Competitive Lab.
 * Not a general-purpose identity provider. No refresh tokens or public signup.
 * Prefer a maintained identity provider for multi-user deployments.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual, hkdfSync } from 'node:crypto';
import express, { type Express, type Request, type Response, type NextFunction } from 'express';
const CALLBACK='https://chatgpt.com/connector_platform_oauth_redirect';
const SCOPE='lab:read';
const TTL=8*60*60;
const b64=(x:Buffer)=>x.toString('base64url');
const random=()=>b64(randomBytes(32));
const sha=(v:string)=>b64(createHash('sha256').update(v).digest());
const str=(x:unknown)=>typeof x==='string'?x:'';
const eq=(a:string,b:string)=>{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);};
const esc=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
type Grant={client:string;redirect:string;challenge:string;state:string;resource:string;expires:number};
export function mountLabOAuth(app:Express, origin:string, password:string|undefined, signingSecret:string|undefined) {
  const u=new URL(origin);
  if(u.origin!==origin||u.protocol!=='https:'&&!(u.protocol==='http:'&&u.hostname==='127.0.0.1')) throw Error('LAB_PUBLIC_ORIGIN must be an exact HTTPS origin');
  const resource=origin+'/mcp';
  const enabled=Boolean(password && Buffer.byteLength(password)>=32 && Buffer.byteLength(password)<=256 && signingSecret && Buffer.byteLength(signingSecret)>=32);
  const key=enabled?Buffer.from(hkdfSync('sha256',Buffer.from(signingSecret!),Buffer.from(origin),Buffer.from('competitive-lab/oauth/v1'),32)):randomBytes(32);
  const mac=(s:string)=>b64(createHmac('sha256',key).update(s).digest());
  const sign=(v:object)=>{const body=b64(Buffer.from(JSON.stringify(v)));return body+'.'+mac(body);};
  function read(token:string):Record<string,unknown>|null {
    if(token.length>4096)return null;
    const [body,sig,...rest]=token.split('.');
    if(!body||!sig||rest.length||!eq(mac(body),sig))return null;
    try{const v=JSON.parse(Buffer.from(body,'base64url').toString('utf8'));return v&&typeof v==='object'&&!Array.isArray(v)?v:null;}catch{return null;}
  }
  const clientOk=(id:string)=>{const v=read(id);return v?.kind==='client'&&v.iss===origin&&v.redirect===CALLBACK;};
  const accessOk=(t:string)=>{const v=read(t);return enabled&&v?.kind==='access'&&v.iss===origin&&v.aud===resource&&v.scope===SCOPE&&typeof v.exp==='number'&&v.exp>Math.floor(Date.now()/1000)&&typeof v.client==='string'&&clientOk(v.client);};
  const pending=new Map<string,Grant>(),codes=new Map<string,Grant>();
  function clean(m:Map<string,Grant>){for(const [k,v] of m)if(v.expires<=Date.now())m.delete(k);}
  let attempts=0,reset=0;
  function admission(res:Response, limit=120) {
    if(Date.now()>=reset){attempts=0;reset=Date.now()+60000;}
    if(++attempts>limit){res.set('Retry-After','60').status(429).json({error:'temporarily_unavailable'});return false;}return true;
  }
  let bad=0,badReset=0;
  function loginAllowed(){if(Date.now()>=badReset){bad=0;badReset=Date.now()+60000;}return bad<10;}
  function available(res:Response){res.set('Cache-Control','no-store');if(!enabled){res.status(503).json({error:'temporarily_unavailable',error_description:'Owner must configure LAB_OWNER_PASSWORD.'});return false;}return true;}
  function error(res:Response,name:string,status=400){res.status(status).json({error:name});}
  function grantOf(q:Record<string,unknown>):Grant|null {
    const client=str(q.client_id),redirect=str(q.redirect_uri),challenge=str(q.code_challenge),state=str(q.state);
    const scope=str(q.scope),requested=str(q.resource);
    if(!clientOk(client)||redirect!==CALLBACK||q.response_type!=='code'||q.code_challenge_method!=='S256'||!/^[-_A-Za-z0-9]{43}$/.test(challenge)||state.length>2048||requested!==resource||(scope&&scope!==SCOPE))return null;
    return {client,redirect,challenge,state,resource,expires:Date.now()+5*60*1000};
  }
  app.get(['/.well-known/oauth-protected-resource','/.well-known/oauth-protected-resource/mcp'],(_req,res)=>res.json({resource,authorization_servers:[origin],scopes_supported:[SCOPE],bearer_methods_supported:['header']}));
  app.get('/.well-known/oauth-authorization-server',(_req,res)=>res.json({issuer:origin,authorization_endpoint:origin+'/authorize',token_endpoint:origin+'/token',registration_endpoint:origin+'/register',response_types_supported:['code'],grant_types_supported:['authorization_code'],code_challenge_methods_supported:['S256'],token_endpoint_auth_methods_supported:['none'],scopes_supported:[SCOPE],authorization_response_iss_parameter_supported:true}));
  app.post('/register',express.json({limit:'8kb'}),(req,res)=>{
    if(!available(res)||!admission(res))return;
    const b=req.body??{};
    if(!Array.isArray(b.redirect_uris)||b.redirect_uris.length!==1||b.redirect_uris[0]!==CALLBACK||b.token_endpoint_auth_method&&b.token_endpoint_auth_method!=='none'){error(res,'invalid_client_metadata');return;}
    const client_id=sign({kind:'client',iss:origin,redirect:CALLBACK,id:random()});
    res.status(201).json({client_id,client_name:'ChatGPT',redirect_uris:[CALLBACK],token_endpoint_auth_method:'none',grant_types:['authorization_code'],response_types:['code'],scope:SCOPE});
  });
  app.get('/authorize',(req,res)=>{
    if(!available(res)||!admission(res))return;
    const g=grantOf(req.query as Record<string,unknown>);
    if(!g){error(res,'invalid_request');return;}
    clean(pending);if(pending.size>=1000){error(res,'temporarily_unavailable',503);return;}
    const nonce=random();pending.set(sha(nonce),g);
    res.set({'Content-Security-Policy':"default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; style-src 'unsafe-inline'",'Referrer-Policy':'same-origin','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY'});
    res.type('html').send('<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Competitive Lab</title><body style="font:18px system-ui;max-width:440px;margin:60px auto;padding:20px"><h1>Pokémon Competitive Lab</h1><p>Autorizar a ChatGPT a consultar el meta y ejecutar simulaciones. No modifica tu colección ni tus mazos.</p><form method="post" action="/authorize"><input type="hidden" name="nonce" value="'+esc(nonce)+'"><label>Contraseña de acceso del propietario<br><input name="password" type="password" required autocomplete="current-password" maxlength="256" style="width:100%;padding:8px"></label><p><button type="submit">Autorizar conexión</button></p></form></body></html>');
  });
  app.post('/authorize',express.urlencoded({extended:false,limit:'4kb'}),(req,res)=>{
    if(!available(res)||!admission(res))return;
    if(req.get('origin')!==origin){res.status(403).json({error:'invalid_request',error_description:'Authorization form origin rejected. Restart the connection in a new tab.'});return;}
    if(!loginAllowed()){error(res,'temporarily_unavailable',429);return;}
    const n=sha(str(req.body?.nonce));const g=pending.get(n);pending.delete(n);
    if(!g||g.expires<=Date.now()){res.status(400).json({error:'invalid_request',error_description:'Authorization form expired or already used. Restart the connection.'});return;}
    if(!eq(sha(str(req.body?.password)),sha(password!))){bad++;error(res,'access_denied',403);return;}
    clean(codes);if(codes.size>=1000){error(res,'temporarily_unavailable',503);return;}
    const code=random();codes.set(sha(code),{...g,expires:Date.now()+120000});
    const dest=new URL(g.redirect);dest.searchParams.set('code',code);dest.searchParams.set('iss',origin);if(g.state)dest.searchParams.set('state',g.state);
    // End the form POST on our own origin. Chromium can block a cross-origin
    // redirect in a form submission even if the server returned a valid code.
    // Navigate from a new document instead, preserving the tight form CSP.
    const scriptNonce=random();
    res.set({
      'Content-Security-Policy':"default-src 'none'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'; style-src 'unsafe-inline'; script-src 'nonce-"+scriptNonce+"'",
      'Referrer-Policy':'no-referrer','Cache-Control':'no-store',
      'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
    }).status(200).type('html').send(
      '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Autorización correcta</title><body style="font:18px system-ui;max-width:440px;margin:60px auto;padding:20px"><h1>Autorización correcta</h1><p>Tu contraseña fue validada. Estamos regresando a ChatGPT para completar la conexión.</p><p><a id="continue" rel="noreferrer" href="'+esc(dest.href)+'">Continuar a ChatGPT</a></p><script nonce="'+scriptNonce+'">setTimeout(function(){location.replace(document.getElementById("continue").href)},700)</script></body></html>'
    );
  });
  app.post('/token',express.urlencoded({extended:false,limit:'8kb'}),(req,res)=>{
    if(!available(res)||!admission(res))return;
    const b=req.body??{};
    if(b.grant_type!=='authorization_code'){error(res,'unsupported_grant_type');return;}
    const client=str(b.client_id),verifier=str(b.code_verifier);
    if(!clientOk(client)){error(res,'invalid_client',401);return;}
    const k=sha(str(b.code)),g=codes.get(k);codes.delete(k);
    if(!g||g.expires<=Date.now()||g.client!==client||g.redirect!==b.redirect_uri||g.resource!==b.resource||!/^[-._~A-Za-z0-9]{43,128}$/.test(verifier)||!eq(sha(verifier),g.challenge)){error(res,'invalid_grant');return;}
    res.set('Pragma','no-cache').json({access_token:sign({kind:'access',iss:origin,aud:resource,scope:SCOPE,client,exp:Math.floor(Date.now()/1000)+TTL,jti:random()}),token_type:'Bearer',expires_in:TTL,scope:SCOPE});
  });
  return (req:Request,res:Response,next:NextFunction)=>{
    const a=req.get('authorization')??'';
    if(a.startsWith('Bearer ')&&accessOk(a.slice(7))){next();return;}
    res.set('WWW-Authenticate','Bearer resource_metadata="'+origin+'/.well-known/oauth-protected-resource/mcp", scope="'+SCOPE+'"').set('Cache-Control','no-store').status(401).end();
  };
}
