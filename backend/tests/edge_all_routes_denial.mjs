// Local-only negative authorization sweep of ALL protected Velora Edge routes.
// No authenticated tokens, no account/user data and no writes. Generated from
// the deployed-function manifest so newly added routes cannot escape QA.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {localStatus} from './write_local_edge_env.mjs';
const {api,anon}=localStatus();
if(api!=='http://127.0.0.1:54321')throw Error('Non-local host forbidden');
const manifest=JSON.parse(readFileSync(new URL('../supabase/deployed-function-manifest.json',import.meta.url),'utf8'));
const publicEndpoints=new Set(['enrollment-profile','get-customer-card','register-customer']);
const protectedEndpoints=manifest.functions.filter(f=>!publicEndpoints.has(f.name));
assert.equal(protectedEndpoints.length,49,'Protected inventory has changed; audit before running');
let count=0;
async function request(slug,method,token){
 const headers={apikey:anon,Accept:'application/json','Content-Type':'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 const url=api+'/functions/v1/'+slug;
 const payload=slug==='manage-points-adjustment'?JSON.stringify({store_id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',request_id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',action:'status'}):'{}';
 const reply=await fetch(url,{method,headers,body:method==='POST'?payload:undefined,
  redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(30000)});
 assert.equal(reply.url,url,'Redirect was not allowed');
 const body=(await reply.text()).slice(0,500);
 return {status:reply.status,body};
}
async function checkOne(fn){
 const get=await request(fn.name,'GET');
 const allowedGet=fn.verify_jwt?[401,405]:[405];
 assert.ok(allowedGet.includes(get.status),fn.name+' allowed unauthenticated GET: '+get.status);
 const missing=await request(fn.name,'POST');
 assert.equal(missing.status,401,fn.name+' allowed missing auth: '+missing.status);
 const bogus=await request(fn.name,'POST','definitely-not-a-valid-session-token');
 assert.equal(bogus.status,401,fn.name+' accepted invalid user token: '+bogus.status);
 count+=3;
 console.log('PASS '+fn.name+': GET denied and both empty/invalid JWT requests denied');
}
// Bound concurrency to limit local Deno cold starts and avoid resource exhaustion.
let next=0;
async function worker(){
 while(next<protectedEndpoints.length){
  const f=protectedEndpoints[next++];
  await checkOne(f);
 }
}
await Promise.all(Array.from({length:3},()=>worker()));
console.log('PASS local Edge unauthenticated negative sweep: '+count+' checks across '+protectedEndpoints.length+' protected functions, 0 writes.');
