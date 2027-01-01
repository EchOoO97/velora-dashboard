import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, readFile, readdir, rm, symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {PUBLIC_FILES,GENERATED_PUBLIC_FILES,BLOCKED_PUBLIC_FILES,SHOWCASE_FILES,buildStatic,validatePublicText} from '../scripts/build-static.mjs';
import {hardenStoreDashboard} from '../scripts/store-session-hardening.mjs';
import {hardenPointsAdjustment} from '../scripts/store-points-adjustment.mjs';
import {compileDeploymentText,buildOutputConfig,PRODUCTION_PROJECT_REF,PRODUCTION_PUBLISHABLE_KEY,PRODUCTION_APP_ORIGIN} from '../scripts/deployment-config.mjs';
import {STAGING_ENV,STAGING_CONFIG,SOURCE_CONFIG,headersFor} from './deployment-fixture.mjs';
const storeSource=await readFile(new URL('../store-dashboard.html',import.meta.url),'utf8');
const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
export {headersFor};
const productionEnv={VERCEL_ENV:'production'},activeFiles=[...PUBLIC_FILES,...GENERATED_PUBLIC_FILES];
async function fixture(fn){
 const dir=await mkdtemp(path.join(tmpdir(),'velora-build-'));
 try{
  for(const name of PUBLIC_FILES){await mkdir(path.dirname(path.join(dir,name)),{recursive:true});await writeFile(path.join(dir,name),await readFile(new URL('../'+name,import.meta.url)));}
  return await fn(dir);
 }finally{await rm(dir,{recursive:true,force:true});}
}
async function mirrors(dir,expected){
 const publicRoot=path.join(dir,'public'),staticRoot=path.join(dir,'.vercel/output/static');
 assert.deepEqual(await files(publicRoot),[...expected].sort());assert.deepEqual(await files(staticRoot),[...expected].sort());
 for(const name of expected)assert.deepEqual(await readFile(path.join(publicRoot,name)),await readFile(path.join(staticRoot,name)),name+' mirrored bytes');
}
async function prior(dir){
 for(const folder of ['public','.vercel/output/static']){await mkdir(path.join(dir,folder),{recursive:true});await writeFile(path.join(dir,folder,'existing.txt'),'prior build');}
 await writeFile(path.join(dir,'.vercel/output/config.json'),'prior config');
}
async function retained(dir){
 for(const folder of ['public','.vercel/output/static'])assert.equal(await readFile(path.join(dir,folder,'existing.txt'),'utf8'),'prior build');
 assert.equal(await readFile(path.join(dir,'.vercel/output/config.json'),'utf8'),'prior config');
}
async function files(root,base=''){
 const entries=await readdir(path.join(root,base),{withFileTypes:true});
 return (await Promise.all(entries.map(e=>e.isDirectory()?files(root,path.join(base,e.name)):path.join(base,e.name)))).flat().sort();
}
test('deployment publishes only browser allowlist and preserves untransformed byte content',()=>fixture(async dir=>{
 for(const name of ['wallet/issuer.mjs','tests/private.js','.env','docs/internal.md']){await mkdir(path.dirname(path.join(dir,name)),{recursive:true});await writeFile(path.join(dir,name),'private fixture');}
 await mkdir(path.join(dir,'public'),{recursive:true});await writeFile(path.join(dir,'public','stale.js'),'old');
 const copied=await buildStatic(dir,productionEnv);assert.deepEqual(copied,activeFiles);await mirrors(dir,activeFiles);
 for(const name of PUBLIC_FILES){if(name.endsWith('.ttf')){assert.deepEqual(await readFile(path.join(dir,'public',name)),await readFile(path.join(dir,name)));continue;}const result=await readFile(path.join(dir,'public',name),'utf8');assert.equal(result,name==='store-dashboard.html'?hardenPointsAdjustment(hardenStoreDashboard(storeSource)):await readFile(path.join(dir,name),'utf8'));}
 const manifest=JSON.parse(await readFile(path.join(dir,'public/velora-deployment.json'),'utf8'));
 assert.deepEqual(manifest,{schemaVersion:1,mode:'production',configured:true,projectRef:PRODUCTION_PROJECT_REF,supabaseOrigin:SOURCE_CONFIG.supabaseOrigin,appOrigin:PRODUCTION_APP_ORIGIN,e2e:false,ownerInvitationsEnabled:true});
 assert.deepEqual(JSON.parse(await readFile(path.join(dir,'.vercel/output/config.json'),'utf8')),buildOutputConfig(SOURCE_CONFIG));
}));
test('official sales channel is compiled into the marketing page only, never into admin or client data',()=>fixture(async dir=>{
 await buildStatic(dir,{...STAGING_ENV,VELORA_SALES_WHATSAPP:'201012345678',VELORA_SALES_EMAIL:'sales@velora.example'});
 const landing=await readFile(path.join(dir,'public/velora-home.html'),'utf8');
 assert.match(landing,/data-whatsapp="201012345678" data-email="sales@velora.example"/);
 for(const page of ['index.html','card.html','register.html','store-dashboard.html']){
  const html=await readFile(path.join(dir,'public',page),'utf8');
  assert.ok(!html.includes('201012345678')&&!html.includes('sales@velora.example'),'unnecessary marketing contact leaked into '+page);
 }
 const manifest=await readFile(path.join(dir,'public/velora-deployment.json'),'utf8');
 assert.ok(!manifest.includes('201012345678')&&!manifest.includes('sales@velora.example'));
}));
test('malformed official sales channel cannot overwrite a previously successful build',()=>fixture(async dir=>{
 await prior(dir);
 for(const input of [{VELORA_SALES_WHATSAPP:'2010999<script>'},{VELORA_SALES_EMAIL:'bad\nBcc:copy@example.com'}]){
  await assert.rejects(buildStatic(dir,{...STAGING_ENV,...input}),/Sales WhatsApp|Invalid sales email/);
  await retained(dir);
 }
}));
test('missing source fails before removing prior artifact',()=>fixture(async dir=>{
 await prior(dir);await rm(path.join(dir,'card.html'));
 await assert.rejects(buildStatic(dir,productionEnv));await retained(dir);
}));
test('symlinked source is not published',()=>fixture(async dir=>{
 await rm(path.join(dir,'card.html'));await symlink('register.html',path.join(dir,'card.html'));await assert.rejects(buildStatic(dir,productionEnv),/regular public source/);
}));
test('server keys and PEM private keys fail the publication gate',()=>{
 assert.throws(()=>validatePublicText('x.js','const secret="'+'sb_secret_'+'a'.repeat(20)+'"'),/credential/);
 assert.throws(()=>validatePublicText('x.js','-----BEGIN '+'PRIVATE KEY-----'),/credential/);
 const jwt=role=>'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({role})).toString('base64url')+'.signature';
 assert.throws(()=>validatePublicText('x.js',jwt('service_role')),/Privileged JWT/);
 assert.doesNotThrow(()=>validatePublicText('x.js',jwt('anon')));assert.doesNotThrow(()=>validatePublicText('x.js','sb_publishable_demo'));
});
test('platform shell cannot add inline scripts or event handlers',()=>fixture(async dir=>{
 const index=path.join(dir,'index.html'),original=await readFile(index,'utf8');
 await writeFile(index,original+'<script>window.inline=true</script>');await assert.rejects(buildStatic(dir,productionEnv),/external scripts/);
 await writeFile(index,original+'<button onclick="alert(1)">bad</button>');await assert.rejects(buildStatic(dir,productionEnv),/event handlers/);
}));
test('deployment retains existing HTML routes and is not an SPA catch-all',()=>{
 assert.equal(config.framework,null);assert.equal(config.cleanUrls,false);assert.equal(config.outputDirectory,'public');assert.equal(config.buildCommand,'node scripts/build-static.mjs');assert.equal(config.rewrites,undefined);assert.equal(config.headers,undefined,'effective headers belong to generated Build Output API routes');
});
test('marketing root is isolated from Supabase and admin retains separate authenticated CSP',()=>{
 const root=headersFor('/'),landing=headersFor('/velora-home.html'),index=headersFor('/index.html');
 assert.deepEqual(root,landing);
 const landingCsp=root['content-security-policy'];
 assert.ok(landingCsp.includes("default-src 'none'"));
 assert.ok(landingCsp.includes("connect-src 'none'"));
 assert.ok(landingCsp.includes("script-src 'self'"));
 assert.ok(landingCsp.includes("style-src 'self'"));
 assert.ok(landingCsp.includes("font-src 'self'"));
 assert.ok(!landingCsp.includes('supabase.co'));
 const csp=index['content-security-policy'];assert.ok(csp.includes("default-src 'none'"));assert.ok(csp.includes("frame-ancestors 'none'"));assert.ok(csp.includes("script-src-attr 'none'"));
 const script=csp.split(';').find(x=>x.trim().startsWith('script-src '));assert.ok(!script.includes('unsafe-inline'));assert.ok(!script.includes('unsafe-eval'));assert.ok(csp.includes('tmxdujzbhbygywxccoye.supabase.co'));
});
test('all customer and staff pages keep private caching and referrer policies',()=>{
 for(const file of PUBLIC_FILES.filter(x=>x.endsWith('.html'))){const h=headersFor('/'+file);assert.equal(h['cache-control'],'no-store');assert.equal(h['referrer-policy'],'no-referrer');assert.equal(h['x-frame-options'],'DENY');assert.equal(h['x-content-type-options'],'nosniff');assert.ok(h['content-security-policy'].includes("frame-ancestors 'none'"));}
 const cashier=headersFor('/velora-cashier-pos.html');assert.ok(cashier['permissions-policy'].includes('camera=(self)'));assert.ok(!cashier['content-security-policy'].includes('script-src'));
});
test('store session compiler retains every business view and all layout markup',()=>{
 const out=hardenStoreDashboard(storeSource),views=s=>s.slice(s.indexOf('const views={'),s.lastIndexOf('\n};')+4);
 assert.equal(views(out),views(storeSource));assert.equal(out.slice(0,out.indexOf('<script>')),storeSource.slice(0,storeSource.indexOf('<script>')));
 assert.ok(out.includes('VELORA_STORE_SESSION_V1'));assert.ok(out.includes('onAuthStateChange'));assert.ok(out.includes('reportValidity'));
 for(const m of out.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g))if(m[1].trim())assert.doesNotThrow(()=>new Function(m[1]));
});
test('store session compiler rejects missing, duplicate and already compiled boundaries',()=>{
 assert.throws(()=>hardenStoreDashboard('invalid'),/anchor changed/);
 assert.throws(()=>hardenStoreDashboard(storeSource+'\nasync function render(key){'),/boundaries changed/);
 assert.throws(()=>hardenStoreDashboard(hardenStoreDashboard(storeSource)),/already compiled/);
});
test('store source drift fails before deleting previous build',()=>fixture(async dir=>{
 await prior(dir);
 await writeFile(path.join(dir,'store-dashboard.html'),storeSource.replace('async function loadContext(u){','async function changedContext(u){'));
 await assert.rejects(buildStatic(dir,productionEnv),/boundaries changed/);await retained(dir);
}));
test('staging emits exact compiled consumers mirrored artifacts and a key-free manifest',()=>fixture(async dir=>{
 const emitted=await buildStatic(dir,{...STAGING_ENV,IGNORED_PRIVATE_SETTING:'NEVER_COPY_ENVIRONMENT'});assert.deepEqual(emitted,activeFiles);await mirrors(dir,activeFiles);
 for(const name of PUBLIC_FILES){
  if(name.endsWith('.ttf')){assert.deepEqual(await readFile(path.join(dir,'public',name)),await readFile(path.join(dir,name)));continue;}
  const source=await readFile(path.join(dir,name),'utf8'),actual=await readFile(path.join(dir,'public',name),'utf8');
  const compiled=compileDeploymentText(name,source,STAGING_CONFIG);
  assert.equal(actual,name==='store-dashboard.html'?hardenPointsAdjustment(hardenStoreDashboard(compiled)):compiled,name+' exact emitted source');
  for(const marker of [PRODUCTION_PROJECT_REF,PRODUCTION_PUBLISHABLE_KEY,PRODUCTION_APP_ORIGIN,'NEVER_COPY_ENVIRONMENT'])assert.ok(!actual.includes(marker),name+' leaked configuration');
 }
 const text=await readFile(path.join(dir,'public/velora-deployment.json'),'utf8'),manifest=JSON.parse(text);
 assert.deepEqual(manifest,{schemaVersion:1,mode:'staging',configured:true,projectRef:STAGING_CONFIG.projectRef,supabaseOrigin:STAGING_CONFIG.supabaseOrigin,appOrigin:STAGING_CONFIG.appOrigin,e2e:false,ownerInvitationsEnabled:false});
 assert.ok(!text.includes(STAGING_CONFIG.publishableKey)&&!text.includes('NEVER_COPY_ENVIRONMENT'));
 const routes=JSON.parse(await readFile(path.join(dir,'.vercel/output/config.json'),'utf8'));assert.deepEqual(routes,buildOutputConfig(STAGING_CONFIG));assert.ok(!JSON.stringify(routes).includes(PRODUCTION_PROJECT_REF));
}));
test('unconfigured build publishes eight blocked operational pages and two disconnected public demo experiences',()=>fixture(async dir=>{
 const expected=[...BLOCKED_PUBLIC_FILES.filter(name=>name.endsWith('.html')),...SHOWCASE_FILES,...GENERATED_PUBLIC_FILES];
 const emitted=await buildStatic(dir,{});assert.deepEqual(emitted,expected);await mirrors(dir,expected);
 assert.equal(BLOCKED_PUBLIC_FILES.filter(name=>name.endsWith('.html')).length,8);
 for(const name of BLOCKED_PUBLIC_FILES.filter(name=>name.endsWith('.html'))){
  const html=await readFile(path.join(dir,'public',name),'utf8');assert.ok(html.includes('id="velora-preview-blocked"'));
  assert.doesNotMatch(html,/<(?:script|form|input|button|iframe|img)\b/i);assert.doesNotMatch(html,/supabase|sb_publishable_|https?:\/\//i);
 }
 const showcase=await readFile(path.join(dir,'public/velora-card-showcase.html'),'utf8');
 const script=await readFile(path.join(dir,'public/assets/brand-showcase.js'),'utf8');
 assert.ok(showcase.includes('assets/brand-showcase.js')&&showcase.includes('غير صالح للمسح'));
 assert.ok(script.includes('stamps')&&script.includes('points'));
 const landing=await readFile(path.join(dir,'public/velora-home.html'),'utf8');
 const marketingScript=await readFile(path.join(dir,'public/assets/velora-home.js'),'utf8');
 assert.ok(landing.includes('id="designForm"')&&landing.includes('QR تجريبي غير قابل للمسح'));
 assert.ok(marketingScript.includes('stamps')&&marketingScript.includes('points'));
 for(const text of [landing,marketingScript])assert.doesNotMatch(text,/supabase\.co|sb_publishable_|fetch\(|XMLHttpRequest|new WebSocket/);
 for(const text of [showcase,script])assert.ok(!text.includes(PRODUCTION_PROJECT_REF)&&!text.includes('sb_publishable_')&&!text.includes('fetch(')&&!text.includes('https://'));
 const routes=JSON.parse(await readFile(path.join(dir,'.vercel/output/config.json'),'utf8'));
 const special=routes.routes.find(r=>r.src.includes('velora-card-showcase'));
 assert.ok(special?.headers?.['Content-Security-Policy']?.includes("connect-src 'none'"));
 const generic=routes.routes.find(r=>r.src==='^/(.*)$');
 assert.ok(generic?.headers?.['Content-Security-Policy']?.includes("script-src 'none'"));
 const manifest=JSON.parse(await readFile(path.join(dir,'public/velora-deployment.json'),'utf8'));
 assert.deepEqual(manifest,{schemaVersion:1,mode:'blocked',configured:false,projectRef:null,supabaseOrigin:null,appOrigin:null,e2e:false,ownerInvitationsEnabled:false});
}));
test('invalid staging configuration preserves both existing artifact trees',()=>fixture(async dir=>{
 await prior(dir);
 for(const env of [{VELORA_STAGING_SUPABASE_URL:STAGING_CONFIG.supabaseOrigin},{...STAGING_ENV,VELORA_STAGING_SUPABASE_PUBLISHABLE_KEY:'sb_secret_private_fixture'},{...STAGING_ENV,VELORA_E2E:'1'}]){
  await assert.rejects(buildStatic(dir,env));await retained(dir);
 }
}));
test('all authenticated dashboard and cashier pages pin the same browser Supabase SDK release',async()=>{
 for(const page of ['index.html','store-dashboard.html','velora-cashier-pos.html']){
  const html=await readFile(new URL('../'+page,import.meta.url),'utf8');
  assert.ok(html.includes('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0'),page+' must pin a tested exact SDK version');
  assert.doesNotMatch(html,/supabase-js@2(?=["'])/,page+' cannot follow an unpinned major version CDN');
 }
});
test('configuration source drift fails before deleting either previous artifact',()=>fixture(async dir=>{
 await prior(dir);const file=path.join(dir,'assets/enrollment.js');await writeFile(file,(await readFile(file,'utf8'))+'\n// '+SOURCE_CONFIG.supabaseOrigin);
 await assert.rejects(buildStatic(dir,STAGING_ENV),/exactly one/);await retained(dir);
}));
test('symlinked Vercel output parent cannot redirect build writes',()=>fixture(async dir=>{
 await mkdir(path.join(dir,'public'));await writeFile(path.join(dir,'public/existing.txt'),'prior build');
 await mkdir(path.join(dir,'external-output'));await symlink('external-output',path.join(dir,'.vercel'));
 await assert.rejects(buildStatic(dir,STAGING_ENV),/regular .vercel directory/);
 assert.equal(await readFile(path.join(dir,'public/existing.txt'),'utf8'),'prior build');assert.deepEqual(await readdir(path.join(dir,'external-output')),[]);
}));

test('merchant installation uses fixed merchant-only URLs and byte-exact PNGs',()=>fixture(async dir=>{
 await buildStatic(dir,STAGING_ENV);
 const output=path.join(dir,'public');
 const app=JSON.parse(await readFile(path.join(output,'store.webmanifest'),'utf8'));
 for(const field of ['id','start_url','scope'])assert.equal(app[field],'/store-dashboard.html');
 assert.equal(app.display,'standalone');
 for(const size of [192,512]){
  const asset='assets/store-'+size+'.png';
  assert.ok(app.icons.some(i=>i.src==='/'+asset&&i.sizes===size+'x'+size&&i.type==='image/png'));
  const bytes=await readFile(path.join(output,asset));
  assert.deepEqual(bytes,await readFile(path.join(dir,asset)));
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(bytes.readUInt32BE(16),size);
  assert.equal(bytes.readUInt32BE(20),size);
 }
 await buildStatic(dir,{VERCEL_ENV:'preview'});
 const names=await readdir(output);
 assert.ok(!names.includes('store.webmanifest'));
}));
