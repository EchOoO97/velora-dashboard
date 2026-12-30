import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 resolveDeployment,compileDeploymentText,deploymentHeaders,buildOutputConfig,assertE2ETarget,
 PRODUCTION_PROJECT_REF,PRODUCTION_SUPABASE_ORIGIN,PRODUCTION_PUBLISHABLE_KEY,PRODUCTION_APP_ORIGIN
} from '../scripts/deployment-config.mjs';
import {STAGING_ENV,STAGING_CONFIG,SOURCE_CONFIG,headersFor} from './deployment-fixture.mjs';

const stage=extra=>({...STAGING_ENV,...extra});
const e2e=()=>resolveDeployment(stage({VELORA_E2E:'1',VELORA_E2E_EXPECTED_PROJECT_REF:'abcdefghijklmnopqrst'}));
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const consumers=['store-dashboard.html','velora-cashier-pos.html','assets/platform-admin.js','assets/enrollment.js','assets/member-card.js','assets/owner-activation.js'];

test('empty preview and development configuration are frozen and blocked with no production fallback',()=>{
 for(const env of [{},{VERCEL_ENV:''},{VERCEL_ENV:'preview'},{VERCEL_ENV:'development'},{VERCEL_ENV:'preview',VELORA_E2E:'0'}]){
  const config=resolveDeployment(env);
  assert.deepEqual(config,{mode:'blocked',configured:false,projectRef:null,supabaseOrigin:null,publishableKey:null,appOrigin:null,e2e:false,ownerInvitationsEnabled:false});
  assert.ok(Object.isFrozen(config));assert.ok(!JSON.stringify(config).includes(PRODUCTION_PROJECT_REF));
 }
});
test('explicit production preserves the existing public backend and application identity',()=>{
 assert.deepEqual(SOURCE_CONFIG,{mode:'production',configured:true,projectRef:'tmxdujzbhbygywxccoye',supabaseOrigin:'https://tmxdujzbhbygywxccoye.supabase.co',publishableKey:PRODUCTION_PUBLISHABLE_KEY,appOrigin:'https://velora-dashboard-nine.vercel.app',e2e:false,ownerInvitationsEnabled:true});
 assert.ok(Object.isFrozen(SOURCE_CONFIG));
});
test('configured staging binds exact nonproduction values and keeps owner invitations disabled',()=>{
 assert.deepEqual(STAGING_CONFIG,{mode:'staging',configured:true,projectRef:'abcdefghijklmnopqrst',supabaseOrigin:STAGING_ENV.VELORA_STAGING_SUPABASE_URL,publishableKey:STAGING_ENV.VELORA_STAGING_SUPABASE_PUBLISHABLE_KEY,appOrigin:STAGING_ENV.VELORA_STAGING_APP_ORIGIN,e2e:false,ownerInvitationsEnabled:false});
 assert.ok(Object.isFrozen(STAGING_CONFIG));
 assert.equal(resolveDeployment(stage({VELORA_STAGING_APP_ORIGIN:''})).appOrigin,null);
 assert.equal(resolveDeployment(stage({VELORA_STAGING_SUPABASE_URL:STAGING_CONFIG.supabaseOrigin+'/'})).supabaseOrigin,STAGING_CONFIG.supabaseOrigin);
});
test('unknown partial non-text and contradictory configuration fails closed',()=>{
 const invalid=[null,{VERCEL_ENV:'staging'},{VERCEL_ENV:'Production'},{VERCEL_ENV:1},
  {VELORA_STAGING_SUPABASE_URL:STAGING_CONFIG.supabaseOrigin},{VELORA_STAGING_SUPABASE_PUBLISHABLE_KEY:STAGING_CONFIG.publishableKey},
  {VELORA_STAGING_APP_ORIGIN:STAGING_CONFIG.appOrigin},{VELORA_E2E:'1'},{VELORA_E2E_EXPECTED_PROJECT_REF:STAGING_CONFIG.projectRef},
  stage({VELORA_E2E:'yes'}),stage({VELORA_E2E_EXPECTED_PROJECT_REF:STAGING_CONFIG.projectRef}),
  stage({VERCEL_ENV:'production'}),{VERCEL_ENV:'production',VELORA_STAGING_APP_ORIGIN:STAGING_CONFIG.appOrigin},
  {VERCEL_ENV:'production',VELORA_E2E:'1'},{VERCEL_ENV:'production',VELORA_E2E_EXPECTED_PROJECT_REF:STAGING_CONFIG.projectRef}];
 for(const env of invalid)assert.throws(()=>resolveDeployment(env));
});
test('staging URL rejects production and noncanonical origins before publication',()=>{
 const origin=STAGING_CONFIG.supabaseOrigin;
 for(const value of [PRODUCTION_SUPABASE_ORIGIN,PRODUCTION_SUPABASE_ORIGIN+'/',origin.replace('https:','http:'),
  origin.toUpperCase(),origin+':443',origin+':8443',origin+'/functions/v1',origin+'?x=1',origin+'#x',
  origin.replace('https://','https://user:pass@'),origin+'.attacker.invalid','https://abcdefghijklmnopqrs.supabase.co',
  'https://abcdefghijklmnopqrstu.supabase.co','https://abcdefghijklmnopqrs-.supabase.co','https://example.invalid']){
  assert.throws(()=>resolveDeployment(stage({VELORA_STAGING_SUPABASE_URL:value})));
 }
});
test('server credentials invalid public keys and the production key are refused without echoing their value',()=>{
 const serviceJwt='eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({role:'service_role'})).toString('base64url')+'.synthetic';
 for(const value of ['sb_secret_private_fixture',serviceJwt,'-----BEGIN PRIVATE KEY-----','not-a-key','sb_publishable_',
  ' '+STAGING_CONFIG.publishableKey,STAGING_CONFIG.publishableKey+'\n',PRODUCTION_PUBLISHABLE_KEY]){
  let error;try{resolveDeployment(stage({VELORA_STAGING_SUPABASE_PUBLISHABLE_KEY:value}))}catch(e){error=e}
  assert.ok(error instanceof Error,'invalid key must fail');assert.ok(!error.message.includes(value),'error must not include supplied credential');
 }
});
test('staging app origin cannot use production credentials paths or alternate canonical forms',()=>{
 for(const value of [PRODUCTION_APP_ORIGIN,STAGING_CONFIG.appOrigin+'/page',STAGING_CONFIG.appOrigin+'?x=1',
  STAGING_CONFIG.appOrigin+'#x',STAGING_CONFIG.appOrigin+':443',STAGING_CONFIG.appOrigin.toUpperCase(),
  STAGING_CONFIG.appOrigin.replace('https:','http:'),STAGING_CONFIG.appOrigin.replace('https://','https://user:pass@')]){
  assert.throws(()=>resolveDeployment(stage({VELORA_STAGING_APP_ORIGIN:value})));
 }
});
test('E2E opt-in requires a matching project and an exact explicitly declared staging target',()=>{
 for(const extra of [{VELORA_E2E:'1'},{VELORA_E2E:'1',VELORA_E2E_EXPECTED_PROJECT_REF:PRODUCTION_PROJECT_REF},
  {VELORA_E2E:'1',VELORA_E2E_EXPECTED_PROJECT_REF:STAGING_CONFIG.projectRef,VELORA_STAGING_APP_ORIGIN:''}]){
  assert.throws(()=>resolveDeployment(stage(extra)));
 }
 const config=e2e();assert.equal(config.e2e,true);assert.equal(assertE2ETarget(config,config.appOrigin),config.appOrigin);
 assert.equal(assertE2ETarget(config,config.appOrigin+'/'),config.appOrigin);
 for(const target of [PRODUCTION_APP_ORIGIN,'https://different-staging.example.invalid',config.appOrigin+'/store-dashboard.html',
  config.appOrigin+'?x=1',config.appOrigin+'#x',config.appOrigin+':443',config.appOrigin.replace('https://','https://user:pass@')]){
  assert.throws(()=>assertE2ETarget(config,target));
 }
 for(const unsafe of [resolveDeployment({}),SOURCE_CONFIG,STAGING_CONFIG,{...config,supabaseOrigin:PRODUCTION_SUPABASE_ORIGIN},
  {...config,projectRef:'zzzzzzzzzzzzzzzzzzzz'},{...config,appOrigin:PRODUCTION_APP_ORIGIN},{...config,publishableKey:PRODUCTION_PUBLISHABLE_KEY}]){
  assert.throws(()=>assertE2ETarget(unsafe,config.appOrigin));
 }
});
test('all six compiled consumers retain production bytes and use only the exact staged backend/key',()=>{
 for(const name of consumers){
  const source=read(name);assert.equal(compileDeploymentText(name,source,SOURCE_CONFIG),source);
  const result=compileDeploymentText(name,source,STAGING_CONFIG);
  assert.equal(result.split(STAGING_CONFIG.supabaseOrigin).length-1,1,name+' configured origin count');
  assert.equal(result.split(STAGING_CONFIG.publishableKey).length-1,1,name+' configured key count');
  for(const marker of [PRODUCTION_PROJECT_REF,PRODUCTION_PUBLISHABLE_KEY,PRODUCTION_APP_ORIGIN])assert.ok(!result.includes(marker),name+' production residue');
  if(name==='assets/platform-admin.js'){
   assert.ok(result.includes("throw Error('إرسال دعوات المالك غير مفعّل في بيئة الاختبار.');"));
   assert.ok(!result.includes("if(location.origin!=="),'staging invitation path must not depend on a permissive host fallback');
  }
  if(name.endsWith('.js'))assert.doesNotThrow(()=>new Function(result));
  else for(const script of result.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))if(script[1].trim())assert.doesNotThrow(()=>new Function(script[1]));
 }
});
test('compiler rejects missing duplicate unexpected and already compiled configuration sites',()=>{
 const name='assets/enrollment.js',source=read(name);
 assert.throws(()=>compileDeploymentText(name,source.replace(PRODUCTION_SUPABASE_ORIGIN,'https://changed.invalid'),STAGING_CONFIG));
 assert.throws(()=>compileDeploymentText(name,source+'\n'+PRODUCTION_SUPABASE_ORIGIN,STAGING_CONFIG));
 assert.throws(()=>compileDeploymentText(name,source.replace(PRODUCTION_PUBLISHABLE_KEY,'sb_publishable_changed'),STAGING_CONFIG));
 assert.throws(()=>compileDeploymentText(name,compileDeploymentText(name,source,STAGING_CONFIG),STAGING_CONFIG));
 assert.throws(()=>compileDeploymentText('unexpected.js',source,STAGING_CONFIG));
 assert.throws(()=>compileDeploymentText(name,source,resolveDeployment({})));
 const admin=read('assets/platform-admin.js');
 assert.throws(()=>compileDeploymentText('assets/platform-admin.js',admin.replace(PRODUCTION_APP_ORIGIN,'https://changed.invalid'),STAGING_CONFIG));
});
test('generated effective headers isolate public marketing and protect platform/activation pages',()=>{
 const root=headersFor('/',STAGING_CONFIG),index=headersFor('/index.html',STAGING_CONFIG);
 assert.notDeepEqual(root,index);
 assert.ok(root['content-security-policy'].includes("connect-src 'none'"));
 for(const file of ['index.html','store-dashboard.html','velora-cashier-pos.html','velora-invoice-ocr.html','register.html','card.html','owner-activate.html','registration-qr.html','velora-deployment.json','velora-home.html']){
  const h=headersFor('/'+file,STAGING_CONFIG);assert.equal(h['cache-control'],'no-store');assert.equal(h['referrer-policy'],'no-referrer');assert.equal(h['x-frame-options'],'DENY');assert.equal(h['x-content-type-options'],'nosniff');
 }
 for(const pathname of ['/index.html','/owner-activate.html']){
  const csp=headersFor(pathname,STAGING_CONFIG)['content-security-policy'];
  assert.ok(csp.includes("default-src 'none'")&&csp.includes("script-src-attr 'none'")&&csp.includes("frame-ancestors 'none'"));
  const script=csp.split(';').find(x=>x.trim().startsWith('script-src '));assert.ok(!script.includes('unsafe-inline')&&!script.includes('unsafe-eval'));
  const connect=csp.split(';').find(x=>x.trim().startsWith('connect-src '));assert.ok(connect.includes(STAGING_CONFIG.supabaseOrigin));assert.ok(!connect.includes(PRODUCTION_PROJECT_REF)&&!connect.includes('*'));
 }
 const blocked=headersFor('/',resolveDeployment({}));assert.ok(blocked['content-security-policy'].includes("script-src 'self'"));assert.ok(blocked['content-security-policy'].includes("connect-src 'none'"));assert.ok(blocked['permissions-policy'].includes('camera=()'));
 const blockedAdmin=headersFor('/index.html',resolveDeployment({}));
 assert.ok(blockedAdmin['content-security-policy'].includes("script-src 'none'"));
});

test('Build Output API routes exactly match policies and route homepage to marketing',()=>{
 for(const config of [resolveDeployment({}),SOURCE_CONFIG,STAGING_CONFIG]){
  const output=buildOutputConfig(config),rules=deploymentHeaders(config);assert.equal(output.version,3);
  assert.deepEqual(output.routes.slice(0,rules.length),rules.map(rule=>({src:'^'+rule.source+'$',headers:Object.fromEntries(rule.headers.map(h=>[h.key,h.value])),continue:true})));
  assert.deepEqual(output.routes.filter(route=>route.dest),[{src:'^/$',dest:'/velora-home.html'}]);
  assert.deepEqual(output.routes.at(-1),{handle:'filesystem'});
 }
});
