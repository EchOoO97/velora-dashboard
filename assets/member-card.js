/* Member web card: read-only, no persistent customer credentials, fail-closed refreshes. */
(() => {
'use strict';
const $=id=>document.getElementById(id);
const API='https://tmxdujzbhbygywxccoye.supabase.co/functions/v1/get-customer-card';
const KEY='sb_publishable_D91tjBXNzor_RRbIwjr1Sg_0fwGfwg6';
const en=new URLSearchParams(location.search).get('lang')==='en';
const t=(ar,eng)=>en?eng:ar;
const locale=t('ar-EG','en-US');
const languageQuery=en?'?lang=en':'';
if(en){
 document.documentElement.lang='en';document.documentElement.dir='ltr';
 $('languageToggle').textContent='العربية';$('languageToggle').lang='ar';
 for(const el of document.querySelectorAll('[data-en]'))el.textContent=el.dataset.en;
 for(const attr of ['alt','aria-label']){
  const key='data-en-'+attr;
  for(const el of document.querySelectorAll('['+key+']'))el.setAttribute(attr,el.getAttribute(key));
 }
}
$('languageToggle').addEventListener('click',()=>{
 const token=readToken();
 // Do not forward arbitrary query strings or pick a winner among competing tokens.
 location.replace(location.origin+location.pathname+(en?'':'?lang=en')+(token?'#token='+token:''));
});
const TEXT=en?{
 invalid:'Invalid card link. Use the membership link from your store.',
 unavailable:'Card unavailable. Contact your store or use your new link.',
 failed:'Could not load your card. Check your connection and try again.',
 timeout:'The request timed out. Please try again.',
 limited:'Too many attempts. Try again later.',
 refresh:'Refresh balance',retry:'Try again',copy:'Copy member code',
 save:'Copy private card link',saved:'Card link copied. Keep it private.',saveManual:'Copy the link and save it somewhere safe. Keep it private.',
 copied:'Copied. Only share this code with the cashier.',manual:'Copy this code for the cashier only.',
 qr:'QR unavailable. Use Copy member code instead.',
 updated:'Last updated: ',point:'points',stamp:'stamps',
 gift:'Reward available: ',remaining:'You need ',for:' for ',
 highest:'You have reached the top tier',to:' to reach ',
 credit:'% store credit on purchases · In-store use only',
 retained:'Your previous credit is available in store.',earn:'Earn ',
 referral:' points when your friend spends ',
 review:' or more on a qualifying purchase and the store approves it. Share only the invitation link. Keep your card private.',
 linkCopied:'Invitation link copied.',linkManual:'Copy the invitation link below.'
}:{
 invalid:'رابط الكارت غير صحيح. استخدم رابط العضوية من المتجر.',
 unavailable:'الكارت غير متاح. راجع المتجر أو استخدم الرابط الجديد.',
 failed:'تعذر تحميل الكارت. تحقق من الاتصال وأعد المحاولة.',
 timeout:'استغرق الاتصال وقتًا طويلًا. أعد المحاولة.',
 limited:'محاولات كثيرة. حاول مرة أخرى بعد قليل.',
 refresh:'تحديث الرصيد',retry:'إعادة المحاولة',
 copy:'نسخ كود العضوية',
 save:'نسخ رابط كارتك',saved:'تم نسخ رابط الكارت. احتفظ به لنفسك ولا تشاركه علنًا.',saveManual:'انسخ رابط الكارت واحتفظ به في مكان آمن. لا تشاركه علنًا.',
 copied:'تم النسخ. شارك الكود مع الكاشير فقط.',
 manual:'انسخ الكود الظاهر للكاشير فقط.',
 qr:'تعذر عرض QR. استخدم زر نسخ كود العضوية.',
 updated:'آخر تحديث: ',point:'نقطة',stamp:'ختم',
 gift:'مكافأتك متاحة: ',remaining:'باقي ',for:' للحصول على ',
 highest:'أنت في أعلى مستوى عضوية',to:' للوصول إلى ',
 credit:'% رصيد خصم مع مشترياتك · داخل المتجر فقط',
 retained:'رصيدك السابق متاح للاستخدام داخل المتجر.',earn:'اكسب ',
 referral:' نقطة بعد شراء مؤهل لصديقك بقيمة ',
 review:' أو أكثر ومراجعة المتجر. شارك رابط الدعوة فقط، وليس الكارت.',
 linkCopied:'تم نسخ رابط الدعوة.',linkManual:'انسخ رابط الدعوة الظاهر.'
};
let generation=0,controller=null,readyToken=null;
const refresh=document.createElement('button'),copy=document.createElement('button'),secret=document.createElement('input'),status=document.createElement('p'),controls=document.createElement('section');
const save=document.createElement('button'),savedLink=document.createElement('input');
save.id='saveCardLink';save.type='button';save.textContent=TEXT.save;save.hidden=true;
savedLink.id='savedCardLink';savedLink.readOnly=true;savedLink.hidden=true;savedLink.dir='ltr';savedLink.setAttribute('aria-label',TEXT.save);savedLink.style.width='100%';
controls.id='memberControls';controls.className='notice';controls.hidden=true;
refresh.id='refreshCard';refresh.type='button';refresh.textContent=TEXT.refresh;
copy.id='copyMemberCode';copy.type='button';copy.textContent=TEXT.copy;copy.hidden=true;
secret.id='memberCode';secret.readOnly=true;secret.hidden=true;secret.dir='ltr';secret.setAttribute('aria-label',TEXT.copy);secret.style.width='100%';
status.id='memberUpdate';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
const scan=document.createElement('button'),dialog=$('scanDialog'),qr=$('qrcode');
scan.id='showMemberQR';scan.type='button';scan.textContent=t('عرض QR للكاشير','Show QR to cashier');scan.hidden=true;
scan.setAttribute('aria-haspopup','dialog');
// Move the original QR so a refresh can never leave a second credential behind.
function restoreQR(){
 if(qr.parentNode===$('scanSlot'))$('qrPanel').querySelector('.footqr').before(qr);
}
function closeScan(){
 if(dialog.open)dialog.close();
 restoreQR();
}
scan.addEventListener('click',()=>{
 if(!current(generation)||scan.hidden||dialog.open)return;
 clearManualCopy();
 $('scanSlot').append(qr);
 try{dialog.showModal();}catch{restoreQR();qr.scrollIntoView({block:'center'});}
});
$('scanRefresh').addEventListener('click',()=>{
 if(dialog.open&&current(generation)&&!refresh.disabled)void load();
});
$('closeScan').addEventListener('click',closeScan);
dialog.addEventListener('close',()=>{if(!dialog.open)restoreQR();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)closeScan();});
document.querySelector('.member-identification').after(scan);
controls.append(refresh,copy,save,secret,savedLink,status);$('card').after(controls);
// Optional issuer contract. No provider requests until the authenticated card
// response explicitly enables a provider and the member presses its button.
let walletRequest=null;
const walletActions=document.createElement('div'),walletStatus=document.createElement('div');
walletActions.id='walletActions';
walletStatus.setAttribute('role','status');
controls.append(walletActions,walletStatus);
function resetWallet(){
 walletRequest?.abort();walletRequest=null;
 walletActions.replaceChildren();walletStatus.textContent='';
}
function showWallets(available,ticket){
 for(const provider of ['apple','google']){
  if(available?.[provider]!==true)continue;
  const button=document.createElement('button');
  button.type='button';button.id='wallet-'+provider;
  button.textContent=t('إضافة إلى ','Add to ')+(provider==='apple'?'Apple':'Google')+' Wallet';
  button.onclick=async()=>{
   if(walletRequest||!current(ticket)||!button.isConnected)return;
   const request=new AbortController();walletRequest=request;
   const timer=setTimeout(()=>request.abort(),15000);
   for(const action of walletActions.children)action.disabled=true;
   walletStatus.textContent=t('جارٍ تجهيز البطاقة…','Preparing your pass…');
   try{
    const response=await fetch(new URL('issue-wallet-card',API).href,{
     method:'POST',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
     signal:request.signal,headers:{'Content-Type':'application/json',apikey:KEY,Authorization:'Bearer '+KEY},
     body:JSON.stringify({public_token:readyToken,provider})
    });
    if(!response.ok)throw Error();
    const google=provider==='google',mime=response.headers.get('Content-Type')?.split(';')[0];
    if(mime!==(google?'application/json':'application/vnd.apple.pkpass'))throw Error();
    const value=google?(await response.json()).save_url:await response.blob();
    if(google){
     if(typeof value!=='string'||!/^https:\/\/pay\.google\.com\/gp\/v\/save\/[\w-]+\.[\w-]+\.[\w-]+$/.test(value))throw Error();
    }else if(value.size<4||value.size>5242880||await value.slice(0,4).text()!=='PK\x03\x04')throw Error();
    if(!current(ticket)||walletRequest!==request)return;
    if(request.signal.aborted)throw Error();
    const link=document.createElement('a');
    link.rel='noopener noreferrer';link.referrerPolicy='no-referrer';
    if(google)link.href=value;
    else{
     const url=URL.createObjectURL(value);
     link.href=url;link.download='VELORA.pkpass';
     setTimeout(()=>URL.revokeObjectURL(url),60000);
    }
    link.click();walletStatus.textContent=t('أكمل الحفظ في المحفظة.','Finish saving in your wallet.');
   }catch{
    if(current(ticket)&&walletRequest===request)walletStatus.textContent=t('تعذّر تجهيز البطاقة. حاول مرة أخرى.','Could not prepare your pass. Try again.');
   }finally{
    clearTimeout(timer);
    if(walletRequest===request){
     walletRequest=null;
     for(const action of walletActions.children)action.disabled=false;
    }
   }
  };
  walletActions.append(button);
 }
}
$('error').setAttribute('role','alert');$('loading').setAttribute('role','status');
function readToken(){
 const entries=[...new URLSearchParams(location.search).getAll('token'),...new URLSearchParams(location.hash.slice(1)).getAll('token')];
 return entries.length===1&&/^[a-f0-9]{32}$/i.test(entries[0])?entries[0].toLowerCase():null;
}
function text(id,value){$(id).textContent=String(value??'');}
function integer(v){return v!==null&&v!==undefined&&v!==''&&(typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isSafeInteger(Number(v))&&Number(v)>=0;}
function amount(v){return v!==null&&v!==undefined&&v!==''&&(typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(Number(v))&&Number(v)>=0;}
const number=v=>Number(v).toLocaleString(locale);
const money=v=>Number(v).toLocaleString(locale,{minimumFractionDigits:2,maximumFractionDigits:2});
function current(ticket){return ticket===generation&&readyToken!==null&&readToken()===readyToken;}
let copyAttempt=0;
function clearManualCopy(){
 copyAttempt++;
 for(const field of [secret,savedLink]){field.value='';field.hidden=true;}
}
function clearCard(){
 resetWallet();
 clearManualCopy();
 closeScan();scan.hidden=true;
 text('cardCoverFallback','');readyToken=null;copy.hidden=true;save.hidden=true;status.textContent='';
 for(const id of ['card','qrPanel','notice','tierPanel','stampProgress','creditPanel','referralPanel','cardCover','logo','customRewardText','legacyPointsNotice'])$(id).hidden=true;
 for(const id of ['store','customer','points','serial','tierLevel','tierNext','stampCount','stampReward','creditBalance','creditHint','referralText','referralStatus','customRewardText','headerBalanceValue','summaryProgress','summaryValue','summaryReward','legacyPointsNotice'])text(id,'');
 $('memberPoints').hidden=false;$('fallback').hidden=false;text('fallback','V');text('programTitle','LOYALTY MEMBER CARD');
 text('headerBalanceLabel','POINTS');text('summaryProgressLabel','PROGRESS');$('summaryValueColumn').hidden=false;
 $('walletSummary').classList.remove('stamps-mode');$('cardCoverFallback').hidden=false;
 $('stampGrid').replaceChildren();$('qrcode').replaceChildren();$('stampBar').value=0;$('stampBar').max=1;
 $('copyReferral').onclick=null;$('referralLink').value='';$('referralLink').hidden=true;
 for(const id of ['logo','cardCover']){const img=$(id);img.onload=img.onerror=null;img.removeAttribute('src');}
 $('card').classList.remove('v-custom-card');$('card').removeAttribute('style');$('tierPanel').removeAttribute('data-level');
 $('error').style.display='none';text('error','');
}
function image(id,value,ticket){
 if(typeof value!=='string'||!value)return;
 let url;try{url=new URL(value);if(url.protocol!=='https:'||url.username||url.password||url.hash)return;}catch{return;}
 const img=$(id);img.referrerPolicy='no-referrer';img.decoding='async';
 img.onload=()=>{if(!current(ticket))return;img.hidden=false;if(id==='logo')$('fallback').hidden=true;if(id==='cardCover')$('cardCoverFallback').hidden=true;};
 img.onerror=()=>{if(!current(ticket))return;img.hidden=true;if(id==='logo')$('fallback').hidden=false;if(id==='cardCover')$('cardCoverFallback').hidden=false;};
 img.src=url.href;
}
// Preserve merchant colors where legible. Readable text takes precedence over
// an inaccessible foreground, without changing the saved merchant branding.
const validHex=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
function luminance(hex){
 const rgb=hex.slice(1).match(/.{2}/g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
}
function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
function readableForeground(background,preferred){
 if(validHex(preferred)&&contrast(background,preferred)>=4.5)return preferred;
 return contrast(background,'#000000')>=contrast(background,'#ffffff')?'#000000':'#ffffff';
}
function render(d,ticket,token){
 if(!d||typeof d!=='object'||!integer(d.points_balance))throw Error('invalid card payload');
 readyToken=token;
 text('store',d.store_name||t('النشاط','Store'));text('customer',d.customer_name||t('عميلنا العزيز','Member'));text('points',number(d.points_balance));text('serial',d.serial_number||'—');
 // The number of points earned per EGP spent is NOT their redemption value.
 // Never manufacture a monetary balance from an earning rate or marketing copy.
 text('headerBalanceLabel','POINTS');text('headerBalanceValue',number(d.points_balance));
 text('summaryProgressLabel','PROGRESS');text('summaryProgress',number(d.points_balance)+' '+TEXT.point);
 text('summaryValue',t('حسب مكافآت المتجر','Depends on rewards'));text('summaryReward',t('اسأل المتجر عن الاستبدال','Ask about redemption'));
 $('memberPoints').hidden=d.points_enabled===false;
 const st=d.stamps;
 const validStamps=!!(st?.enabled&&integer(st.balance)&&integer(st.stamps_required)&&Number(st.stamps_required)>=2&&Number(st.stamps_required)<=100);
 if(d.points_enabled===false&&!validStamps)throw Error('Stamp program state unavailable');
 if(validStamps){
  const count=Number(st.balance),goal=Number(st.stamps_required),gift=st.reward_name||t('مكافأة المتجر','a store reward');
  text('stampCount',number(count)+' / '+number(goal)+' '+TEXT.stamp);
  text('stampReward',count>=goal?TEXT.gift+gift:TEXT.remaining+number(goal-count)+' '+(en&&goal-count===1?'stamp':TEXT.stamp)+TEXT.for+gift);
  $('stampBar').max=goal;$('stampBar').value=Math.min(count,goal);
  if(d.points_enabled===false){
   if(Number(d.points_balance)>0){
    text('legacyPointsNotice',t('نقاط سابقة محفوظة: ','Previous points saved: ')+number(d.points_balance)+t(' نقطة. الكارت الحالي يعمل بالأختام.',' points. This card now earns stamps.'));
    $('legacyPointsNotice').hidden=false;
   }
   text('headerBalanceLabel','STAMPS');text('headerBalanceValue',number(count));
   text('summaryProgressLabel','PROGRESS');text('summaryProgress',number(count)+' / '+number(goal)+' '+TEXT.stamp);
   text('summaryReward',st.reward_name||t('مكافأة عند اكتمال الأختام','Reward when complete'));
   $('summaryValueColumn').hidden=true;$('walletSummary').classList.add('stamps-mode');
  }else{
   text('summaryReward',st.reward_name?t('أختام أيضًا: ','Stamp reward: ')+st.reward_name:t('نقاط وأختام','Points and stamps'));
  }
  const marks={check:'✓',star:'★',heart:'♥',coffee:'☕'};
  const mark=Object.hasOwn(marks,d.branding?.stamp_mark)?marks[d.branding.stamp_mark]:'✓';
  $('stampGrid').hidden=goal>20;
  if(goal<=20)$('stampGrid').replaceChildren(...Array.from({length:goal},(_,i)=>{const e=document.createElement('span');e.className='v-stamp'+(i<count?' earned':'');e.textContent=i<count?mark:i===goal-1?'★':'·';return e;}));
  $('stampProgress').hidden=false;
 }
 const cb=d.cashback;
 if(cb&&amount(cb.balance)&&(cb.enabled||Number(cb.balance)>0)){
  text('creditBalance',money(cb.balance)+' '+(cb.currency||''));
  text('creditHint',cb.enabled&&amount(cb.rate)&&Number(cb.rate)<=100?TEXT.earn+cb.rate+TEXT.credit:TEXT.retained);$('creditPanel').hidden=false;
 }
 const tiers=['Member','Silver','Gold','VIP'],tier=d.tier;
 if(tier&&tiers.includes(tier.level)&&(!tier.next_level||(tiers.includes(tier.next_level)&&amount(tier.remaining)))){
  text('tierLevel',tier.level);$('tierPanel').dataset.level=tier.level;
  text('tierNext',tier.next_level?TEXT.remaining+money(tier.remaining)+' '+(tier.currency||'')+TEXT.to+tier.next_level:TEXT.highest);$('tierPanel').hidden=false;
 }
 const b=d.branding;
 if(b&&typeof b==='object'){
  $('card').classList.add('v-custom-card');
  const background=validHex(b.background_color)?b.background_color:'#123d35';
  const accent=validHex(b.accent_color)?b.accent_color:'#edc785';
  const style=$('card').style;
  style.setProperty('--card-bg',background);
  style.setProperty('--card-fg',readableForeground(background,validHex(b.text_color)?b.text_color:'#fffaf1'));
  style.setProperty('--card-accent',accent);
  style.setProperty('--card-accent-fg',readableForeground(accent,null));
  // Cash equivalent is shown ONLY when the store configured an explicit redemption display rate.
  // Earning points_per_currency is not a conversion rate and must never be used here.
  const raw=b.points_value_egp_per_point;
  const rate=raw===null||raw===undefined?'':String(raw);
  if(d.points_enabled!==false&&/^(?:0|[1-9][0-9]{0,3})(?:\.[0-9]{1,6})?$/.test(rate)&&Number(rate)>0&&Number(rate)<=1000){
   const [whole,fraction='']=rate.split('.');
   const micros=BigInt(whole)*1000000n+BigInt(fraction.padEnd(6,'0'));
   const cents=BigInt(d.points_balance)*micros/10000n;
   const major=(cents/100n).toLocaleString(locale),minor=String(cents%100n).padStart(2,'0');
   text('summaryValue','≈ '+major+'.'+minor+t(' ج.م',' EGP'));
  }
  if(b.program_title)text('programTitle',b.program_title);
  if(b.reward_text){text('customRewardText',b.reward_text);$('customRewardText').hidden=false;if(d.points_enabled!==false)text('summaryReward',b.reward_text);}
  if(b.layout==='cover')image('cardCover',b.cover_url,ticket);
 }
 const initial=Array.from(String(d.store_name||'V').trim())[0]||'V';text('fallback',initial.toLocaleUpperCase());text('cardCoverFallback',initial.toLocaleUpperCase());
 image('logo',b?.logo_url||d.store_logo,ticket);
 const ref=d.referral;
 if(ref&&/^[a-f0-9]{32}$/.test(ref.code||'')&&/^[a-z0-9][a-z0-9-]{0,99}$/.test(ref.store_slug||'')&&integer(ref.bonus_points)&&amount(ref.min_purchase)){
  const share=new URL('register.html',location.href);share.searchParams.set('store',ref.store_slug);share.searchParams.set('ref',ref.code);if(en)share.searchParams.set('lang','en');
  text('referralText',TEXT.earn+ref.bonus_points+TEXT.referral+ref.min_purchase+TEXT.review);$('referralLink').value=share.href;$('referralPanel').hidden=false;
  $('copyReferral').onclick=async()=>{if(!current(ticket))return;try{await navigator.clipboard.writeText(share.href);if(current(ticket))text('referralStatus',TEXT.linkCopied);}catch{if(current(ticket)){$('referralLink').hidden=false;$('referralLink').select();text('referralStatus',TEXT.linkManual);}}};
 }
 text('notice',d.points_enabled===false
  ?t('اضغط تحديث الأختام بعد اعتماد زيارتك من الكاشير. لا يمكن إضافة الأختام من صفحة العميل.','Refresh stamps after the cashier confirms your visit. You cannot add stamps here.')
  :validStamps
   ?t('اضغط تحديث الرصيد والأختام بعد اعتماد العملية من الكاشير. لا يمكن إضافة المكافآت من صفحة العميل.','Refresh your balance and stamps after the cashier confirms. You cannot add rewards here.')
   :t('اضغط تحديث الرصيد بعد اعتماد الفاتورة. لا يمكن إضافة النقاط من صفحة العميل.','Refresh your balance after the cashier confirms the receipt. You cannot add points here.'));
 $('card').hidden=false;$('qrPanel').hidden=false;$('notice').hidden=false;copy.hidden=false;save.hidden=false;
 try{if(typeof window.QRCode!=='function')throw Error('QR unavailable');new window.QRCode($('qrcode'),{text:token,width:270,height:270,colorDark:'#111',colorLight:'#ffffff',correctLevel:window.QRCode.CorrectLevel.M});if(!qr.childElementCount)throw Error('QR unavailable');scan.hidden=false;}
 catch{$('qrcode').replaceChildren();text('qrcode',TEXT.qr);}
 finally{
  qr.removeAttribute('title');
  const img=qr.querySelector('img');if(img)img.alt=t('رمز العضوية الخاص للكاشير','Private member QR for the cashier');
 } // QRCode.js adds the bearer token as a tooltip.
 status.textContent=TEXT.updated+new Date().toLocaleTimeString(locale);
}
async function load(){
 const ticket=++generation;controller?.abort();controller=null;clearCard();
 const token=readToken();controls.hidden=!token;refresh.disabled=true;$('loading').hidden=!token;
 if(!token){text('error',TEXT.invalid);$('error').style.display='block';return;}
 // Move legacy query credentials into a fragment before any API/image request.
 try{history.replaceState(null,'',location.pathname+languageQuery+'#token='+token);}catch{}
 const abort=new AbortController();controller=abort;let timedOut=false;
 const timer=setTimeout(()=>{timedOut=true;abort.abort();},15000);
 try{
  const response=await fetch(API,{method:'POST',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:abort.signal,headers:{'Content-Type':'application/json',apikey:KEY,Authorization:'Bearer '+KEY},body:JSON.stringify({public_token:token})});
  if(ticket!==generation||readToken()!==token)return;
  if(abort.signal.aborted)throw Error('Request aborted');
  if(!response.ok){const err=new Error('API failure');err.status=response.status;throw err;}
  const result=await response.json();
  if(ticket!==generation||readToken()!==token)return;
  if(abort.signal.aborted)throw Error('Request aborted');
  if(result?.success!==true||!result.card)throw Error('Invalid response');
  render(result.card,ticket,token);
  showWallets(result.card.wallet_providers,ticket);
  refresh.textContent=result.card.points_enabled===false?t('تحديث الأختام','Refresh stamps'):$('stampProgress').hidden?TEXT.refresh:t('تحديث الرصيد والأختام','Refresh balance and stamps');
 }catch(err){
  if(ticket!==generation||readToken()!==token)return;
  clearCard();text('error',timedOut?TEXT.timeout:err.status===429?TEXT.limited:[401,403,404,410].includes(err.status)?TEXT.unavailable:TEXT.failed);$('error').style.display='block';refresh.textContent=TEXT.retry;
 }finally{
  clearTimeout(timer);
  if(ticket===generation){controller=null;$('loading').hidden=true;refresh.disabled=false;}
 }
}
refresh.addEventListener('click',()=>{if(!refresh.disabled)void load();});
copy.addEventListener('click',async()=>{
 const ticket=generation,token=readyToken;if(!current(ticket))return;
 clearManualCopy();const attempt=copyAttempt;
 try{await navigator.clipboard.writeText(token);if(current(ticket)&&attempt===copyAttempt)status.textContent=TEXT.copied;}
 catch{if(current(ticket)&&attempt===copyAttempt){secret.value=token;secret.hidden=false;secret.focus();secret.select();status.textContent=TEXT.manual;}}
});
save.addEventListener('click',async()=>{
 const ticket=generation,token=readyToken;if(!current(ticket))return;
 // The card link is a private credential, not the public referral link.
 const url=new URL(location.pathname,location.origin);url.search=languageQuery;url.hash='token='+token;
 const link=url.href;clearManualCopy();const attempt=copyAttempt;
 try{await navigator.clipboard.writeText(link);if(current(ticket)&&attempt===copyAttempt)status.textContent=TEXT.saved;}
 catch{if(current(ticket)&&attempt===copyAttempt){savedLink.value=link;savedLink.hidden=false;savedLink.focus();savedLink.select();status.textContent=TEXT.saveManual;}}
});
window.addEventListener('hashchange',()=>{void load();});
window.addEventListener('popstate',()=>{void load();});
window.addEventListener('pagehide',()=>{generation++;controller?.abort();controller=null;clearCard();controls.hidden=true;$('loading').hidden=true;});
window.addEventListener('pageshow',event=>{if(event.persisted)void load();});
void load();
})();
