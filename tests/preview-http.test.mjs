import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectPreview,previewOrigin} from './preview-http.mjs';
const origin='https://velora-dashboard-git-velora-full-source-handoff-echooo97.vercel.app';
const env=mode=>({schemaVersion:1,mode,configured:mode==='staging',projectRef:mode==='staging'?'abcdefghijklmnopqrst':null,
 supabaseOrigin:mode==='staging'?'https://abcdefghijklmnopqrst.supabase.co':null,appOrigin:null,e2e:false,ownerInvitationsEnabled:false});
function mock(mode,{leak=false,redirect=false,expose=false}={}){
 const fetcher=async(url,options)=>{
  assert.equal(options.method,'GET');assert.equal(options.credentials,'omit');assert.equal(options.redirect,'manual');
  const path=url.pathname;
  if(path.startsWith('/wallet/')||path.startsWith('/backend/')||path.startsWith('/tests/'))
   return new Response(expose?'secret source':'', {status:expose?200:404});
  const manifest=env(mode);
  const content=path==='/velora-deployment.json'?JSON.stringify(manifest):
   path==='/'||path==='/velora-home.html'?
    '<html>id="designForm" velora-home.js QR تجريبي غير قابل للمسح</html>':
   mode==='blocked'?
    '<main data-velora-deployment="blocked">No connection</main>':
    '<html>Staging tenant '+manifest.projectRef+'</html>';
  const headerCsp=path==='/'||path==='/velora-home.html'?
   "default-src 'none'; script-src 'self'; connect-src 'none'; form-action 'none'; frame-ancestors 'none'":
   mode==='blocked'?
   "default-src 'none'; script-src 'none'; connect-src 'none'; frame-ancestors 'none'":
   "default-src 'none'; script-src 'self'; connect-src https://abcdefghijklmnopqrst.supabase.co; frame-ancestors 'none'";
  const response=new Response(leak&&path==='/card.html'?content+' '+ 'tmxdujzbhbygywxccoye':content,
   {status:redirect&&path==='/'?302:200,
    headers:{'referrer-policy':'no-referrer','x-content-type-options':'nosniff',
     'x-frame-options':'DENY','cache-control':'no-store','content-security-policy':headerCsp}});
  Object.defineProperty(response,'url',{value:url.href});return response;
 };
 return fetcher;
}
test('preview URL must be explicitly selected, HTTPS canonical and Vercel-scoped',()=>{
 assert.equal(previewOrigin(origin),origin);
 for(const bad of [
  '', 'https://velora-dashboard-nine.vercel.app','https://vercel.com',
  'https://velora-dashboard-attacker.vercel.app',
  'http://velora-dashboard-qa-echooo97.vercel.app',
  'https://user:pass@velora-dashboard-qa-echooo97.vercel.app',
  'https://velora-dashboard-qa-echooo97.vercel.app@attacker.invalid',
  'https://velora-dashboard-qa-echooo97.vercel.app.card-test.invalid',
  origin+'/index.html',origin+'/?foo=bar',origin+'/#token=secret'
 ])assert.throws(()=>previewOrigin(bad));
});
test('read-only blocked preview validates marketing designer and noninteractive operational pages',async()=>{
 const result=await inspectPreview(origin,mock('blocked'));
 assert.equal(result.mode,'blocked');assert.equal(result.origin,origin);
 assert.match(result.scope,/no authenticated acceptance/);
});
test('read-only isolated staging preview uses a different project, protected admin and current public marketing',async()=>{
 const result=await inspectPreview(origin,mock('staging'));
 assert.equal(result.mode,'staging');assert.ok(result.passed>5);
});
test('refuses unsafe state, redirects, exposed source and production references',async()=>{
 await assert.rejects(()=>inspectPreview(origin,mock('blocked',{redirect:true})),/HTTP 200/);
 await assert.rejects(()=>inspectPreview(origin,mock('blocked',{expose:true})),/must never be published/);
 await assert.rejects(()=>inspectPreview(origin,mock('staging',{leak:true})),/production project reference/);
});

test('rejects oversized streaming preview before consuming an unbounded response',async()=>{
 let cancelled=false, chunks=0;
 const fetcher=async(url,options)=>{
  const stream=new ReadableStream({
   pull(controller){chunks++;controller.enqueue(new Uint8Array(600000));},
   cancel(){cancelled=true;}
  });
  const response=new Response(stream,{status:200,headers:{
   'referrer-policy':'no-referrer','x-content-type-options':'nosniff',
   'x-frame-options':'DENY','cache-control':'no-store'
  }});
  Object.defineProperty(response,'url',{value:url.href});
  return response;
 };
 await assert.rejects(()=>inspectPreview(origin,fetcher),/response exceeds size limit/);
 assert.ok(chunks<=3,'response must be stopped after reaching size bound');
 assert.equal(cancelled,true,'oversized stream must be cancelled');
});
