import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, readFile, readdir, rm, symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {PUBLIC_FILES,buildStatic,validatePublicText} from '../scripts/build-static.mjs';
import {hardenStoreDashboard} from '../scripts/store-session-hardening.mjs';
const storeSource=await readFile(new URL('../store-dashboard.html',import.meta.url),'utf8');
const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
export function headersFor(urlPath){
 const h={};for(const rule of config.headers)if(new RegExp('^'+rule.source+'$').test(urlPath))for(const item of rule.headers)h[item.key.toLowerCase()]=item.value;return h;
}
async function fixture(fn){
 const dir=await mkdtemp(path.join(tmpdir(),'velora-build-'));
 try{
  for(const name of PUBLIC_FILES){await mkdir(path.dirname(path.join(dir,name)),{recursive:true});await writeFile(path.join(dir,name),name==='index.html'?'<link rel="stylesheet" href="assets/platform-admin.css"><script defer src="assets/platform-admin.js"></script>':name==='store-dashboard.html'?storeSource:'/* fixture */');}
  return await fn(dir);
 }finally{await rm(dir,{recursive:true,force:true});}
}
async function files(root,base=''){
 const entries=await readdir(path.join(root,base),{withFileTypes:true});
 return (await Promise.all(entries.map(e=>e.isDirectory()?files(root,path.join(base,e.name)):path.join(base,e.name)))).flat().sort();
}
test('deployment publishes only browser allowlist and preserves untransformed byte content',()=>fixture(async dir=>{
 for(const name of ['wallet/issuer.mjs','tests/private.js','.env','docs/internal.md']){await mkdir(path.dirname(path.join(dir,name)),{recursive:true});await writeFile(path.join(dir,name),'private fixture');}
 await mkdir(path.join(dir,'public'),{recursive:true});await writeFile(path.join(dir,'public','stale.js'),'old');
 const copied=await buildStatic(dir);assert.deepEqual(copied,[...PUBLIC_FILES]);assert.deepEqual(await files(path.join(dir,'public')),[...PUBLIC_FILES].sort());
 for(const name of PUBLIC_FILES){const result=await readFile(path.join(dir,'public',name),'utf8');assert.equal(result,name==='store-dashboard.html'?hardenStoreDashboard(storeSource):await readFile(path.join(dir,name),'utf8'));}
}));
test('missing source fails before removing prior artifact',()=>fixture(async dir=>{
 await mkdir(path.join(dir,'public'),{recursive:true});await writeFile(path.join(dir,'public','existing.txt'),'prior build');await rm(path.join(dir,'card.html'));
 await assert.rejects(buildStatic(dir));assert.equal(await readFile(path.join(dir,'public','existing.txt'),'utf8'),'prior build');
}));
test('symlinked source is not published',()=>fixture(async dir=>{
 await rm(path.join(dir,'card.html'));await symlink('register.html',path.join(dir,'card.html'));await assert.rejects(buildStatic(dir),/regular public source/);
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
 await writeFile(index,original+'<script>window.inline=true</script>');await assert.rejects(buildStatic(dir),/external scripts/);
 await writeFile(index,original+'<button onclick="alert(1)">bad</button>');await assert.rejects(buildStatic(dir),/event handlers/);
}));
test('deployment retains existing HTML routes and is not an SPA catch-all',()=>{
 assert.equal(config.framework,null);assert.equal(config.cleanUrls,false);assert.equal(config.outputDirectory,'public');assert.equal(config.buildCommand,'node scripts/build-static.mjs');assert.equal(config.rewrites,undefined);
});
test('platform root and index have matching strict script restrictions',()=>{
 const root=headersFor('/'),index=headersFor('/index.html');assert.deepEqual(root,index);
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
 await mkdir(path.join(dir,'public'),{recursive:true});await writeFile(path.join(dir,'public','existing.txt'),'prior build');
 await writeFile(path.join(dir,'store-dashboard.html'),storeSource.replace('async function loadContext(u){','async function changedContext(u){'));
 await assert.rejects(buildStatic(dir),/boundaries changed/);assert.equal(await readFile(path.join(dir,'public','existing.txt'),'utf8'),'prior build');
}));
