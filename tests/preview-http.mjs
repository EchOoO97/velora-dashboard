import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

// Read-only test of an explicitly selected Vercel PREVIEW URL.
// Never sends credentials, cookies, customer QR tokens, POST requests or mutations.
const PROD='tmxdujzbhbygywxccoye';
const PROD_SITE='velora-dashboard-nine.vercel.app';
export function previewOrigin(value){
 if(typeof value!=='string'||value.length>240)throw Error('Explicit VELORA_PREVIEW_URL required');
 let url;try{url=new URL(value)}catch{throw Error('Invalid Vercel preview URL')}
 if(url.protocol!=='https:'||url.username||url.password||url.port||url.pathname!=='/'||
    url.search||url.hash||value!==url.origin&&value!==url.origin+'/')
    throw Error('Preview must be a canonical HTTPS origin without credentials or paths');
 const host=url.hostname;
 if(!/^velora-dashboard-[a-z0-9-]+-echooo97\.vercel\.app$/.test(host)||host===PROD_SITE)
    throw Error('Only an explicit Velora Vercel preview deployment is accepted');
 return url.origin;
}
function policy(header){
 const result={};for(const text of (header||'').split(';')){
  const [name,...values]=text.trim().split(/\s+/);
  if(!name)continue;
  if(Object.hasOwn(result,name))throw Error('Duplicate CSP directive: '+name);
  result[name]=values;
 }
 return result;
}
function safeHeaders(response,page){
 assert.equal(response.headers.get('referrer-policy'),'no-referrer',page+' referrer policy');
 assert.equal(response.headers.get('x-content-type-options'),'nosniff',page+' content sniffing');
 assert.equal(response.headers.get('x-frame-options'),'DENY',page+' framing');
 assert.match(response.headers.get('cache-control')||'',/no-store/i,page+' caching');
}
async function boundedResponseText(response,page,maxBytes=1024*1024){
 const declared=response.headers.get('content-length');
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>maxBytes))
  throw Error(page+' response exceeds size limit');
 if(!response.body||typeof response.body.getReader!=='function')throw Error(page+' missing response stream');
 const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
 let total=0,text='';
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   assert.ok(value instanceof Uint8Array,page+' invalid response chunk');
   total+=value.byteLength;
   if(total>maxBytes)throw Error(page+' response exceeds size limit');
   text+=decoder.decode(value,{stream:true});
  }
  return text+decoder.decode();
 }finally{
  if(total>maxBytes)try{await reader.cancel();}catch(_){}
  reader.releaseLock();
 }
}
async function read(base,page,fetcher){
 const url=new URL(page,base);
 const response=await fetcher(url,{method:'GET',headers:{'Cache-Control':'no-cache',Accept:'text/html,application/json'},
  credentials:'omit',redirect:'manual',referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(15000)});
 assert.equal(response.url||url.href,url.href,'unexpected remote redirect/URL');
 assert.equal(response.status,200,page+' must return HTTP 200 without a redirect');
 safeHeaders(response,page);
 const payload=await boundedResponseText(response,page);
 assert.ok(!payload.includes(PROD),page+' must not contain production project reference');
 assert.doesNotMatch(payload,/sb_secret_[A-Za-z0-9_-]{25,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  page+' may not contain service credentials');
 return {payload,csp:policy(response.headers.get('content-security-policy')),response};
}
export async function inspectPreview(origin,fetcher=fetch){
 const base=previewOrigin(origin);
 const manifest=(await read(base,'/velora-deployment.json',fetcher)).payload;
 let config;try{config=JSON.parse(manifest)}catch{throw Error('Malformed deployment manifest')}
 assert.deepEqual(Object.keys(config).sort(),
  ['schemaVersion','mode','configured','projectRef','supabaseOrigin','appOrigin','e2e','ownerInvitationsEnabled'].sort());
 assert.equal(config.schemaVersion,1);
 assert.ok(['blocked','staging'].includes(config.mode),'Never test production with this preview tool');
 assert.equal(config.ownerInvitationsEnabled,false,'Preview must not allow owner invitations');
 if(config.mode==='blocked'){
  assert.equal(config.configured,false);assert.equal(config.projectRef,null);
  assert.equal(config.supabaseOrigin,null);assert.equal(config.e2e,false);
 }else{
  assert.equal(config.configured,true);
  assert.match(config.projectRef,/^[a-z0-9]{20}$/);assert.notEqual(config.projectRef,PROD);
  assert.equal(config.supabaseOrigin,'https://'+config.projectRef+'.supabase.co');
  if(config.e2e)assert.equal(config.appOrigin,base,'E2E frontend origin mismatch');
 }
 const root=await read(base,'/',fetcher);
 const marketing=await read(base,'/velora-home.html',fetcher);
 assert.equal(root.payload,marketing.payload,'root must serve the current public marketing site');
 assert.match(root.payload,/id="designForm"/,'marketing must contain the Points/Stamps designer');
 assert.match(root.payload,/QR تجريبي غير قابل للمسح/,'demo QR must not claim to work');
 assert.ok(root.payload.includes('velora-home.js'),'marketing script missing');
 const csp=root.csp;
 assert.deepEqual(csp['connect-src'],["'none'"],'marketing must have no runtime backend network access');
 assert.deepEqual(csp['script-src'],["'self'"],'marketing scripts restricted to own origin');
 assert.deepEqual(csp['form-action'],["'none'"],'marketing must not submit forms');
 assert.deepEqual(csp['frame-ancestors'],["'none'"],'marketing must not be framed');
 const paths=['/index.html','/store-dashboard.html','/velora-cashier-pos.html','/register.html','/card.html'];
 for(const p of paths){
  const page=await read(base,p,fetcher);
  if(config.mode==='blocked'){
   assert.match(page.payload,/data-velora-deployment="blocked"/,p+' blocked preview must be inert');
   assert.doesNotMatch(page.payload,/<(?:script|form|iframe|img)\b/i,p+' blocked page must not load operational scripts');
   assert.deepEqual(page.csp['script-src'],["'none'"],p+' operational script disallowed in blocked mode');
   assert.deepEqual(page.csp['connect-src'],["'none'"],p+' API access disallowed in blocked mode');
  }else{
   assert.ok(!page.payload.includes('data-velora-deployment="blocked"'),p+' staging must not be a fake operational page');
   assert.ok(page.payload.includes(config.projectRef),p+' staging backend settings absent');
  }
 }
 const admin=await read(base,'/index.html',fetcher);
 assert.notDeepEqual(admin.csp,root.csp,'superadmin and marketing must have different CSP');
 // Source-code and test files must not be exposed on the public website.
 for(const pathName of ['/wallet/google-wallet-issuer.mjs','/backend/sql/01_tables.sql','/tests/cashier-fixture.js']){
  const url=new URL(pathName,base);
  const result=await fetcher(url,{method:'GET',credentials:'omit',redirect:'manual',cache:'no-store',
   signal:AbortSignal.timeout(15000)});
  assert.equal(result.status,404,pathName+' must never be published');
 }
 return {mode:config.mode,origin:base,passed:paths.length+7,scope:'read-only published HTML, headers and availability; no authenticated acceptance'};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const report=await inspectPreview(process.env.VELORA_PREVIEW_URL||'');
 console.log('PASS safe Velora preview HTTP checks: '+JSON.stringify(report));
}
