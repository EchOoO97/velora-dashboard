/* Test-only Auth facade. Synthetic credentials; never contacts Supabase or a CDN. */
(() => {
'use strict';
const cases=['valid','missing','duplicate','query-token','wrong-type','unsafe-token','provider-error','history-failure','sdk-failure','sdk-timeout','session-error','user-error','validation','weak-password','double-submit','identity-change','uncertain','malformed-success','deadline','cleanup-error','late-verify','late-save','restored-page','unsafe-email','request-policy'];
const index=Number(new URL(location.href).searchParams.get('__qa_index')||0),name=cases[index];
const access='eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJxYSJ9.c2ln',refresh='qa-refresh-token';
const q=window.__ownerQA={cases,index,name,calls:[],errors:[],loads:[],options:null,release:null,network:[],saved:0};
addEventListener('error',e=>q.errors.push(e.message));addEventListener('unhandledrejection',()=>q.errors.push('Unhandled rejection'));
const originalSet=window.setTimeout;
window.setTimeout=(fn,ms,...args)=>originalSet(fn,ms===15000||ms===4000?180:ms,...args);
let hash='access_token='+access+'&refresh_token='+refresh+'&type=invite',query='';
if(name==='missing')hash='';
if(name==='duplicate')hash+='&access_token='+access;
if(name==='query-token')query='?refresh_token=duplicate';
if(name==='wrong-type')hash=hash.replace('type=invite','type=recovery');
if(name==='unsafe-token')hash=hash.replace(access,'not-a-jwt');
if(name==='provider-error')hash+='&error_description=SENSITIVE_AUTH_DEBUG';
history.replaceState(null,'','/owner-activate.html'+query+(hash?'#'+hash:''));
if(name==='history-failure')history.replaceState=()=>{throw Error('blocked')};
localStorage.setItem('__unrelated_auth','retained');sessionStorage.setItem('__unrelated_tab','retained');
q.initialLocal=JSON.stringify(Object.entries(localStorage));
window.fetch=async(url,opts)=>{q.network.push({url:String(url),method:opts.method||'GET',cache:opts.cache,credentials:opts.credentials,referrerPolicy:opts.referrerPolicy,redirect:opts.redirect,signal:opts.signal});return new Response('{}',{status:200,headers:{'Content-Type':'application/json'}})};
const goodUser=()=>({id:'qa-owner',email:name==='unsafe-email'?'<img src=x onerror=alert(1)>'+'verylong'.repeat(30)+'@example.invalid':'qa@example.invalid'});
const mock={createClient(url,key,options){
 q.options=options;q.createLocation=location.href;
 const item={auth:{
  async setSession(values){q.calls.push({method:'setSession',values});if(name==='session-error')return {error:{message:'SENSITIVE_AUTH_DEBUG'}};return {data:{session:{user:goodUser()}},error:null}},
  async getUser(){
   q.calls.push({method:'getUser'});const times=q.calls.filter(x=>x.method==='getUser').length;
   if(name==='late-verify')return new Promise(resolve=>{q.release=()=>resolve({data:{user:goodUser()}})});
   if(name==='user-error')return {error:{message:'SENSITIVE_AUTH_DEBUG'}};
   if(name==='identity-change'&&times>1)return {data:{user:{id:'wrong-account'}}};
   if(name==='request-policy')await options.global.fetch(url+'/auth/v1/user',{method:'GET'});
   return {data:{user:goodUser()},error:null};
  },
  async updateUser(values){
   q.calls.push({method:'updateUser',values});q.saved++;
   if(name==='weak-password'&&q.saved===1)return {error:{status:422,code:'weak_password',message:'SENSITIVE_AUTH_DEBUG'}};
   if(name==='double-submit'||name==='late-save')return new Promise(resolve=>{q.release=()=>resolve({data:{user:goodUser()},error:null})});
   if(name==='uncertain')throw Error('SENSITIVE_AUTH_DEBUG');
   if(name==='malformed-success')return {data:{},error:null};
   if(name==='deadline')return new Promise(()=>{});
   return {data:{user:goodUser()},error:null};
  },
  async signOut(opts){q.calls.push({method:'signOut',opts});return name==='cleanup-error'?{error:{message:'SENSITIVE_AUTH_DEBUG'}}:{error:null};}
 }};
 return item;
}};
const append=document.head.append.bind(document.head);
document.head.append=(...items)=>{
 for(const item of items){
  if(item instanceof HTMLScriptElement&&item.src.startsWith('https://cdn.jsdelivr.net/')){
   q.loads.push({url:item.src,location:location.href});
   if(name==='sdk-timeout')continue;
   originalSet(()=>{if(name==='sdk-failure')item.onerror?.();else{window.supabase=mock;item.onload?.();}},0);
  }else append(item);
 }
};
})();
