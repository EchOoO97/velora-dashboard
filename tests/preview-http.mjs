import assert from 'node:assert/strict';
import {validatePublicText} from '../scripts/build-static.mjs';

// Read-only deployment acceptance. No Supabase auth, cookies, card links, or customer operations.
const expectedHost='velora-dashboard-git-velora-backend-dashboard-i-abf403-echooo97.vercel.app';
const base=new URL(process.env.VELORA_PREVIEW_URL||'https://'+expectedHost);
assert.equal(base.protocol,'https:');assert.equal(base.hostname,expectedHost);
assert.equal(base.username,'');assert.equal(base.password,'');assert.equal(base.port,'');
const checks=[];
async function request(file){
 let url=new URL(file,base);
 for(let redirects=0;redirects<3;redirects++){
  const response=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(15000),headers:{'Cache-Control':'no-cache'}});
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
function privacy(response,file){
 assert.equal(response.headers.get('referrer-policy'),'no-referrer',file+' referrer policy');
 assert.equal(response.headers.get('x-content-type-options'),'nosniff',file+' MIME sniffing');
 assert.equal(response.headers.get('x-frame-options'),'DENY',file+' framing');
 assert.match(response.headers.get('cache-control')||'',/no-store/i,file+' cache policy');
 const csp=response.headers.get('content-security-policy')||'';
 assert.ok(csp.includes("frame-ancestors 'none'"),file+' CSP frame restriction');
}
for(const file of ['/','/index.html','/card.html','/register.html','/velora-cashier-pos.html']){
 const r=await request(file);assert.equal(r.status,200,file+' HTTP status');privacy(r,file);
 assert.match(r.headers.get('content-type')||'',/text\/html/);
 if(file==='/'||file==='/index.html'){
  const body=await r.text();assert.ok(body.includes('assets/platform-admin.js'),'platform asset reference');
  const csp=r.headers.get('content-security-policy');assert.ok(csp.includes("script-src-attr 'none'"));
  assert.ok(!csp.split(';').find(d=>d.trim().startsWith('script-src ')).includes('unsafe-inline'));
 }
 checks.push(file+' serves the expected privacy headers');
}
for(const file of ['/assets/platform-admin.js','/assets/platform-admin.css']){
 const r=await request(file);assert.equal(r.status,200,file+' HTTP status');
 const type=r.headers.get('content-type')||'';assert.match(type,file.endsWith('.js')?/javascript/:/text\/css/);
 validatePublicText(file,await r.text());checks.push(file+' available without detected server credential patterns');
}
for(const file of ['/wallet/google-wallet-issuer.mjs','/tests/platform-admin.mock.js','/docs/release-candidate-checklist.md']){
 const r=await request(file);assert.equal(r.status,404,file+' must not be part of the deployed site');checks.push(file+' excluded from deployment');
}
console.log('PASS preview read-only HTTP: '+checks.length+' checks; '+checks.join('; '));
console.log('This does not validate a signed-in session, the real Supabase SDK, or authenticated API operations.');
