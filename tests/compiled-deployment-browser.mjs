import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createServer} from 'node:http';
import {PUBLIC_FILES,BLOCKED_PUBLIC_FILES,buildStatic} from '../scripts/build-static.mjs';
import {PRODUCTION_PROJECT_REF,PRODUCTION_APP_ORIGIN,PRODUCTION_PUBLISHABLE_KEY} from '../scripts/deployment-config.mjs';
import {STAGING_ENV,STAGING_CONFIG} from './deployment-fixture.mjs';
import {runChromePage} from './chrome-driver.mjs';

const root=new URL('../',import.meta.url),read=name=>readFile(new URL(name,root),'utf8');
const preload=await read('tests/compiled-deployment.fixture.js'),adminMock=await read('tests/platform-admin.mock.js');
new Function(preload);new Function(adminMock);
const configuredPages=['index.html','store-dashboard.html','velora-cashier-pos.html','register.html','card.html','owner-activate.html'];
const privatePaths=['/wallet/google-wallet-issuer.mjs','/tests/platform-admin.mock.js','/docs/release-candidate-checklist.md','/.env'];
const mockScripts=new Set([
 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0',
 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
 'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js',
 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js'
]);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.ttf':'font/ttf','.txt':'text/plain; charset=utf-8'};
const temporary=await mkdtemp(path.join(tmpdir(),'velora-compiled-browser-'));

function headersFor(routes,pathname){
 const headers={};for(const rule of routes)if(rule.headers&&new RegExp(rule.src).test(pathname))Object.assign(headers,rule.headers);return headers;
}
function assertPrivacy(response,label){
 assert.equal(response.headers.get('cache-control'),'no-store',label+' cache');
 assert.equal(response.headers.get('referrer-policy'),'no-referrer',label+' referrer');
 assert.equal(response.headers.get('x-frame-options'),'DENY',label+' frame');
 assert.equal(response.headers.get('x-content-type-options'),'nosniff',label+' MIME');
 assert.ok(response.headers.get('content-security-policy')?.includes("frame-ancestors 'none'"),label+' CSP framing');
}
async function runVariant(mode){
 const directory=path.join(temporary,mode);await mkdir(directory,{recursive:true});
 for(const name of PUBLIC_FILES){const target=path.join(directory,name);await mkdir(path.dirname(target),{recursive:true});await writeFile(target,await readFile(new URL(name,root)));}
 const names=await buildStatic(directory,mode==='staging'?STAGING_ENV:{}),files=new Map();
 for(const name of names){
  const bytes=await readFile(path.join(directory,'.vercel/output/static',name));
  assert.deepEqual(bytes,await readFile(path.join(directory,'public',name)),name+' actual output mirrors');
  for(const value of [PRODUCTION_PROJECT_REF,PRODUCTION_APP_ORIGIN,PRODUCTION_PUBLISHABLE_KEY])assert.ok(!bytes.toString('utf8').includes(value),name+' production residue');
  files.set('/'+name,bytes);
 }
 const output=JSON.parse(await readFile(path.join(directory,'.vercel/output/config.json'),'utf8'));assert.equal(output.version,3);
 const server=createServer((req,res)=>{
  let pathname=new URL(req.url,'http://127.0.0.1').pathname;
  for(const [key,value] of Object.entries(headersFor(output.routes,pathname)))res.setHeader(key,value);
  const rewrite=output.routes.find(rule=>rule.dest&&new RegExp(rule.src).test(pathname));if(rewrite)pathname=rewrite.dest;
  const bytes=files.get(pathname);if(!bytes){res.statusCode=404;res.end();return;}
  res.setHeader('Content-Type',types[path.extname(pathname)]||'application/octet-stream');res.end(bytes);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 try{
  const rootResponse=await fetch(origin+'/'),indexResponse=await fetch(origin+'/index.html');
  assert.equal(rootResponse.status,200);assert.equal(indexResponse.status,200);assertPrivacy(rootResponse,mode+' root');assertPrivacy(indexResponse,mode+' index');
  assert.notEqual(rootResponse.headers.get('content-security-policy'),indexResponse.headers.get('content-security-policy'),'marketing and admin must have separate CSP');
  assert.ok(rootResponse.headers.get('content-security-policy')?.includes("connect-src 'none'"),'marketing must have no network access');
  assert.ok(rootResponse.headers.get('content-security-policy')?.includes("font-src 'self'"),'local fonts allowed without external font origins');
  const fontPath='/assets/fonts/Alexandria-Variable.ttf';
  const fontResponse=await fetch(origin+fontPath);
  assert.equal(fontResponse.status,200,'compiled marketing font available');
  assert.equal(fontResponse.headers.get('content-type'),'font/ttf');
  assert.deepEqual(Buffer.from(await fontResponse.arrayBuffer()),await readFile(new URL(fontPath.slice(1),root)),'compiled font served without byte corruption');
  assert.ok((await (await fetch(origin+'/assets/fonts/OFL-Alexandria.txt')).text()).includes('SIL OPEN FONT LICENSE'),'font license preserved in artifact');
  assert.ok(indexResponse.headers.get('content-security-policy')?.includes(mode==='staging'?STAGING_CONFIG.supabaseOrigin:"script-src 'none'"),'admin retains authenticated CSP or fails closed');
  assert.ok((await rootResponse.text()).includes('id="designForm"'),'root is public marketing page with designer');
  assert.ok(!(await indexResponse.text()).includes('id="designForm"'),'admin stays separate from marketing');
  for(const file of privatePaths){const response=await fetch(origin+file);assert.equal(response.status,404,file+' must remain private');}
  const manifestResponse=await fetch(origin+'/velora-deployment.json');assert.equal(manifestResponse.status,200);
  const manifest=await manifestResponse.json();assert.equal(manifest.mode,mode);assert.equal(manifest.schemaVersion,1);assert.ok(!Object.hasOwn(manifest,'publishableKey'));
  if(mode==='blocked')assert.equal((await fetch(origin+'/assets/platform-admin.js')).status,404,'blocked build excludes operational controller');
  else assert.equal(manifest.supabaseOrigin,STAGING_CONFIG.supabaseOrigin);
  const pages=mode==='blocked'?BLOCKED_PUBLIC_FILES.filter(name=>name.endsWith('.html')):configuredPages;
  for(const width of [1440,390])for(const page of pages){
   const observed=[],expected={mode,page,...(mode==='staging'?{supabaseOrigin:STAGING_CONFIG.supabaseOrigin,publishableKey:STAGING_CONFIG.publishableKey}:{})};
   const before='window.__compiledExpected='+JSON.stringify(expected)+';\n'+(mode==='staging'&&page==='index.html'?adminMock+'\n':'')+preload;
   let suffix=page==='register.html'?'?store=qa-config':page==='card.html'?'#token='+'a'.repeat(32):'';
   if(page==='owner-activate.html'&&mode==='staging')suffix='#access_token=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJxYSJ9.c2ln&refresh_token=qa-refresh-token&type=invite';
   const result=await runChromePage(origin+'/'+page+suffix,{width,height:width===390?844:1000,timeout:15000,preloadScript:before,interceptRequest:request=>{
    const target=new URL(request.url);
    if(target.origin===origin)return null;
    observed.push({origin:target.origin,path:target.pathname,type:request.resourceType});
    assert.equal(mode,'staging','blocked page must not attempt an external resource');
    assert.ok(!request.url.includes(PRODUCTION_PROJECT_REF)&&target.origin!==PRODUCTION_APP_ORIGIN,'production request must be rejected before transport');
    if(mockScripts.has(request.url))return {contentType:'text/javascript; charset=utf-8',body:'/* Isolated fixture: provider facade installed before navigation. */'};
    if(target.origin==='https://fonts.googleapis.com'&&target.pathname==='/css2')return {contentType:'text/css; charset=utf-8',body:'/* Offline font fixture. */'};
    throw Error('Unexpected external resource in compiled deployment fixture');
   }});
   assert.equal(result.success,true,JSON.stringify(result));assert.equal(result.actualWidth,width);
   assert.equal(result.checks.length,mode==='staging'&&page==='index.html'?2:1);
   if(mode==='blocked')assert.equal(observed.length,0,'blocked route must not attempt remote resources');
   console.log('PASS compiled '+mode+' '+page+' '+width+': '+result.checks.join('; '));
  }
 }finally{await new Promise(resolve=>server.close(resolve));}
}
try{await runVariant('blocked');await runVariant('staging');}
finally{await rm(temporary,{recursive:true,force:true});}
