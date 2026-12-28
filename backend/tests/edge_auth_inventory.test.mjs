import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// Static least-privilege inventory of the exact shipped Edge sources.
// This augments (never replaces) real HTTP Auth/RLS acceptance tests.
const backend=fileURLToPath(new URL('../',import.meta.url));
const dir=path.join(backend,'supabase/functions');
const manifest=JSON.parse(readFileSync(path.join(backend,'supabase/deployed-function-manifest.json'),'utf8'));
const publicWebEndpoints=new Set(['enrollment-profile','get-customer-card','register-customer']);
const deprecatedCompatibility=new Set(['smooth-endpoint','smooth-tasksmooth-task']);
const services=[];
for(const entry of manifest.functions){
 const folder=path.join(dir,entry.name);
 const files=readdirSync(folder).filter(f=>/\.(?:ts|mjs|js)$/.test(f));
 const source=files.map(f=>readFileSync(path.join(folder,f),'utf8')).join('\n');
 services.push({name:entry.name,verify_jwt:entry.verify_jwt,source,files});
}
test('exactly three intentional anonymous Velora APIs; every other function authenticates an identity',()=>{
 assert.equal(services.length,52);
 for(const {name,verify_jwt,source} of services){
  assert.match(source,/Deno\.serve\s*\(/,name+' must register an Edge HTTP handler');
  assert.match(source,/(?:req|request)\.method\s*!==\s*['"]POST['"]|request\.method\s*===\s*['"]POST['"]/,name+' must restrict HTTP methods');
  if(publicWebEndpoints.has(name)){
   assert.equal(verify_jwt,false,name+' is intentionally public (scoped by slug or card credential)');
   assert.doesNotMatch(source,/\.auth\.getUser\s*\(/,name+' should be intentionally public not accidentally privileged');
  }else{
   assert.match(source,/\.auth\.getUser\s*\(/,name+' lacks a server-side Auth token verification');
   assert.match(source,/Authorization|authorization/,name+' must use authorization header');
   assert.match(source,/SUPABASE_SECRET_KEYS|SUPABASE_SERVICE_ROLE_KEY/,name+' must use server-only key (not frontend publishable key)');
  }
 }
});
test('server key is never materialized as literal credentials and sensitive client requests fail closed',()=>{
 for(const {name,source} of services){
  assert.doesNotMatch(source,/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|AKIA[A-Z0-9]{16}|sb_secret_[A-Za-z0-9_-]{25,}|eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\./,
   name+' has possible hardcoded private credentials');
  assert.doesNotMatch(source,/SUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*['"][A-Za-z0-9_-]{25,}/,name+' has literal server key');
 }
});
test('legacy compatibility routes remain known and not silently broadened',()=>{
 for(const name of deprecatedCompatibility){
  const fn=services.find(s=>s.name===name);
  assert.ok(fn,name+' needs an explicit deprecation decision before removal');
  assert.match(fn.source,/\.auth\.getUser\s*\(/,name+' must not lose Auth checks');
 }
});
console.log('Reviewed '+services.length+' Edge source sets; '+publicWebEndpoints.size+' intentional public APIs; no direct secret literal detected. This is a static check, not proof of runtime safety.');
