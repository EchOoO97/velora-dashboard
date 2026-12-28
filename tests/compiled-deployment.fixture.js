/* CDP preload for exact compiled artifacts. Every service is synthetic and offline. */
(() => {
 'use strict';
 const expected=window.__compiledExpected;
 const qa=window.__compiledQA={clients:[],requests:[],auth:[],functions:[],errors:[],confirmations:0};
 const assert=(value,message)=>{if(!value)throw Error(message)};
 const wait=async(fn,label)=>{for(let i=0;i<300;i++){if(fn())return;await new Promise(r=>setTimeout(r,10))}throw Error('Timed out: '+label)};
 const pause=()=>new Promise(r=>setTimeout(r,40));
 addEventListener('error',event=>qa.errors.push(event.message));
 addEventListener('unhandledrejection',event=>qa.errors.push(String(event.reason?.message||event.reason)));
 window.confirm=()=>{qa.confirmations++;return true};
 const owner={id:'qa-config-owner',email:'qa-config@example.invalid'};
 const unexpected=()=>{throw Error('Unexpected data access in compiled configuration fixture')};
 const provider=window.supabase?.createClient;
 window.supabase={createClient(url,key,options){
  qa.clients.push({url,key});
  assert(expected.mode==='staging','blocked output must not initialize an SDK');
  assert(url===expected.supabaseOrigin&&key===expected.publishableKey,'SDK must use the exact configured staging origin and public key');
  const client=provider?provider(url,key,options):{
   from:unexpected,rpc:unexpected,functions:{invoke:unexpected},auth:{
    getSession:async()=>{qa.auth.push('getSession');return {data:{session:null},error:null}},
    onAuthStateChange:listener=>{queueMicrotask(()=>listener('INITIAL_SESSION',null));return {data:{subscription:{unsubscribe(){}}}}},
    setSession:async()=>{qa.auth.push('setSession');return {data:{session:{user:owner}},error:null}},
    getUser:async()=>{qa.auth.push('getUser');return {data:{user:owner},error:null}},
    signInWithPassword:unexpected,updateUser:unexpected,signOut:async()=>({error:null})
   }
  };
  client.functions.invoke=async name=>{qa.functions.push(name);throw Error('No function mutation is allowed in compiled configuration fixture')};
  return client;
 }};
 window.QRCode=function(host){const el=document.createElement('span');el.textContent='QA QR placeholder';host.append(el)};
 window.QRCode.CorrectLevel={M:0};
 window.WebSocket=function(){throw Error('Unexpected WebSocket in compiled configuration fixture')};
 window.fetch=async(input,options={})=>{
  const target=new URL(String(input),location.href),headers=new Headers(options.headers);
  qa.requests.push({origin:target.origin,path:target.pathname,method:options.method,apikey:headers.get('apikey'),authorization:headers.get('authorization')});
  assert(expected.mode==='staging','blocked output must not make an API request');
  assert(target.origin===expected.supabaseOrigin&&!target.search&&!target.hash,'fetch must target the exact configured staging backend');
  assert(headers.get('apikey')===expected.publishableKey,'fetch must use the configured public key');
  assert(options.method==='POST','compiled consumer must retain its POST API contract');
  assert(options.cache==='no-store'&&options.credentials==='omit'&&options.referrerPolicy==='no-referrer','compiled consumer must retain private request settings');
  let body;
  if(target.pathname==='/functions/v1/enrollment-profile'){
   assert(headers.get('authorization')===null,'public profile request must not add a user credential');
   body={success:true,profile:{store_name:'QA Configuration Store',logo_url:'',branding:{program_title:'QA Configuration Loyalty',background_color:'#18382F',text_color:'#FFFFFF',accent_color:'#E8BD71',reward_text:'QA'},mode:'points',points_rate:2,currency:'EGP'}};
  }else if(target.pathname==='/functions/v1/get-customer-card'){
   assert(headers.get('authorization')==='Bearer '+expected.publishableKey,'card keeps its publishable Authorization header');
   body={success:true,card:{store_name:'QA Configuration Store',customer_name:'QA Configuration Member',serial_number:'QA-CONFIG',points_balance:17,points_enabled:true}};
  }else throw Error('Unexpected configured API path');
  return new Response(JSON.stringify(body),{status:200,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
 };
 async function checkInvitationGuard(){
  await wait(()=>document.querySelector('#nav [data-page="stores"]')&&document.getElementById('adminApp')?.hidden===false,'compiled admin ready');
  document.querySelector('#nav [data-page="stores"]').click();
  let panel;await wait(()=>{panel=[...document.querySelectorAll('details')].find(el=>el.querySelector('summary')?.textContent==='دعوة مالك متجر');return panel?.querySelector('form')},'staged invitation form');
  panel.open=true;
  panel.querySelector('input[type="text"]').value='QA Stage Owner';panel.querySelector('input[type="email"]').value='qa-stage@example.invalid';
  panel.querySelector('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
  await wait(()=>panel.textContent.includes('إرسال دعوات المالك غير مفعّل في بيئة الاختبار.'),'staging invitation denial');
  assert(qa.functions.length===0&&qa.confirmations===0,'staging invitation must stop before confirmation or provider invocation');
 }
 addEventListener('DOMContentLoaded',()=>{void (async()=>{
  const checks=[];
  try{
   if(expected.mode==='blocked'){
    await pause();
    assert(document.querySelector('#velora-preview-blocked[data-velora-deployment="blocked"]'),'blocked artifact must show its setup notice');
    assert(!document.querySelector('script,form,input,button,iframe,img'),'blocked artifact must not contain operational or external elements');
    assert(qa.clients.length===0&&qa.requests.length===0&&qa.auth.length===0&&qa.functions.length===0,'blocked artifact must not initialize or call a backend');
    checks.push('unconfigured route is inert and makes no provider request');
   }else{
    const direct=expected.page==='register.html'||expected.page==='card.html';
    await wait(()=>direct?qa.requests.length===1:qa.clients.length===1,'configured provider boundary');await pause();
    assert(direct?qa.clients.length===0:qa.requests.length===0,'consumer must retain its provider boundary');
    if(expected.page==='register.html')assert(qa.requests[0].path==='/functions/v1/enrollment-profile','enrollment must use its configured API');
    if(expected.page==='card.html')assert(qa.requests[0].path==='/functions/v1/get-customer-card','card must use its configured API');
    if(expected.page==='owner-activate.html'){
     await wait(()=>document.getElementById('status')?.dataset.state==='ready','configured owner activation');
     assert(location.search===''&&location.hash==='','activation must scrub invitation credentials');
     assert(qa.auth.includes('setSession')&&qa.auth.includes('getUser'),'activation must verify the synthetic owner');
    }
    checks.push('compiled consumer uses only the exact configured staging backend and key');
    if(expected.page==='index.html'){await checkInvitationGuard();checks.push('staged invitation is blocked before provider invocation')}
   }
   assert(!qa.errors.length,qa.errors.join('; '));
   assert(document.documentElement.scrollWidth<=innerWidth+1,'compiled page horizontal overflow');
   const out=document.createElement('pre');out.id='qa-result';out.hidden=true;out.textContent=JSON.stringify({success:true,checks,viewport:innerWidth});document.body.append(out);
  }catch(error){const out=document.createElement('pre');out.id='qa-result';out.hidden=true;out.textContent=JSON.stringify({success:false,error:error.message,checks,errors:qa.errors});document.body.append(out)}
 })()},{once:true});
})();
