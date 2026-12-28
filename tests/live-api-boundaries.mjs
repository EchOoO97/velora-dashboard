import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {randomUUID} from 'node:crypto';

// Explicit, bounded, read-only probes. No user credentials, registrations or writes.
export const ORIGIN='https://tmxdujzbhbygywxccoye.supabase.co';
const errorJSON=value=>value&&typeof value==='object'&&!Array.isArray(value)&&value.success!==true&&
 (typeof value.error==='string'||typeof value.message==='string')&&!Object.hasOwn(value,'card');
export function plan(){
 const specs=[];
 const add=(id,url,body,status,extra={})=>specs.push({id,url,body,status,...extra});
 const card='/functions/v1/get-customer-card';
 add('card-method',card,undefined,[405],{method:'GET',private:true});
 for(const [label,body] of [['empty',''],['json','{'],['null','null'],['array','[]'],['token','{"public_token":"invalid"}']])
  add('card-invalid-'+label,card,body,[400],{private:true});
 add('card-size',card,'x'.repeat(2049),[413],{private:true});
 add('card-byte-size',card,JSON.stringify({padding:'\u0627'.repeat(1500)}),[413],{private:true});
 const profile='/functions/v1/enrollment-profile';
 add('profile-method',profile,undefined,[405],{method:'GET',private:true});
 add('profile-invalid',profile,'{}',[400],{private:true});
 add('profile-missing-store',profile,JSON.stringify({store_slug:'velora-readonly-probe-'+randomUUID()}),[404],{private:true});
 // These functions are read-only. Empty input cannot identify a real store/member.
 for(const name of ['get-store-overview','store-analytics','store-launch-readiness','cashier-get-customer','list-transactions']){
  add(name+'-anonymous','/functions/v1/'+name,'{}',[401]);
  add(name+'-invalid-session','/functions/v1/'+name,'{}',[401],{invalidSession:true});
 }
 // limit=0 means this probe cannot retrieve customer/card rows even on unexpected grants.
 add('private-card-column','/rest/v1/wallet_cards?select=public_token&limit=0',undefined,[401,403],{method:'GET'});
 // Read-only RPC, not a monetary operation, not an invitation or registration.
 add('platform-summary-anonymous','/rest/v1/rpc/platform_operational_summary','{}',[401,403]);
 return specs;
}
async function boundedJSON(response){
 if(!response.body)throw Error('missing-json');
 const reader=response.body.getReader();let size=0,body='';const decoder=new TextDecoder();
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16384){await reader.cancel();throw Error('oversized-response')}body+=decoder.decode(value,{stream:true})}body+=decoder.decode();return JSON.parse(body)}
 finally{reader.releaseLock()}
}
export async function runChecks(key,fetcher=fetch){
 if(typeof key!=='string'||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))throw Error('Only a publishable API key is accepted');
 const report={started_at:new Date().toISOString(),scope:'live unauthenticated read-only API boundaries; not authenticated acceptance',checks:[]};
 const specs=plan();if(specs.length>30)throw Error('Probe budget exceeded');
 for(const s of specs){
  const url=new URL(s.url,ORIGIN);if(url.origin!==ORIGIN||url.username||url.password)throw Error('Origin is not allowlisted');
  const headers={'apikey':key,'Content-Type':'application/json','Cache-Control':'no-store'};
  if(s.invalidSession)headers.Authorization='Bearer velora-invalid-test-session';
  let r;
  try{r=await fetcher(url,{method:s.method||'POST',body:s.body,headers,redirect:'manual',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(15000)})}
  catch(_){report.blocked=true;report.checks.push({id:s.id,ok:false,reason:'network-or-timeout'});break}
  let payload=null;try{payload=await boundedJSON(r)}catch(_){}
  const reason=!s.status.includes(r.status)?'unexpected-status':!errorJSON(payload)?'unexpected-response-shape':
   s.private&&!/\bno-store\b/i.test(r.headers.get('cache-control')||'')?'missing-no-store':null;
  report.checks.push({id:s.id,status:r.status,ok:!reason,...(reason?{reason}:{})});
  // No response body, credential, private URL or personal record is logged.
 }
 report.planned=specs.length;report.passed=report.checks.filter(x=>x.ok).length;
 report.success=!report.blocked&&report.passed===report.planned;return report;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.env.VELORA_LIVE_READONLY!=='1')throw Error('Explicit VELORA_LIVE_READONLY=1 opt-in required');
 const source=readFileSync(new URL('../assets/enrollment.js',import.meta.url),'utf8');
 const match=source.match(/const KEY=['"](sb_publishable_[A-Za-z0-9_-]+)['"]/);
 if(!match)throw Error('Publishable frontend key not found; never substitute a server secret');
 const report=await runChecks(match[1]);console.log(JSON.stringify(report,null,2));
 if(!report.success)process.exitCode=report.blocked?2:1;
}
