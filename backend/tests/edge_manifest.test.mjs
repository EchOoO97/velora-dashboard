import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync,existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const functionsDir=path.join(root,'supabase/functions');
const manifest=JSON.parse(readFileSync(path.join(root,'supabase/deployed-function-manifest.json'),'utf8'));
const config=readFileSync(path.join(root,'supabase/config.toml'),'utf8');
const known=new Set(manifest.functions.map(f=>f.name));

test('all 52 deployed Edge Functions and their JWT settings are shipped',()=>{
 assert.equal(manifest.edge_function_count,52);
 assert.equal(manifest.functions.length,52);
 assert.equal(known.size,52);
 assert.deepEqual(readdirSync(functionsDir).filter(d=>statSync(path.join(functionsDir,d)).isDirectory()).sort(),[...known].sort());
 let sourceCount=0;
 for(const fn of manifest.functions){
  assert.equal(typeof fn.version,'number');
  assert.equal(typeof fn.verify_jwt,'boolean');
  assert.ok(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(fn.name),'invalid slug');
  assert.ok(config.includes('[functions."'+fn.name+'"]\nverify_jwt = '+fn.verify_jwt),'missing JWT config for '+fn.name);
  const dir=path.join(functionsDir,fn.name);
  assert.ok(existsSync(path.join(dir,'index.ts')),'no entrypoint for '+fn.name);
  for(const filename of readdirSync(dir)){
   const full=path.join(dir,filename);
   assert.ok(statSync(full).isFile(),'unexpected nested dependency '+fn.name);
   const text=readFileSync(full,'utf8');sourceCount++;
   assert.ok(text.length>0,'empty Edge source');
   assert.doesNotMatch(text,/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\bAKIA[A-Z0-9]{16}\b|\bsk_live_[a-zA-Z0-9]{20,}|eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\./,'literal private credential in '+fn.name);
   for(const m of text.matchAll(/(?:from\s*|import\s*\(\s*)['"](\.[^'"]+)['"]/g)){
    const dep=path.normalize(path.join(dir,m[1]));
    assert.ok(dep.startsWith(functionsDir+path.sep),'escaped the exported source root');
    assert.ok(existsSync(dep),'missing relative import '+m[1]+' in '+fn.name);
   }
  }
 }
 assert.ok(sourceCount>=52,'not every Edge service has source');
});
test('portable export does not include production credentials or customer records',()=>{
 assert.equal(manifest.secret_values_exported,false);
 const files=readdirSync(root);
 assert.ok(files.includes('.env.example'));
 assert.ok(!files.includes('.env')&&!files.includes('service-role-key.txt'));
 assert.doesNotMatch(config,/tmxdujzbhbygywxccoye|SUPABASE_SERVICE_ROLE_KEY\s*=\s*['"][^'"]{15,}/i);
});

test('each shipped Edge service uses the reviewed, exact Supabase JS version',()=>{
 for(const name of known){
  const dir=path.join(functionsDir,name);
  const imports=readdirSync(dir).flatMap(file=>{
   const source=readFileSync(path.join(dir,file),'utf8');
   return [...source.matchAll(/['"]([^'"\s]*@supabase\/supabase-js[^'"\s]*)['"]/g)].map(match=>match[1]);
  });
  assert.deepEqual(imports,['npm:@supabase/supabase-js@2.121.0'],name+' must use the pinned SDK');
 }
});
