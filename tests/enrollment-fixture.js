/* Test-only public API mock; no requests or registrations reach Supabase. */
(() => {
'use strict';
const token='b'.repeat(32);
const qa=window.__enrollQA={log:[],errors:[],aborts:0,nextProfile:null,nextSignup:null,holds:[],copied:[],clipboardFail:false};
window.addEventListener('error',event=>qa.errors.push(event.message));
window.addEventListener('unhandledrejection',event=>qa.errors.push(String(event.reason)));
const originalTimeout=window.setTimeout.bind(window);
window.setTimeout=(fn,ms,...args)=>originalTimeout(fn,ms===15000?200:ms,...args);
qa.profile={store_name:'QA Coffee',logo_url:'',branding:{program_title:'Coffee Club',background_color:'#18382F',text_color:'#FFFFFF',accent_color:'#E8BD71',reward_text:'QA reward'},mode:'hybrid',points_rate:2,currency:'EGP',stamps_required:10,stamp_reward:'Coffee'};
Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{if(qa.clipboardFail)throw Error('PRIVATE_CLIPBOARD_DIAGNOSTIC');qa.copied.push(value)}}});
window.confirm=()=>true;
window.fetch=async(url,options)=>{
 const name=String(url).split('/').pop();if(!['enrollment-profile','register-customer'].includes(name))throw Error('Unexpected network request');
 const request={name,body:JSON.parse(options.body),cache:options.cache,credentials:options.credentials,referrerPolicy:options.referrerPolicy,method:options.method};qa.log.push(request);
 const isProfile=name==='enrollment-profile',slot=isProfile?'nextProfile':'nextSignup',config=qa[slot]||{};qa[slot]=null;
 const finish=()=>{
  if(config.network)throw Error('PRIVATE_NETWORK_DIAGNOSTIC');
  const code=config.status??(isProfile?200:201),body=config.body??(isProfile?{success:true,profile:structuredClone(qa.profile)}:{success:true,public_token:token,store_name:'QA Coffee'});
  return {ok:code>=200&&code<300,status:code,json:async()=>{if(config.malformed)throw Error('PRIVATE_JSON_DIAGNOSTIC');return body}};
 };
 if(config.hold)return new Promise((resolve,reject)=>{
  const release=()=>{try{resolve(finish())}catch(error){reject(error)}};qa.holds.push(release);
  options.signal.addEventListener('abort',()=>{qa.aborts++;if(!config.ignoreAbort)reject(new DOMException('Aborted','AbortError'))},{once:true});
 });
 return finish();
};
})();
