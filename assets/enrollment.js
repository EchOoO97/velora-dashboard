/* Public enrollment. Never persist member credentials or retry a write automatically. */
(() => {
'use strict';
const $=id=>document.getElementById(id);
const API='https://tmxdujzbhbygywxccoye.supabase.co/functions/v1/';
const KEY='sb_publishable_D91tjBXNzor_RRbIwjr1Sg_0fwGfwg6';
const DEADLINE=15000;
const state={epoch:0,context:null,profile:null,phase:'loading',controller:null,link:null,cooldown:0,tick:null,gone:false};
const arabic={
 invalid:'رابط التسجيل غير صالح أو يحتوي على بيانات متعارضة. اطلب الرابط الصحيح من المتجر.',
 loading:'جارٍ تحميل برنامج الولاء...',
 ready:'سجّل بياناتك للحصول على كارت الولاء الرقمي.',
 profileError:'تعذر تحميل برنامج الولاء. تحقق من الاتصال وأعد المحاولة.',
 unavailable:'النشاط غير متاح للتسجيل حاليًا. تواصل مع المتجر.',
 uncertain:'لم نقدر نؤكد نتيجة التسجيل. ممكن العضوية تكون اتسجلت بالفعل. راجع المتجر قبل محاولة جديدة؛ الصفحة لن تعيد إرسال الطلب تلقائيًا.',
 duplicate:'رقم الهاتف مسجل بالفعل لدى هذا المتجر. استخدم رابط كارتك السابق أو تواصل مع المتجر لاستعادته؛ رقم الهاتف وحده لا يفتح الكارت.',
 completed:'تم إنشاء عضوية من هذه الجلسة. استخدم رابط الكارت الذي حصلت عليه. لو فقدته، تواصل مع المتجر بدل تكرار التسجيل.',
 reset:'هل راجعت المتجر بشأن المحاولة السابقة؟ فتح النموذج لا يلغي عضوية موجودة ولا يسترجع رابطها. المتابعة لتسجيل عضوية جديدة فقط.',
 name:'اكتب اسمًا صحيحًا لا يزيد عن 120 حرفًا.',
 phone:'أدخل رقم هاتف صحيحًا من 8 إلى 15 رقمًا، مع كود الدولة عند الحاجة.',
 email:'راجع البريد الإلكتروني أو اتركه فارغًا.',
 consent:'وافق على حفظ بيانات العضوية أولًا.',
 referral:'رابط الدعوة غير صالح. يمكنك اختيار التسجيل بدون الدعوة.',
 rejected:'راجع بيانات التسجيل. قد تكون الدعوة غير متاحة أو غير مؤهلة؛ يمكنك تصحيح البيانات والمحاولة يدويًا.',
 sending:'جارٍ إنشاء العضوية. لا تغلق الصفحة حتى تظهر النتيجة.',
 success:'تم إنشاء كارت الولاء. افتحه واحتفظ بالرابط لنفسك.',
 copied:'تم نسخ رابط الكارت الخاص بك.',
 manualCopy:'النسخ التلقائي غير متاح. انسخ الرابط من الحقل الظاهر واحتفظ به لنفسك.'
};
const english={
 invalid:'Invalid or conflicting registration details. Ask the store for a valid link.',
 loading:'Loading the loyalty program…',
 ready:'Enter your details to get your digital loyalty card.',
 profileError:'Could not load the loyalty program. Check your connection and try again.',
 unavailable:'This store is currently closed for registration. Please contact the store.',
 uncertain:'We could not confirm your registration. You may already be a member. Check with the store before trying again. We will not resend your request automatically.',
 duplicate:'This phone number is already registered here. Use your previous card link or ask the store for help. A phone number alone cannot unlock a card.',
 completed:'You created a membership in this session. Use the card link you received. If you lost it, contact the store before registering again.',
 reset:'Have you checked with the store? Continuing opens a new registration. It cannot cancel an existing membership or recover its link.',
 name:'Enter a valid name of up to 120 characters.',
 phone:'Enter 8 to 15 digits, including the country code if needed.',
 email:'Check your email address or leave it blank.',
 consent:'Agree to the store saving your membership details first.',
 referral:'Invalid invitation. You can join without it.',
 rejected:'Check your details. The invitation may be invalid or ineligible. Correct your details and try again manually.',
 sending:'Creating your membership. Keep this page open until you see the result.',
 success:'Your loyalty card is ready. Open it and keep the link private.',
 copied:'Private card link copied.',
 manualCopy:'Automatic copying is unavailable. Copy the link below and keep it private.'
};
let en=new URLSearchParams(location.search).get('lang')==='en';
let messages=en?english:arabic;
const t=(ar,eng)=>en?eng:ar;
// Only localize fixed UI strings. Never store form values, credentials or merchant text.
const labels=[];
for(const attr of ['textContent','alt','aria-label']){
 const key=attr==='textContent'?'data-en':'data-en-'+attr;
 for(const el of document.querySelectorAll('['+key+']')){
  const original=attr==='textContent'?el.textContent:el.getAttribute(attr);
  labels.push(()=>{const value=t(original,el.getAttribute(key));if(attr==='textContent')el.textContent=value;else el.setAttribute(attr,value);});
 }
}
function translate(){
 document.documentElement.lang=t('ar','en');document.documentElement.dir=t('rtl','ltr');
 $('languageToggle').textContent=t('English','العربية');$('languageToggle').lang=t('en','ar');
 for(const update of labels)update();
}
function status(text,bad=false){$('status').textContent=text;$('status').className=bad?'error':'message';}
function parseContext(){
 const p=new URLSearchParams(location.search),stores=p.getAll('store'),refs=p.getAll('ref');
 if(stores.length!==1||refs.length>1)return null;
 const slug=stores[0].toLowerCase();
 if(!/^[a-z0-9][a-z0-9-]{0,99}$/.test(slug))return null;
 return {slug,referral:(refs[0]||'').toLowerCase()};
}
const markerKey=context=>'velora-enrollment-state:'+context.slug;
// Keep only the stage for each public slug while this document is alive.
// Some browsers deny sessionStorage, including when restoring from history.
const pageMarkers=new Map();
function marker(context){
 if(pageMarkers.has(context.slug))return pageMarkers.get(context.slug);
 try{const value=JSON.parse(sessionStorage.getItem(markerKey(context))||'null');return value?.version===1&&['sent','uncertain','completed','duplicate'].includes(value.stage)?value.stage:null;}catch(_){return null;}
}
function setMarker(context,stage){
 // A non-sensitive guard only: no name, phone, email, referral, member token or card URL.
 if(stage)pageMarkers.set(context.slug,stage);else pageMarkers.delete(context.slug);
 try{if(stage)sessionStorage.setItem(markerKey(context),JSON.stringify({version:1,stage}));else sessionStorage.removeItem(markerKey(context));}catch(_){/* In-memory state still guards the current page. */}
}
let invalidField=null;
function clearFieldError(){
 if(!invalidField)return;
 invalidField.removeAttribute('aria-invalid');
 invalidField.removeAttribute('aria-describedby');
 invalidField=null;
 $('fieldError').hidden=true;$('fieldError').textContent='';
}
function fieldError(id,message){
 clearFieldError();
 const input=$(id),error=$('fieldError');
 invalidField=input;
 (input.closest('label')||input).after(error);
 input.setAttribute('aria-invalid','true');
 input.setAttribute('aria-describedby','fieldError');
 error.hidden=false;error.textContent=message;
 status(messages.ready);input.focus();
}
const validationKey={fullName:'name',phone:'phone',email:'email',consent:'consent'};
$('form').addEventListener('invalid',event=>{
 event.preventDefault();
 const first=$('form').querySelector('input:invalid');
 if(first===event.target)fieldError(first.id,messages[validationKey[first.id]]);
},true);
$('form').addEventListener('input',event=>{if(event.target===invalidField)clearFieldError();});
const resetDialog=$('registrationResetDialog');
let resetEpoch=null;
function closeResetDialog(){
 resetEpoch=null;
 if(resetDialog.open)resetDialog.close();
}
function sync(){
 if(state.phase!=='blocked'||state.gone)closeResetDialog();
 const done=state.phase==='complete';
 $('enrollSteps').hidden=!done&&!['ready','submitting'].includes(state.phase);
 $(done?'detailsStep':'cardStep').removeAttribute('aria-current');
 $(done?'cardStep':'detailsStep').setAttribute('aria-current','step');
 $('enrollTitle').textContent=done?t('كارتك جاهز','Your card is ready'):t('انضم لبرنامج الولاء','Join the loyalty program');
 $('submit').textContent=state.phase==='submitting'?t('جارٍ إنشاء كارتك…','Creating your card…'):t('إنشاء كارت الولاء','Create my card');
 const editable=state.phase==='ready'&&Date.now()>=state.cooldown&&!state.gone;
 document.body.dataset.enrollmentState=state.phase;
 $('form').setAttribute('aria-busy',String(state.phase==='submitting'));
 for(const control of $('form').querySelectorAll('input,button'))control.disabled=!editable;
 $('form').hidden=!['ready','submitting'].includes(state.phase);
 const invite=!!state.context?.referral&&['ready','submitting'].includes(state.phase);
 $('referralNotice').hidden=!invite;$('skipReferral').hidden=!invite;$('skipReferral').disabled=!editable;
 $('retryProfile').hidden=state.phase!=='profile-error';
 $('registrationReview').hidden=state.phase!=='blocked';
 $('result').hidden=state.phase!=='complete';
}
function clearPrivateView(){
 clearFieldError();$('enrollSteps').hidden=true;
 $('copyCard').disabled=false;$('copyCard').textContent=t('نسخ رابط الكارت الخاص','Copy private card link');
 state.link=null;$('form').reset();$('result').hidden=true;$('openCard').removeAttribute('href');
 $('copyFallback').value='';$('copyFallback').hidden=true;$('resultStore').textContent='';
}
function clearBrand(){
 $('enrollmentBrand').hidden=true;$('enrollmentBrand').removeAttribute('style');
 for(const id of ['storeName','programName','store','modeSummary','rewardSummary'])$(id).textContent='';
 for(const id of ['enrollmentLogo','enrollmentCover']){const image=$(id);image.onload=null;image.onerror=null;image.removeAttribute('src');image.hidden=true;}
 $('rewardSummary').hidden=true;
}
function endRequest(){state.controller?.abort();state.controller=null;}
async function request(name,payload){
 const controller=new AbortController();state.controller=controller;let timer;
 try{
  return await Promise.race([
   (async()=>{
    const response=await fetch(API+name,{method:'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json',apikey:KEY},body:JSON.stringify(payload),signal:controller.signal});
    let body=null;try{body=await response.json();}catch(_){}
    return {response,body};
   })(),
   new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('deadline'));},DEADLINE);})
  ]);
 }finally{clearTimeout(timer);if(state.controller===controller)state.controller=null;}
}
const text=(value,max)=>typeof value==='string'?value.slice(0,max):'';
function renderProfile(profile,epoch){
 if(!profile||typeof profile!=='object'||!text(profile.store_name,120).trim()||!['points','stamps','hybrid','none'].includes(profile.mode))throw Error('profile');
 const branding=profile.branding&&typeof profile.branding==='object'?profile.branding:{};
 clearBrand();$('storeName').textContent=text(profile.store_name,120);
 for(const [key,value] of [['--enroll-bg',branding.background_color],['--enroll-fg',branding.text_color],['--enroll-accent',branding.accent_color]])if(typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value))$('enrollmentBrand').style.setProperty(key,value);
 function image(id,value){
  if(typeof value!=='string'||value.length>2048)return;
  try{const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password)return;
   const element=$(id);element.referrerPolicy='no-referrer';element.onload=()=>{if(epoch===state.epoch&&!state.gone)element.hidden=false};element.onerror=()=>{if(epoch===state.epoch&&!state.gone)element.hidden=true};element.src=url.href;
  }catch(_){}
 }
 image('enrollmentLogo',profile.logo_url);if(branding.layout==='cover')image('enrollmentCover',branding.cover_url);
 renderRules(profile,branding);
}
function renderRules(profile,branding){
 $('programName').textContent=text(branding.program_title,80)||t('برنامج الولاء','Loyalty program');
 $('store').textContent=t('عضويتك خاصة بـ ','Membership at ')+text(profile.store_name,120);
 const rules=[],rate=Number(profile.points_rate),goal=Number(profile.stamps_required);
 if(['points','hybrid'].includes(profile.mode)&&Number.isFinite(rate)&&rate>0)rules.push(t('اكسب '+rate+' نقطة لكل وحدة من ','Earn '+rate+' '+(rate===1?'point':'points')+' per unit of ')+(text(profile.currency,12)||t('عملة النشاط','store currency')));
 if(['stamps','hybrid'].includes(profile.mode)&&Number.isInteger(goal)&&goal>=2&&goal<=100)rules.push(t('اجمع '+goal+' ختم للحصول على ','Collect '+goal+' stamps for ')+(text(profile.stamp_reward,120)||t('مكافأة','a reward')));
 $('modeSummary').textContent=rules.join(' · ')||t('عضوية الولاء الرقمية','Digital loyalty membership');$('rewardSummary').textContent=text(branding.reward_text,180);$('rewardSummary').hidden=!$('rewardSummary').textContent;$('enrollmentBrand').hidden=false;
}
function blocked(context,reason){
 setMarker(context,reason);clearPrivateView();state.phase='blocked';$('registrationReviewText').textContent=reason==='duplicate'?messages.duplicate:reason==='completed'?messages.completed:messages.uncertain;
 status($('registrationReviewText').textContent,true);sync();$('reviewHeading').focus();
}
async function loadProfile(){
 if(state.phase==='submitting')return;
 closeResetDialog();
 const epoch=++state.epoch;endRequest();clearInterval(state.tick);state.cooldown=0;state.gone=false;state.profile=null;state.phase='loading';clearPrivateView();clearBrand();state.context=parseContext();sync();
 if(!state.context){state.phase='invalid';status(messages.invalid,true);sync();return;}
 const context=state.context;status(messages.loading);
 try{
  const {response,body}=await request('enrollment-profile',{store_slug:context.slug});
  if(epoch!==state.epoch||state.gone)return;
  if(!response.ok||body?.success!==true)throw Error(response.status===404?'unavailable':'profile');
  renderProfile(body.profile,epoch);state.profile=body.profile;
  const prior=marker(context);if(prior){blocked(context,prior==='sent'?'uncertain':prior);return;}
  state.phase='ready';status(messages.ready);sync();
 }catch(error){if(epoch!==state.epoch||state.gone)return;clearBrand();state.phase='profile-error';status(error.message==='unavailable'?messages.unavailable:messages.profileError,true);sync();}
}
function rateLimited(raw){
 const value=typeof raw==='number'&&Number.isFinite(raw)?raw:600;
 const seconds=Math.max(1,Math.min(3600,Math.ceil(value)));state.cooldown=Date.now()+seconds*1000;state.phase='ready';
 tick();state.tick=setInterval(tick,1000);
}
function tick(){
 const remaining=Math.max(0,Math.ceil((state.cooldown-Date.now())/1000));status(remaining?t('محاولات كثيرة. جرّب يدويًا بعد '+remaining+' ثانية.','Too many attempts. Try again manually in '+remaining+' seconds.'):t('انتهت مهلة المحاولات. يمكنك المحاولة يدويًا.','You can now try again manually.'),remaining>0);sync();if(!remaining){state.cooldown=0;clearInterval(state.tick);state.tick=null;}
}
$('form').addEventListener('submit',async event=>{
 event.preventDefault();
 if(state.phase!=='ready'||!state.profile||state.gone||Date.now()<state.cooldown)return;
 const current=parseContext();if(!current||current.slug!==state.context.slug){void loadProfile();return;}
 clearFieldError();
 const name=$('fullName').value.trim(),email=$('email').value.trim();
 const phone=$('phone').value.trim().replace(/[٠-٩]/g,x=>String(x.charCodeAt(0)-1632)).replace(/[۰-۹]/g,x=>String(x.charCodeAt(0)-1776)).replace(/[\s()-]/g,'');
 if(name.length>120||!/\p{L}/u.test(name)||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(name)){fieldError('fullName',messages.name);return;}
 if(!/^\+?[0-9]{8,15}$/.test(phone)){fieldError('phone',messages.phone);return;}
 if(email&&(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||/[\p{Cc}\p{Cf}]|^\.|\.\.|\.$|\.@|@\./u.test(email))){fieldError('email',messages.email);return;}
 if(!$('consent').checked){fieldError('consent',messages.consent);return;}
 // Keep native constraint metadata, but use the existing localized inline error
 // rather than a browser-owned validation bubble.
 const invalid=[...$('form').querySelectorAll('input')].find(input=>!input.validity.valid);
 if(invalid){fieldError(invalid.id,messages[validationKey[invalid.id]]);return;}
 if(state.context.referral&&!/^[a-f0-9]{32}$/.test(state.context.referral)){status(messages.referral,true);return;}
 const epoch=state.epoch,context={...state.context};
 const payload={store_slug:context.slug,full_name:name,phone,email:email||null,...(context.referral?{referral_code:context.referral}:{})};
 state.phase='submitting';setMarker(context,'sent');status(messages.sending);sync();
 try{
  const {response,body}=await request('register-customer',payload);
  if(epoch!==state.epoch||state.gone)return;
  if(response.status===400||response.status===413){setMarker(context,null);state.phase='ready';status(messages.rejected,true);sync();return;}
  if(response.status===404){setMarker(context,null);state.profile=null;clearBrand();clearPrivateView();state.phase='profile-error';status(messages.unavailable,true);sync();$('retryProfile').focus();return;}
  if(response.status===409){blocked(context,'duplicate');return;}
  if(response.status===429){setMarker(context,null);rateLimited(body?.retry_after);return;}
  if(!response.ok||body?.success!==true||typeof body.public_token!=='string'||!/^[a-f0-9]{32}$/i.test(body.public_token)){blocked(context,'uncertain');return;}
  const url=new URL('card.html',location.href);if(en)url.search='?lang=en';url.hash='token='+body.public_token.toLowerCase();
  setMarker(context,'completed');state.link=url.href;state.phase='complete';$('form').reset();$('openCard').href=state.link;$('resultStore').textContent=text(body.store_name,120)||text(state.profile.store_name,120);status(messages.success);sync();$('openCard').focus();
 }catch(_){if(epoch===state.epoch&&!state.gone)blocked(context,'uncertain');}
});
$('skipReferral').addEventListener('click',()=>{
 if(state.phase!=='ready'||Date.now()<state.cooldown||state.gone)return;
 state.context.referral='';const url=new URL(location.href);url.searchParams.delete('ref');history.replaceState(null,'',url.pathname+url.search+url.hash);status(messages.ready);sync();
});
$('retryProfile').addEventListener('click',async()=>{
 if(state.phase!=='profile-error')return;
 const pending=loadProfile(),epoch=state.epoch;
 await pending;
 if(epoch!==state.epoch||state.gone)return;
 if(state.phase==='ready')$('fullName').focus();
 if(state.phase==='profile-error')$('retryProfile').focus();
});
$('resetRegistration').addEventListener('click',()=>{
 if(state.phase!=='blocked'||state.gone||!state.context||resetDialog.open)return;
 $('registrationResetDescription').textContent=messages.reset;
 resetEpoch=state.epoch;
 try{resetDialog.showModal();$('cancelRegistrationReset').focus();}
 catch{resetEpoch=null;$('reviewHeading').focus();}
});
$('cancelRegistrationReset').addEventListener('click',()=>{
 closeResetDialog();$('resetRegistration').focus();
});
resetDialog.addEventListener('cancel',()=>{
 resetEpoch=null;
});
$('confirmRegistrationReset').addEventListener('click',()=>{
 if(!resetDialog.open||resetEpoch!==state.epoch||state.phase!=='blocked'||state.gone||!state.context)return;
 const context=parseContext();
 if(!context||context.slug!==state.context.slug){closeResetDialog();void loadProfile();return;}
 closeResetDialog();setMarker(state.context,null);clearPrivateView();state.phase='ready';status(messages.ready);sync();$('fullName').focus();
});
$('copyCard').addEventListener('click',async()=>{
 const link=state.link,epoch=state.epoch;if(state.phase!=='complete'||!link||state.gone)return;
 $('copyFallback').value='';$('copyFallback').hidden=true;
 $('copyCard').disabled=true;$('copyCard').textContent=t('جارٍ النسخ…','Copying…');
 try{await navigator.clipboard.writeText(link);if(epoch===state.epoch&&!state.gone){status(messages.copied);$('copyCard').textContent=t('تم النسخ · نسخ مرة أخرى','Copied · Copy again');}}
 catch(_){if(epoch===state.epoch&&!state.gone){$('copyCard').textContent=t('إعادة محاولة النسخ','Try copying again');$('copyFallback').value=link;$('copyFallback').hidden=false;$('copyFallback').focus();$('copyFallback').select();status(messages.manualCopy);}}
 finally{if(epoch===state.epoch)$('copyCard').disabled=false;}
});
window.addEventListener('beforeunload',event=>{if(state.phase==='submitting'){event.preventDefault();event.returnValue='';}});
window.addEventListener('pagehide',()=>{state.gone=true;state.epoch++;closeResetDialog();endRequest();clearInterval(state.tick);clearPrivateView();clearBrand();$('form').hidden=true;$('referralNotice').hidden=true;$('skipReferral').hidden=true;$('registrationReview').hidden=true;status('');});
window.addEventListener('pageshow',event=>{if(event.persisted){state.phase='loading';void loadProfile();}});
window.addEventListener('popstate',()=>{state.phase='loading';void loadProfile();});
$('languageToggle').addEventListener('click',()=>{
 if(state.gone||$('copyCard').disabled)return;
 const key=Object.keys(messages).find(k=>messages[k]===$('status').textContent);
 en=!en;messages=en?english:arabic;translate();
 if(resetDialog.open)$('registrationResetDescription').textContent=messages.reset;
 const url=new URL(location.href);
 if(en)url.searchParams.set('lang','en');else url.searchParams.delete('lang');
 history.replaceState(null,'',url.pathname+url.search+url.hash);
 if(state.profile)renderRules(state.profile,state.profile.branding||{});
 if(invalidField)$('fieldError').textContent=messages[validationKey[invalidField.id]];
 if(key)$('status').textContent=messages[key];
 if(state.phase==='blocked')$('registrationReviewText').textContent=$('status').textContent;
 if(state.cooldown&&state.phase==='ready')tick();
 $('copyCard').textContent=t('نسخ رابط الكارت الخاص','Copy private card link');
 if(state.link){
  const card=new URL(state.link);card.search=en?'?lang=en':'';
  state.link=card.href;$('openCard').href=state.link;
  if(!$('copyFallback').hidden)$('copyFallback').value=state.link;
 }
 sync();
});
translate();
void loadProfile();
})();
