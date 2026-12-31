import test from 'node:test';
import assert from 'node:assert/strict';
import {runStagingAuthSmoke} from '../scripts/staging-auth-smoke.mjs';
const env={
 VERCEL_ENV:'preview',VELORA_STAGING_SUPABASE_URL:'https://abcdefghijklmnopqrst.supabase.co',
 VELORA_STAGING_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_qa_staging_build',
 VELORA_STAGING_APP_ORIGIN:'https://velora-staging.example.invalid',
 VELORA_E2E:'1',VELORA_E2E_EXPECTED_PROJECT_REF:'abcdefghijklmnopqrst'
};
const target=env.VELORA_STAGING_APP_ORIGIN;
const userId='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',storeId='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
const fixtureToken=(changes={})=>'fixture.'+Buffer.from(JSON.stringify({
 iss:env.VELORA_STAGING_SUPABASE_URL+'/auth/v1',sub:userId,role:'authenticated',aud:'authenticated',
 exp:Math.floor(Date.now()/1000)+300,...changes
})).toString('base64url')+'.fixture';
const token=fixtureToken();
const manifest={schemaVersion:1,mode:'staging',configured:true,
 projectRef:'abcdefghijklmnopqrst',supabaseOrigin:env.VELORA_STAGING_SUPABASE_URL,
 appOrigin:target,e2e:true,ownerInvitationsEnabled:false};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
function transport({user={id:userId,role:'authenticated'},memberships=[{user_id:userId,store_id:storeId,role:'owner',status:'active'}],first=manifest,authStatus=200}={}){
 const requests=[];
 const fetchImpl=async(url,opts)=>{
  requests.push({url,method:opts.method,auth:opts.headers.Authorization||null,key:opts.headers.apikey||null,
    credentials:opts.credentials,redirect:opts.redirect,cache:opts.cache});
  if(url===target+'/velora-deployment.json')return json(first);
  if(url===env.VELORA_STAGING_SUPABASE_URL+'/auth/v1/user')return json(user,authStatus);
  if(url.startsWith(env.VELORA_STAGING_SUPABASE_URL+'/rest/v1/store_members?'))return json(memberships);
  throw Error('Unexpected request (test fixture)');
 };
 return {fetchImpl,requests};
}

test('authenticated staging smoke checks manifest before transmitting token; only safe GETs',async()=>{
 const t=transport();
 const result=await runStagingAuthSmoke(env,target,token,{fetchImpl:t.fetchImpl});
 assert.equal(result.success,true);assert.equal(result.scope,'staging-auth-read-only');
 assert.equal(result.roleSummary.owner,1);
 assert.equal(t.requests.length,3);
 assert.equal(t.requests[0].auth,null);assert.equal(t.requests[0].key,null);
 assert.ok(t.requests.slice(1).every(r=>r.auth==='Bearer '+token&&r.key===env.VELORA_STAGING_SUPABASE_PUBLISHABLE_KEY));
 assert.ok(t.requests.every(r=>r.method==='GET'&&r.redirect==='error'&&r.credentials==='omit'));
 assert.ok(!JSON.stringify(result).includes(token)&&!JSON.stringify(result).includes(userId));
});
test('production, missing E2E and wrong manifest block before token request',async()=>{
 for(const variant of [
  [{...env,VELORA_STAGING_SUPABASE_URL:'https://tmxdujzbhbygywxccoye.supabase.co'},manifest],
  [{...env,VELORA_E2E:'0'},manifest],
  [env,{...manifest,projectRef:'zyxwvutsrqponmlkjihg'}]
 ]){
  const t=transport({first:variant[1]});
  await assert.rejects(()=>runStagingAuthSmoke(variant[0],target,token,{fetchImpl:t.fetchImpl}));
  assert.ok(t.requests.every(r=>r.auth===null),'credentials must not be sent when staging preflight fails');
 }
});
test('missing or invalid token never reaches authenticated endpoints',async()=>{
 for(const bad of ['',null,'short',token+'\n']){
  const t=transport();
  await assert.rejects(()=>runStagingAuthSmoke(env,target,bad,{fetchImpl:t.fetchImpl}),e=>e.code==='test-token-required');
  assert.equal(t.requests.length,1);assert.equal(t.requests[0].auth,null);
 }
});
test('401, invalid identity and invalid memberships fail without leaked credentials',async()=>{
 for(const options of [
  {authStatus:401},{user:{id:userId,role:'anon'}},{memberships:[{user_id:userId,store_id:'not-uuid',role:'owner',status:'active'}]},
  {memberships:{fake:'array'}},{memberships:[{user_id:userId,store_id:storeId,role:'superadmin',status:'active'}]}
 ]){
  const t=transport(options);
  await assert.rejects(()=>runStagingAuthSmoke(env,target,token,{fetchImpl:t.fetchImpl}),e=>e.name==='StagingAuthSmokeError');
 }
});
test('read-only smoke accepts an authenticated user with zero memberships',async()=>{
 const t=transport({memberships:[]});
 const r=await runStagingAuthSmoke(env,target,token,{fetchImpl:t.fetchImpl});
 assert.deepEqual(r.roleSummary,{owner:0,admin:0,cashier:0});
});

test('reject wrong-project, expired, anonymous and privileged tokens before Auth',async()=>{
 for(const claims of [{iss:'https://wrong.example.invalid/auth/v1'},{exp:0},{is_anonymous:true},
  {role:'service_role'},{aud:'other'},{sub:null}]){
  const t=transport();
  await assert.rejects(runStagingAuthSmoke(env,target,fixtureToken(claims),t),{code:'test-token-required'});
  assert.deepEqual(t.requests.map(r=>r.auth),[null]);
 }
});
test('require Auth subject and unique own memberships within the bounded result',async()=>{
 const row={user_id:userId,store_id:storeId,role:'cashier',status:'active'};
 for(const options of [{user:{id:storeId,role:'authenticated'}},{memberships:[{...row,user_id:storeId}]},
  {memberships:[row,row]},{memberships:[{...row,status:'suspended'}]},
  {memberships:Array.from({length:101},(_,i)=>({...row,store_id:storeId.slice(0,-3)+String(i).padStart(3,'0')}))}]){
  const t=transport(options);
  await assert.rejects(runStagingAuthSmoke(env,target,token,t),{code:options.user?'unverified-user':'invalid-memberships'});
  if(options.user)assert.equal(t.requests.length,2);
  else assert.match(t.requests[2].url,/limit=101$/);
 }
});
