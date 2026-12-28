import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {resolveDeployment,PRODUCTION_PROJECT_REF,PRODUCTION_SUPABASE_ORIGIN,PRODUCTION_PUBLISHABLE_KEY,PRODUCTION_APP_ORIGIN} from '../scripts/deployment-config.mjs';
import {verifyE2EDeployment,runStagingPreflight} from '../scripts/staging-preflight.mjs';

const env=Object.freeze({
 VERCEL_ENV:'preview',VELORA_STAGING_SUPABASE_URL:'https://abcdefghijklmnopqrst.supabase.co',
 VELORA_STAGING_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_qa_staging_build',
 VELORA_STAGING_APP_ORIGIN:'https://velora-staging.example.invalid',VELORA_E2E:'1',
 VELORA_E2E_EXPECTED_PROJECT_REF:'abcdefghijklmnopqrst'
});
const config=resolveDeployment(env),target=config.appOrigin;
const manifest=(changes={})=>({schemaVersion:1,mode:'staging',configured:true,projectRef:config.projectRef,
 supabaseOrigin:config.supabaseOrigin,appOrigin:config.appOrigin,e2e:true,ownerInvitationsEnabled:false,...changes});
const response=(value=manifest(),options={})=>new Response(JSON.stringify(value),{
 status:200,headers:{'Content-Type':'application/json'},...options
});
const code=expected=>error=>error?.name==='StagingPreflightError'&&error.code===expected;

test('environment preflight rejects missing opt-in, incomplete configuration and wrong expected ref before any request',async()=>{
 const variants=[{}, {...env,VELORA_E2E:undefined},{...env,VELORA_E2E:'0'},
  {...env,VELORA_E2E_EXPECTED_PROJECT_REF:undefined},
  {...env,VELORA_E2E_EXPECTED_PROJECT_REF:PRODUCTION_PROJECT_REF},
  {...env,VELORA_STAGING_SUPABASE_URL:undefined},
  {...env,VELORA_STAGING_SUPABASE_PUBLISHABLE_KEY:undefined},
  {...env,VELORA_STAGING_APP_ORIGIN:undefined},
  {...env,VERCEL_ENV:'production'},
  {...env,VELORA_STAGING_SUPABASE_URL:PRODUCTION_SUPABASE_ORIGIN},
  {...env,VELORA_STAGING_SUPABASE_PUBLISHABLE_KEY:PRODUCTION_PUBLISHABLE_KEY},
  {...env,VELORA_STAGING_APP_ORIGIN:PRODUCTION_APP_ORIGIN}];
 let calls=0;const fetchImpl=async()=>{calls++;throw Error('Unexpected request');};
 for(const variant of variants)await assert.rejects(runStagingPreflight(variant,target,{fetchImpl}),error=>error.name==='StagingPreflightError');
 await assert.rejects(runStagingPreflight(env,undefined,{fetchImpl}),code('invalid-target'));
 assert.equal(calls,0);
});

test('manually constructed production or incomplete config cannot bypass the preflight guard',async()=>{
 const variants=[null,{}, {...config,mode:'production'}, {...config,configured:false},
  {...config,e2e:false},{...config,ownerInvitationsEnabled:true},
  {...config,projectRef:PRODUCTION_PROJECT_REF},
  {...config,supabaseOrigin:PRODUCTION_SUPABASE_ORIGIN},
  {...config,publishableKey:PRODUCTION_PUBLISHABLE_KEY},
  {...config,publishableKey:'sb_secret_private_preflight_fixture'},
  {...config,publishableKey:undefined}, {...config,projectRef:'zyxwvutsrqponmlkjihg'},
  {...config,appOrigin:PRODUCTION_APP_ORIGIN},
  {...config,supabaseOrigin:config.supabaseOrigin+'/'},
  {...config,appOrigin:target+'/'},
  {...config,supabaseOrigin:'https://name:password@abcdefghijklmnopqrst.supabase.co'}];
 let calls=0;const fetchImpl=async()=>{calls++;throw Error('Unexpected request');};
 for(const variant of variants)await assert.rejects(verifyE2EDeployment(variant,target,{fetchImpl}),code('invalid-target'));
 assert.equal(calls,0);
});

test('target must explicitly match the canonical staging origin before any request',async()=>{
 const variants=[undefined,'',PRODUCTION_APP_ORIGIN,'http://velora-staging.example.invalid',
  'https://other.example.invalid',target+':443',target+'/path',target+'?token=PRIVATE_QUERY',
  target+'#PRIVATE_FRAGMENT','https://name:password@velora-staging.example.invalid'];
 let calls=0;const fetchImpl=async()=>{calls++;return response();};
 for(const value of variants)await assert.rejects(verifyE2EDeployment(config,value,{fetchImpl}),code('invalid-target'));
 assert.equal(calls,0);
});

test('valid preflight performs one bounded manifest GET without credentials keys or authentication',async()=>{
 const calls=[];
 const report=await runStagingPreflight(env,target,{fetchImpl:async(url,options)=>{calls.push({url,options});return response();}});
 assert.equal(calls.length,1);const {url,options}=calls[0];
 assert.equal(url,target+'/velora-deployment.json');assert.equal(options.method,'GET');
 assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');assert.equal(options.cache,'no-store');assert.equal(options.referrerPolicy,'no-referrer');
 assert.deepEqual(options.headers,{Accept:'application/json','Cache-Control':'no-store'});
 assert.equal(options.body,undefined);assert.ok(options.signal instanceof AbortSignal);
 assert.ok(!JSON.stringify(calls).includes(config.publishableKey));
 assert.deepEqual(report,{ok:true,scope:'staging-deployment-setup-only',projectRef:config.projectRef,appOrigin:target});
 assert.ok(Object.isFrozen(report));assert.ok(!JSON.stringify(report).includes(config.publishableKey));
});

test('every manifest identity and safety field must exactly match and unknown fields are rejected',async()=>{
 const variants=[manifest({schemaVersion:2}),manifest({mode:'production'}),manifest({configured:false}),
  manifest({projectRef:PRODUCTION_PROJECT_REF}),manifest({supabaseOrigin:PRODUCTION_SUPABASE_ORIGIN}),
  manifest({appOrigin:PRODUCTION_APP_ORIGIN}),manifest({e2e:false}),manifest({ownerInvitationsEnabled:true}),
  manifest({configured:'true'}),manifest({publishableKey:'PRIVATE_RESPONSE_KEY'}),
  Object.fromEntries(Object.entries(manifest()).filter(([key])=>key!=='e2e')),null,[]];
 let calls=0;
 for(const value of variants)await assert.rejects(verifyE2EDeployment(config,target,{fetchImpl:async()=>{calls++;return response(value);}}),error=>{
  assert.ok(!error.message.includes('PRIVATE_RESPONSE_KEY'));assert.ok(!error.message.includes(PRODUCTION_SUPABASE_ORIGIN));return code('manifest-mismatch')(error);
 });
 assert.equal(calls,variants.length);
});

test('configuration changes while awaiting the response cannot authorize a different manifest',async()=>{
 const mutable={...config};
 await assert.rejects(verifyE2EDeployment(mutable,target,{fetchImpl:async()=>{
  mutable.projectRef=PRODUCTION_PROJECT_REF;mutable.supabaseOrigin=PRODUCTION_SUPABASE_ORIGIN;
  return response(manifest({projectRef:PRODUCTION_PROJECT_REF,supabaseOrigin:PRODUCTION_SUPABASE_ORIGIN}));
 }}),code('manifest-mismatch'));
});

test('redirect status, redirected response and response URL changes cannot pass',async()=>{
 for(const status of [301,302,307,308])await assert.rejects(verifyE2EDeployment(config,target,{
  fetchImpl:async()=>new Response('',{status,headers:{Location:PRODUCTION_APP_ORIGIN}})
 }),code('redirected'));
 const redirected=response();Object.defineProperty(redirected,'redirected',{value:true});
 await assert.rejects(verifyE2EDeployment(config,target,{fetchImpl:async()=>redirected}),code('redirected'));
 const moved=response();Object.defineProperty(moved,'url',{value:PRODUCTION_APP_ORIGIN+'/velora-deployment.json'});
 await assert.rejects(verifyE2EDeployment(config,target,{fetchImpl:async()=>moved}),code('redirected'));
});

test('unsuccessful HTTP statuses fail without echoing response bodies',async()=>{
 for(const status of [401,403,404,500])await assert.rejects(verifyE2EDeployment(config,target,{
  fetchImpl:async()=>new Response('PRIVATE_RESPONSE_BODY',{status})
 }),error=>{assert.ok(!error.message.includes('PRIVATE_RESPONSE_BODY'));return code('http-status')(error);});
});

test('non-JSON MIME, malformed JSON and invalid UTF-8 fail with sanitized errors',async()=>{
 const variants=[
  new Response('<html>PRIVATE_HTML</html>',{headers:{'Content-Type':'text/html'}}),
  new Response('{PRIVATE_INVALID_JSON',{headers:{'Content-Type':'application/json'}}),
  new Response(new Uint8Array([255,255]),{headers:{'Content-Type':'application/json'}})
 ];
 for(const value of variants)await assert.rejects(verifyE2EDeployment(config,target,{fetchImpl:async()=>value}),error=>{
  assert.ok(!error.message.includes('PRIVATE_'));return code('non-json')(error);
 });
});

test('manifest size is bounded by declared length and actual UTF-8 bytes',async()=>{
 await assert.rejects(verifyE2EDeployment(config,target,{maxBodyBytes:512,
  fetchImpl:async()=>response(manifest(),{headers:{'Content-Type':'application/json','Content-Length':'1000000'}})
 }),code('body-too-large'));
 const bytes=new TextEncoder().encode('é'.repeat(300));assert.equal(bytes.byteLength,600);
 const stream=new ReadableStream({start(controller){controller.enqueue(bytes.slice(0,300));controller.enqueue(bytes.slice(300));controller.close();}});
 await assert.rejects(verifyE2EDeployment(config,target,{maxBodyBytes:512,
  fetchImpl:async()=>new Response(stream,{headers:{'Content-Type':'application/json','Content-Length':'1'}})
 }),code('body-too-large'));
});

test('timeout bounds a fetch that ignores abort and never settles',async()=>{
 let signal,calls=0;
 await assert.rejects(verifyE2EDeployment(config,target,{timeoutMs:20,fetchImpl:(_url,options)=>{
  calls++;signal=options.signal;return new Promise(()=>{});
 }}),code('timeout'));
 assert.equal(calls,1);assert.equal(signal.aborted,true);
});

test('the same deadline bounds stalled stream reads and cancels the reader',async()=>{
 let canceled=false;
 const stream=new ReadableStream({start(controller){controller.enqueue(new TextEncoder().encode('{'));},cancel(){canceled=true;}});
 await assert.rejects(verifyE2EDeployment(config,target,{timeoutMs:20,
  fetchImpl:async()=>new Response(stream,{headers:{'Content-Type':'application/json'}})
 }),code('timeout'));
 assert.equal(canceled,true);
});

test('transport errors do not expose arbitrary error details',async()=>{
 await assert.rejects(verifyE2EDeployment(config,target,{fetchImpl:async()=>{throw Error('PRIVATE_CREDENTIAL_OR_RESPONSE');}}),error=>{
  assert.ok(!error.message.includes('PRIVATE_'));return code('request-failed')(error);
 });
});

test('callers cannot disable timeout or body bounds',async()=>{
 let calls=0;const fetchImpl=async()=>{calls++;return response();};
 for(const options of [{timeoutMs:0},{timeoutMs:Infinity},{timeoutMs:15001},{maxBodyBytes:0},{maxBodyBytes:Infinity},{maxBodyBytes:16385}])
  await assert.rejects(verifyE2EDeployment(config,target,{fetchImpl,...options}),code('invalid-options'));
 assert.equal(calls,0);
});

test('CLI requires an explicit target and never falls back to production',()=>{
 const script=fileURLToPath(new URL('../scripts/staging-preflight.mjs',import.meta.url));
 const noTarget=spawnSync(process.execPath,[script],{env:{},encoding:'utf8',timeout:5000});
 assert.equal(noTarget.status,1);assert.match(noTarget.stderr,/\[usage\]/);assert.equal(noTarget.stdout,'');
 const noOptIn=spawnSync(process.execPath,[script,target],{env:{},encoding:'utf8',timeout:5000});
 assert.equal(noOptIn.status,1);assert.match(noOptIn.stderr,/\[not-enabled\]/);assert.equal(noOptIn.stdout,'');
 assert.ok(!noTarget.stderr.includes(PRODUCTION_SUPABASE_ORIGIN));assert.ok(!noOptIn.stderr.includes(config.publishableKey));
});
