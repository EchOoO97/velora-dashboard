// Read-only authenticated staging smoke; NEVER run against the production project.
// Does not create accounts, transactions, invitations, or change balances.
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolveDeployment} from './deployment-config.mjs';
import {runStagingPreflight} from './staging-preflight.mjs';

const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
function fault(code){const e=new Error(code);e.name='StagingAuthSmokeError';e.code=code;return e}
async function boundedJSON(resp,signal){
 if(!/^application\/json(?:\s*;|$)/i.test(resp.headers.get('content-type')||''))throw fault('invalid-json');
 const max=16384;let size=0,parts=[];
 const length=resp.headers.get('content-length');
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>max))throw fault('large-response');
 const reader=resp.body?.getReader?.();
 if(!reader)throw fault('invalid-json');
 try{
  while(true){
   if(signal.aborted)throw fault('timeout');
   const {done,value}=await reader.read();
   if(done)break;
   if(!(value instanceof Uint8Array))throw fault('invalid-json');
   size+=value.length;if(size>max)throw fault('large-response');
   parts.push(value);
  }
  const bytes=new Uint8Array(size);let p=0;
  for(const part of parts){bytes.set(part,p);p+=part.length}
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 }catch(e){if(e?.name==='StagingAuthSmokeError')throw e;throw fault(signal.aborted?'timeout':'invalid-json')}
 finally{try{await reader.cancel()}catch(_){}try{reader.releaseLock()}catch(_){}}
}

// This checks destination and scope before transmission. Only Auth can
// validate the signature and confirm the actual user.
function stagingSubject(token,origin){
 try{
  if(typeof token!=='string'||token.length<32||token.length>8192||
     !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token))return null;
  const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8'));
  return claims.iss===origin+'/auth/v1'&&claims.role==='authenticated'&&claims.aud==='authenticated'&&
   claims.is_anonymous!==true&&uuid(claims.sub)&&Number.isSafeInteger(claims.exp)&&claims.exp>Date.now()/1000
    ?claims.sub:null;
 }catch{return null}
}

export async function runStagingAuthSmoke(env,target,token,{fetchImpl=globalThis.fetch,timeoutMs=10000}={}){
 // The public deployment manifest is validated WITHOUT transmitting the access token.
 const setup=await runStagingPreflight(env,target,{fetchImpl,timeoutMs});
 const config=resolveDeployment(env);
 if(config.mode!=='staging'||!config.e2e||!config.configured||
  config.projectRef!==setup.projectRef||config.appOrigin!==setup.appOrigin)throw fault('unsafe-target');
 // An explicit test-user token is never persisted or included in output.
 const subject=stagingSubject(token,config.supabaseOrigin);
 if(!subject)throw fault('test-token-required');
 if(typeof fetchImpl!=='function'||!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>15000)throw fault('invalid-options');
 const origin=config.supabaseOrigin;
 async function get(route){
  const url=origin+route,ctrl=new AbortController();
  const timer=setTimeout(()=>ctrl.abort(),timeoutMs);
  try{
   const response=await fetchImpl(url,{method:'GET',headers:{
    Accept:'application/json',apikey:config.publishableKey,Authorization:'Bearer '+token,
    'Cache-Control':'no-store'
   },redirect:'error',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:ctrl.signal});
   if(ctrl.signal.aborted)throw fault('timeout');
   if(response.redirected||response.url&&response.url!==url||response.status>=300&&response.status<400)throw fault('redirected');
   if(response.status!==200)throw fault('unauthorized-or-unavailable');
   return await boundedJSON(response,ctrl.signal);
  }catch(e){if(e?.name==='StagingAuthSmokeError')throw e;throw fault(ctrl.signal.aborted?'timeout':'request-failed')}
  finally{clearTimeout(timer)}
 }
 const user=await get('/auth/v1/user');
 if(user?.id!==subject||user.is_anonymous===true||user?.role!=='authenticated')throw fault('unverified-user');
 const memberships=await get('/rest/v1/store_members?select=user_id,store_id,role,status&user_id=eq.'+user.id+'&limit=101');
 if(!Array.isArray(memberships)||memberships.length>100||
  new Set(memberships.map(m=>m?.store_id)).size!==memberships.length||
  memberships.some(m=>m?.user_id!==subject||!uuid(m.store_id)||!['owner','admin','cashier'].includes(m.role)||!['active','inactive'].includes(m.status)))throw fault('invalid-memberships');
 return Object.freeze({success:true,scope:'staging-auth-read-only',projectRef:setup.projectRef,
  roleSummary:Object.freeze({owner:memberships.filter(m=>m.role==='owner'&&m.status==='active').length,
   admin:memberships.filter(m=>m.role==='admin'&&m.status==='active').length,
   cashier:memberships.filter(m=>m.role==='cashier'&&m.status==='active').length})});
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  if(process.argv.length!==3)throw fault('usage');
  const r=await runStagingAuthSmoke(process.env,process.argv[2],process.env.VELORA_STAGING_TEST_ACCESS_TOKEN);
  console.log('PASS isolated staging authenticated read-only smoke: '+r.projectRef+'. No data changed.');
 }catch(e){console.error('BLOCKED isolated staging auth smoke: '+(e?.code||'request-failed')+'. No credentials shown.');process.exitCode=1}
}
