import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolveDeployment,assertE2ETarget} from './deployment-config.mjs';

// Deployment setup guard only. This does not sign in, invite users or submit transactions.
const MANIFEST_PATH='/velora-deployment.json';
const MANIFEST_FIELDS=Object.freeze(['schemaVersion','mode','configured','projectRef','supabaseOrigin','appOrigin','e2e','ownerInvitationsEnabled']);
const ERROR_MESSAGES=Object.freeze({
 'not-enabled':'Explicit VELORA_E2E=1 is required.',
 'invalid-configuration':'A complete isolated staging configuration is required.',
 'invalid-target':'The explicit target must match the isolated staging application.',
 'invalid-options':'Preflight limits must be finite and bounded.',
 'request-failed':'The staging manifest request failed.',
 'timeout':'The staging manifest request exceeded its deadline.',
 'redirected':'The staging manifest must not redirect.',
 'http-status':'The staging manifest did not return HTTP 200.',
 'non-json':'The staging manifest must be valid JSON.',
 'body-too-large':'The staging manifest exceeds the allowed size.',
 'manifest-mismatch':'The deployed manifest does not match the staging configuration.',
 'usage':'Usage: node scripts/staging-preflight.mjs <https origin>'
});
function blocked(code){
 const error=new Error(ERROR_MESSAGES[code]);error.name='StagingPreflightError';error.code=code;return error;
}
function safeCode(error){return Object.hasOwn(ERROR_MESSAGES,error?.code)?error.code:'request-failed';}
function assertManifest(manifest,config){
 const expected={schemaVersion:1,mode:'staging',configured:true,projectRef:config.projectRef,
  supabaseOrigin:config.supabaseOrigin,appOrigin:config.appOrigin,e2e:true,ownerInvitationsEnabled:false};
 if(!manifest||typeof manifest!=='object'||Array.isArray(manifest)||
    Object.keys(manifest).length!==MANIFEST_FIELDS.length||
    MANIFEST_FIELDS.some(field=>!Object.hasOwn(manifest,field)||manifest[field]!==expected[field]))
  throw blocked('manifest-mismatch');
}
async function readManifest(response,signal,maxBodyBytes){
 if(!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')||''))throw blocked('non-json');
 const length=response.headers.get('content-length');
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>maxBodyBytes))throw blocked('body-too-large');
 if(!response.body||typeof response.body.getReader!=='function')throw blocked('non-json');
 const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
 let bytes=0,text='';
 const cancel=()=>{try{Promise.resolve(reader.cancel()).catch(()=>{});}catch(_){}};
 signal.addEventListener('abort',cancel,{once:true});
 try{
  while(true){
   if(signal.aborted)throw blocked('timeout');
   const {done,value}=await reader.read();
   if(signal.aborted)throw blocked('timeout');
   if(done)break;
   if(!(value instanceof Uint8Array))throw blocked('non-json');
   bytes+=value.byteLength;
   if(bytes>maxBodyBytes){cancel();throw blocked('body-too-large');}
   text+=decoder.decode(value,{stream:true});
  }
  text+=decoder.decode();
  try{return JSON.parse(text);}catch(_){throw blocked('non-json');}
 }catch(error){
  if(error?.name==='StagingPreflightError')throw error;
  throw blocked(signal.aborted?'timeout':'non-json');
 }finally{
  signal.removeEventListener('abort',cancel);
  try{reader.releaseLock();}catch(_){}
 }
}

export async function verifyE2EDeployment(config,targetUrl,{fetchImpl=globalThis.fetch,timeoutMs=10000,maxBodyBytes=8192}={}){
 let origin;
 try{
  // The public manifest omits the key; this entry point requires a resolved build configuration.
  if(typeof config?.publishableKey!=='string')throw blocked('invalid-configuration');
  origin=assertE2ETarget(config,targetUrl);
  if(config.appOrigin!==origin||new URL(config.supabaseOrigin).origin!==config.supabaseOrigin)throw blocked('invalid-configuration');
 }catch(_){throw blocked('invalid-target');}
 if(typeof fetchImpl!=='function'||!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>15000||
    !Number.isInteger(maxBodyBytes)||maxBodyBytes<1||maxBodyBytes>16384)throw blocked('invalid-options');
 const expected=Object.freeze({projectRef:config.projectRef,supabaseOrigin:config.supabaseOrigin,appOrigin:origin});
 const url=origin+MANIFEST_PATH,controller=new AbortController();
 let timer,complete=false;
 const deadline=new Promise((_,reject)=>{
  timer=setTimeout(()=>{controller.abort();reject(blocked('timeout'));},timeoutMs);
 });
 const request=Promise.resolve().then(async()=>{
  const response=await fetchImpl(url,{
   method:'GET',headers:{Accept:'application/json','Cache-Control':'no-store'},
   credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal
  });
  if(controller.signal.aborted)throw blocked('timeout');
  if(response.redirected||response.status>=300&&response.status<400||response.url&&response.url!==url)throw blocked('redirected');
  if(response.status!==200)throw blocked('http-status');
  const manifest=await readManifest(response,controller.signal,maxBodyBytes);
  assertManifest(manifest,expected);
  return Object.freeze({ok:true,scope:'staging-deployment-setup-only',projectRef:expected.projectRef,appOrigin:origin});
 });
 try{const result=await Promise.race([request,deadline]);complete=true;return result;}
 catch(error){throw blocked(controller.signal.aborted?'timeout':safeCode(error));}
 finally{clearTimeout(timer);if(!complete)controller.abort();}
}

export async function runStagingPreflight(env,targetUrl,options={}){
 if(!env||env.VELORA_E2E!=='1')throw blocked('not-enabled');
 if(typeof targetUrl!=='string'||!targetUrl)throw blocked('invalid-target');
 let config;try{config=resolveDeployment(env);}catch(_){throw blocked('invalid-configuration');}
 return verifyE2EDeployment(config,targetUrl,options);
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  if(process.argv.length!==3)throw blocked('usage');
  const report=await runStagingPreflight(process.env,process.argv[2]);
  console.log('PASS staging deployment setup: '+report.projectRef+'. No authentication or transactions performed.');
 }catch(error){
  const code=safeCode(error);console.error('Staging preflight blocked ['+code+']: '+ERROR_MESSAGES[code]);process.exitCode=1;
 }
}
