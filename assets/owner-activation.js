/* Isolated invite activation. No persistent sessions, automatic retries or store-role writes. */
(() => {
'use strict';
const $=id=>document.getElementById(id);
const API='https://tmxdujzbhbygywxccoye.supabase.co';
const KEY='sb_publishable_D91tjBXNzor_RRbIwjr1Sg_0fwGfwg6';
const SDK='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0';
const DEADLINE=15000;
const copy={
 invalid:'رابط الدعوة غير صالح أو انتهت صلاحيته. اطلب دعوة جديدة من إدارة Velora.',
 checking:'جارٍ التحقق من الدعوة...',
 ready:'اختر كلمة مرور قوية من 12 حرفًا على الأقل. تفعيل الحساب لا يفعل المتجر تلقائيًا.',
 validation:'كلمة المرور لازم تكون من 12 إلى 256 حرفًا ومتطابقة.',
 saving:'جارٍ حفظ كلمة المرور...',
 rejected:'لم تطابق كلمة المرور شروط الحماية. اختر كلمة أخرى وأعد المحاولة يدويًا.',
 unavailable:'تعذر التحقق من الدعوة. افتح رابط البريد مجددًا بعد تحسن الاتصال، أو اطلب دعوة جديدة.',
 uncertain:'تعذر تأكيد الحفظ؛ قد تكون كلمة المرور اتغيرت. جرب تسجيل الدخول بالكلمة الجديدة، أو تواصل مع إدارة Velora. لن نعيد الحفظ تلقائيًا.',
 success:'تم إعداد كلمة المرور. سجل الدخول بنفسك؛ وصولك للمتجر يعتمد على الصلاحيات وتفعيل النشاط.',
 cleanup:'تم الحفظ، لكن تعذر تأكيد إنهاء جلسة الدعوة على الخادم. أغلق الصفحة وسجل الدخول مجددًا.',
 closed:'تم إغلاق جلسة التفعيل على هذه الصفحة. استخدم صفحة الدخول، أو افتح دعوة صالحة من البريد.'
};
let stage='checking',epoch=0,client=null,userId=null,active=null,disposed=false;
const english={
 invalid:'This invitation is invalid or expired. Ask Velora for a new invitation.',
 checking:'Checking invitation…',
 ready:'Choose a strong password with at least 12 characters. Your store needs separate activation.',
 validation:'Enter matching passwords of 12 to 256 characters.',
 saving:'Saving password…',
 rejected:'This password does not meet the security requirements. Choose another and try again.',
 unavailable:'Could not verify this invitation. Reopen the email link when connected or request a new invitation.',
 uncertain:'Your password may have changed. Try signing in with the new password or contact Velora. We will not retry automatically.',
 success:'Password saved. Sign in to continue. Store access depends on permissions and activation.',
 cleanup:'Password saved. We could not confirm that the invitation session ended. Close this page and sign in again.',
 closed:'This activation session has ended. Sign in or open a valid invitation from your email.'
};
const labels=[
 ['h1','Activate owner account'],['label[for=password]','New password'],['label[for=confirm]','Confirm password'],
 ['#passwordHelp','Use at least 12 characters. Keep your password and invitation link private.'],
 ['#submit','Save password'],['#reveal','Show password'],['#login','Sign in to the store dashboard'],
 ['.notice','This invitation sets up your account. Velora manages store ownership and activation.']
].map(([selector,en])=>{const el=document.querySelector(selector);return {el,en,ar:el.textContent}});
let inEnglish=false,messageKey='checking';
$('language').addEventListener('click',()=>{
 inEnglish=!inEnglish;
 document.documentElement.lang=inEnglish?'en':'ar';
 document.documentElement.dir=inEnglish?'ltr':'rtl';
 for(const {el,en,ar} of labels)el.textContent=inEnglish?en:ar;
 document.title='Velora | '+labels[0].el.textContent;
 $('language').lang=inEnglish?'ar':'en';
 $('language').textContent=inEnglish?'العربية':'English';
 $('status').textContent=(inEnglish?english:copy)[messageKey];
});
const memory=new Map();
function status(kind,text,bad=false){stage=kind;$('status').dataset.state=kind;messageKey=Object.keys(copy).find(key=>copy[key]===text);$('status').textContent=inEnglish?english[messageKey]:text;$('status').className=bad?'error':'message';}
function wipePasswords(){for(const id of ['password','confirm']){$(id).value='';$(id).type='password';}$('reveal').setAttribute('aria-pressed','false');}
function lock(value){for(const id of ['password','confirm','submit','reveal'])$(id).disabled=value;$('form').setAttribute('aria-busy',String(value));}
function terminal(kind,text,bad=true){epoch++;active?.abort();active=null;memory.clear();client=null;userId=null;wipePasswords();lock(true);$('account').textContent='';$('form').hidden=true;$('login').hidden=false;status(kind,text,bad);}
function parseInvite(){
 const fragment=new URLSearchParams(location.hash.slice(1)),query=new URLSearchParams(location.search);
 if(location.hash.length+location.search.length>32768)return null;
 const sensitive=['access_token','refresh_token','type','token_type','code','token_hash','error','error_code','error_description'];
 if(sensitive.some(k=>query.has(k))||['error','error_code','error_description','code','token_hash'].some(k=>fragment.has(k)))return null;
 if(['access_token','refresh_token','type'].some(k=>fragment.getAll(k).length!==1)||fragment.getAll('token_type').length>1)return null;
 const access=fragment.get('access_token'),refresh=fragment.get('refresh_token');
 if(fragment.get('type')!=='invite'||(fragment.has('token_type')&&fragment.get('token_type').toLowerCase()!=='bearer'))return null;
 // Syntax checks are not token verification. Auth getUser is authoritative.
 if(!access||access.length>16384||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(access)||!refresh||refresh.length>4096||!/^[A-Za-z0-9._~-]+$/.test(refresh))return null;
 return {access_token:access,refresh_token:refresh};
}
async function bounded(fn,ms=DEADLINE){
 const controller=new AbortController();active=controller;
 let timer;const stopped=new Promise((_,reject)=>{
  controller.signal.addEventListener('abort',()=>reject(Error('Operation ended')),{once:true});
  timer=setTimeout(()=>controller.abort(),ms);
 });
 try{return await Promise.race([Promise.resolve().then(fn),stopped]);}
 finally{clearTimeout(timer);if(active===controller)active=null;}
}
async function authFetch(url,options={}){
 const target=new URL(typeof url==='string'?url:url.url||String(url));
 if(disposed||!active||active.signal.aborted||target.origin!==API||!target.pathname.startsWith('/auth/v1/'))throw Error('Request unavailable');
 const controller=new AbortController(),signals=[active.signal,options.signal].filter(Boolean),abort=()=>controller.abort();
 for(const signal of signals){if(signal.aborted)controller.abort();signal.addEventListener('abort',abort,{once:true});}
 try{return await fetch(url,{...options,signal:controller.signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});}
 finally{for(const signal of signals)signal.removeEventListener('abort',abort);}
}
async function sdk(){
 if(window.supabase?.createClient)return window.supabase;
 const script=document.createElement('script');script.src=SDK;script.referrerPolicy='no-referrer';script.async=true;
 try{
  await bounded(()=>new Promise((resolve,reject)=>{script.onload=()=>window.supabase?.createClient?resolve():reject(Error('SDK unavailable'));script.onerror=()=>reject(Error('SDK unavailable'));document.head.append(script);}));
  return window.supabase;
 }finally{script.onload=null;script.onerror=null;script.remove();}
}
async function boot(){
 let credentials=parseInvite();
 try{history.replaceState(null,'',location.pathname);}catch(_){credentials=null;terminal('invalid',copy.invalid);return;}
 if(!credentials){terminal('invalid',copy.invalid);return;}
 const ticket=epoch;status('checking',copy.checking);
 try{
  const library=await sdk();if(disposed||ticket!==epoch)return;
  const scoped=library.createClient(API,KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'velora-owner-activation',storage:{getItem:k=>memory.get(k)||null,setItem:(k,v)=>{if(!disposed&&client)memory.set(k,v)},removeItem:k=>memory.delete(k)}},global:{fetch:authFetch}});
  client=scoped;
  const session=await bounded(()=>scoped.auth.setSession(credentials));credentials=null;
  if(disposed||ticket!==epoch)return;if(session?.error)throw Error('Session unavailable');
  const verified=await bounded(()=>scoped.auth.getUser());
  if(disposed||ticket!==epoch)return;
  if(verified?.error||typeof verified?.data?.user?.id!=='string'||!verified.data.user.id)throw Error('User unavailable');
  userId=verified.data.user.id;const email=verified.data.user.email;
  $('account').textContent=typeof email==='string'?email.slice(0,254):'';$('form').hidden=false;lock(false);status('ready',copy.ready);
 }catch(_){if(!disposed&&ticket===epoch)terminal('unavailable',copy.unavailable);}
 finally{credentials=null;}
}
$('reveal').addEventListener('click',()=>{
 if(stage!=='ready')return;const show=$('password').type==='password';
 for(const id of ['password','confirm'])$(id).type=show?'text':'password';$('reveal').setAttribute('aria-pressed',String(show));
});
$('form').addEventListener('submit',async event=>{
 event.preventDefault();if(stage!=='ready'||!client||disposed)return;
 let password=$('password').value;
 if(password.length<12||password.length>256||password!==$('confirm').value){password='';status('ready',copy.validation,true);return;}
 const scoped=client,ticket=epoch,expected=userId;let sent=false;
 lock(true);status('saving',copy.saving);
 try{
  const verified=await bounded(()=>scoped.auth.getUser());
  if(disposed||ticket!==epoch)return;
  if(verified?.error||verified?.data?.user?.id!==expected){terminal('unavailable',copy.unavailable);return;}
  sent=true;const answer=await bounded(()=>scoped.auth.updateUser({password}));password='';
  if(disposed||ticket!==epoch)return;
  if(answer?.error){
   const error=answer.error;
   if(['weak_password','same_password'].includes(error.code)&&[400,422].includes(error.status)){wipePasswords();lock(false);status('ready',copy.rejected,true);return;}
   if([401,403].includes(error.status)){terminal('unavailable',copy.unavailable);return;}
   terminal('uncertain',copy.uncertain);return;
  }
  if(answer?.data?.user?.id!==expected){terminal('uncertain',copy.uncertain);return;}
  wipePasswords();$('form').hidden=true;status('finishing',copy.success);
  let cleaned=false;
  try{const result=await bounded(()=>scoped.auth.signOut({scope:'local'}),4000);cleaned=!!result&&!result.error;}catch(_){}
  if(!disposed&&ticket===epoch)terminal('success',cleaned?copy.success:copy.cleanup,false);
 }catch(_){if(!disposed&&ticket===epoch)terminal(sent?'uncertain':'unavailable',sent?copy.uncertain:copy.unavailable);}
 finally{password='';}
});
function leave(){disposed=true;try{history.replaceState(null,'',location.pathname)}catch(_){}terminal('closed',copy.closed);}
addEventListener('pagehide',leave);
addEventListener('pageshow',event=>{if(event.persisted)leave();});
addEventListener('hashchange',leave);
addEventListener('popstate',leave);
lock(true);void boot();
})();
