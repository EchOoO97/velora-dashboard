import assert from 'node:assert/strict';
import {PUBLIC_FILES,validatePublicText} from '../scripts/build-static.mjs';

// Read-only deployment acceptance. No Supabase auth, cookies, card links, or customer operations.
const expectedHost='velora-dashboard-git-velora-backend-dashboard-i-abf403-echooo97.vercel.app';
const base=new URL(process.env.VELORA_PREVIEW_URL||'https://'+expectedHost);
assert.equal(base.protocol,'https:');assert.equal(base.hostname,expectedHost);
assert.equal(base.username,'');assert.equal(base.password,'');assert.equal(base.port,'');
assert.equal(base.pathname,'/');assert.equal(base.search,'');assert.equal(base.hash,'');
const productionRef='tmxdujzbhbygywxccoye';
const checks=[];
async function request(file){
 let url=new URL(file,base);
 for(let redirects=0;redirects<3;redirects++){
  const response=await fetch(url,{method:'GET',credentials:'omit',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(15000),headers:{'Cache-Control':'no-cache'}});
  if(response.status===401||response.status===403)throw Error('Preview access is protected; authenticated acceptance is still required');
  if(response.status>=300&&response.status<400){
   const location=response.headers.get('location');if(!location)throw Error('Redirect without location for '+file);
   const target=new URL(location,url);
   // Permit only the same-origin root/index canonicalization. Never follow authentication or external redirects.
   if(['/','/index.html'].includes(file)&&target.origin===base.origin&&['/','/index.html'].includes(target.pathname)&&!target.search&&!target.hash&&!target.username&&!target.password){url=target;continue;}
   throw Error('Preview access redirected to '+target.origin+target.pathname+' (HTTP '+response.status+'); no authentication bypass attempted');
  }
  return response;
 }
 throw Error('Preview canonical redirect loop for '+file);
}
function privacy(response,file,{html=true}={}){
 assert.equal(response.headers.get('referrer-policy'),'no-referrer',file+' referrer policy');
 assert.equal(response.headers.get('x-content-type-options'),'nosniff',file+' MIME sniffing');
 assert.equal(response.headers.get('x-frame-options'),'DENY',file+' framing');
 assert.match(response.headers.get('cache-control')||'',/no-store/i,file+' cache policy');
 const csp=response.headers.get('content-security-policy')||'';
 if(html)assert.ok(csp.includes("frame-ancestors 'none'"),file+' CSP frame restriction');
}
async function bodyText(response,file){
 const body=await response.text();assert.ok(Buffer.byteLength(body)<=1024*1024,file+' response size');
 validatePublicText(file,body);return body;
}
function exactPolicy(csp,expected,file){
 const policy={};
 for(const directive of csp.split(';')){
  const tokens=directive.trim().split(/\s+/);if(!tokens[0])continue;
  const name=tokens.shift();assert.ok(!Object.hasOwn(policy,name),file+' duplicate CSP directive');policy[name]=tokens;
 }
 assert.deepEqual(Object.keys(policy).sort(),Object.keys(expected).sort(),file+' CSP directive allowlist');
 for(const [name,sources] of Object.entries(expected))assert.deepEqual(policy[name],sources,file+' exact '+name+' policy');
}
const manifestResponse=await request('/velora-deployment.json');
assert.equal(manifestResponse.status,200,'deployment manifest HTTP status');
privacy(manifestResponse,'/velora-deployment.json',{html:false});
assert.match(manifestResponse.headers.get('content-type')||'',/application\/json/);
const manifest=JSON.parse(await bodyText(manifestResponse,'/velora-deployment.json'));
assert.deepEqual(Object.keys(manifest).sort(),['schemaVersion','mode','configured','projectRef','supabaseOrigin','appOrigin','e2e','ownerInvitationsEnabled'].sort(),'manifest public field allowlist');
assert.equal(manifest.schemaVersion,1);
assert.ok(['blocked','staging'].includes(manifest.mode),'Preview must not publish a production artifact');
assert.equal(manifest.ownerInvitationsEnabled,false,'Preview invitations remain disabled');
assert.equal(typeof manifest.e2e,'boolean');
if(manifest.mode==='blocked'){
 assert.equal(manifest.configured,false);assert.equal(manifest.projectRef,null);assert.equal(manifest.supabaseOrigin,null);assert.equal(manifest.appOrigin,null);assert.equal(manifest.e2e,false);
}else{
 assert.equal(manifest.configured,true);assert.match(manifest.projectRef,/^[a-z0-9]{20}$/);assert.notEqual(manifest.projectRef,productionRef);
 assert.equal(manifest.supabaseOrigin,'https://'+manifest.projectRef+'.supabase.co');
 if(manifest.appOrigin!==null){
  const app=new URL(manifest.appOrigin);assert.equal(app.origin,manifest.appOrigin);assert.equal(app.protocol,'https:');assert.equal(app.username,'');assert.equal(app.password,'');assert.equal(app.port,'');
  assert.notEqual(app.origin,'https://velora-dashboard-nine.vercel.app');
 }
 if(manifest.e2e)assert.equal(manifest.appOrigin,base.origin,'E2E Preview must declare the verified frontend origin');
}
checks.push('public manifest identifies a safe '+manifest.mode+' Preview');
let rootPolicy;
for(const file of ['/',...PUBLIC_FILES.filter(name=>name.endsWith('.html')).map(name=>'/'+name)]){
 const r=await request(file);assert.equal(r.status,200,file+' HTTP status');privacy(r,file);
 assert.match(r.headers.get('content-type')||'',/text\/html/);
 const body=await bodyText(r,file);assert.ok(!body.includes(productionRef),'no production backend in '+file);
 const csp=r.headers.get('content-security-policy');assert.ok(!csp.includes(productionRef),'no production CSP in '+file);
 if(file==='/')rootPolicy=csp;
 if(file==='/index.html')assert.equal(csp,rootPolicy,'root and index have identical policy');
 if(manifest.mode==='blocked'){
  assert.ok(body.includes('data-velora-deployment="blocked"'),file+' setup marker');
  assert.doesNotMatch(body,/<(?:script|form|iframe|img)\b/i,file+' inert setup page');
  exactPolicy(csp,{'default-src':["'none'"],'script-src':["'none'"],'style-src':["'unsafe-inline'"],'connect-src':["'none'"],'base-uri':["'none'"],'object-src':["'none'"],'form-action':["'none'"],'frame-ancestors':["'none'"]},file);
 }else if(file==='/'||file==='/index.html'||file==='/owner-activate.html'){
  const platform=file!=='/owner-activate.html';
  if(platform)assert.ok(body.includes('assets/platform-admin.js'),'platform asset reference');
  exactPolicy(csp,{
   'default-src':["'none'"],'script-src':["'self'",'https://cdn.jsdelivr.net'],'script-src-attr':["'none'"],
   'style-src':platform?["'self'","'unsafe-inline'",'https://fonts.googleapis.com']:["'self'","'unsafe-inline'"],
   'font-src':platform?["'self'",'https://fonts.gstatic.com']:["'self'"],
   'img-src':platform?["'self'",'https:','data:']:["'self'",'data:'],
   'connect-src':platform?["'self'",manifest.supabaseOrigin,manifest.supabaseOrigin.replace('https:','wss:')]:["'self'",manifest.supabaseOrigin],
   'base-uri':["'none'"],'object-src':["'none'"],'form-action':["'self'"],'frame-ancestors':["'none'"]
  },file);
 }else{
  exactPolicy(csp,{'base-uri':["'self'"],'object-src':["'none'"],'frame-ancestors':["'none'"]},file);
 }
 checks.push(file+' serves the expected privacy headers');
}
for(const file of PUBLIC_FILES.filter(name=>!name.endsWith('.html')).map(name=>'/'+name)){
 const r=await request(file);
 if(manifest.mode==='blocked'){
  assert.equal(r.status,404,file+' absent from blocked deployment');checks.push(file+' excluded from blocked Preview');
 }else{
  assert.equal(r.status,200,file+' HTTP status');privacy(r,file,{html:false});
  const type=r.headers.get('content-type')||'';assert.match(type,file.endsWith('.js')?/javascript/:/text\/css/);
  const body=await bodyText(r,file);assert.ok(!body.includes(productionRef),'no production backend in '+file);
  checks.push(file+' available without detected server credential patterns');
 }
}
for(const file of ['/wallet/google-wallet-issuer.mjs','/tests/platform-admin.mock.js','/docs/release-candidate-checklist.md']){
 const r=await request(file);assert.equal(r.status,404,file+' must not be part of the deployed site');checks.push(file+' excluded from deployment');
}
console.log('PASS preview read-only HTTP: '+checks.length+' checks; '+checks.join('; '));
console.log('Mode: '+manifest.mode+'. This does not validate a signed-in session, the real Supabase SDK, or authenticated API operations.');
