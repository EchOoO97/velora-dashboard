// Test-only CDP preload, active across real same-tab navigation on localhost.
(() => {
 const english=!!window.__qaEnglish;
 const locale=english?'en-US':'ar-EG';
 const lang=english?'?lang=en':'';
 const signup=location.pathname==='/register.html';
 if(!signup&&location.pathname!=='/card.html')return;
 window.__enrollJourney=true;
 const q=id=>document.getElementById(id);
 const token='b'.repeat(32);
 const profile={
  store_name:'قهوة الاختبار',mode:'hybrid',stamps_required:6,stamp_reward:'قهوة',
  points_rate:1,currency:'EGP',
  branding:{program_title:'نادي القهوة',background_color:'#123D35',text_color:'#FFFFFF',accent_color:'#EDC785'}
 };
 let writes=0,reads=0;
 const reply=data=>new Response(JSON.stringify({success:true,...data}));
 window.fetch=async(url,options)=>{
  const name=new URL(url).pathname.split('/').pop();
  const body=JSON.parse(options.body);
  if(options.method!=='POST'||options.credentials!=='omit'||options.cache!=='no-store'||options.referrerPolicy!=='no-referrer')
   throw Error('Private request settings');
  if(signup&&body.store_slug==='qa-coffee'){
   if(name==='enrollment-profile')return reply({profile});
   if(name==='register-customer'&&body.phone==='01000000001'&&body.full_name==='عضو تجريبي'&&++writes===1)
    return reply({public_token:token,store_name:profile.store_name});
  }
  if(!signup&&name==='get-customer-card'&&body.public_token===token){
   reads++;
   return reply({card:{
    ...profile,customer_name:'عضو تجريبي',serial_number:'QA-001',points_enabled:true,points_balance:reads===1?10:25,
    stamps:{enabled:true,stamps_required:6,balance:reads===1?1:2,reward_name:profile.stamp_reward}
   }});
  }
  throw Error('Unexpected fixture request');
 };
 const wait=async fn=>{
  for(let n=0;n<200;n++){
   if(fn())return;
   await new Promise(resolve=>setTimeout(resolve,20));
  }
  throw Error('Journey timeout');
 };
 const timings={};
 const report=(success,step)=>console.log('VELORA_QA_RESULT:'+JSON.stringify({success,checks:[step],width:innerWidth,timings}));
 document.addEventListener('DOMContentLoaded',async()=>{
  let step='enrollment';
  try{
   if(signup){
    await wait(()=>document.body.dataset.enrollmentState==='ready');
    if(q('storeName').textContent!==profile.store_name||q('programName').textContent!==profile.branding.program_title)throw Error();
    q('fullName').value='عضو تجريبي';q('phone').value='٠١٠٠٠٠٠٠٠٠١';q('consent').click();
    if(english){
     step='language_switch';
     q('phone').value='123';q('submit').click();
     q('languageToggle').click();
     if(q('fieldError').hidden||!q('fieldError').textContent.includes('8 to 15')||writes)throw Error();
     q('phone').value='٠١٠٠٠٠٠٠٠٠١';
     q('languageToggle').click();q('languageToggle').click();
     if(document.documentElement.lang!=='en'||document.documentElement.dir!=='ltr'||
        !q('consent').checked||q('phone').value!=='٠١٠٠٠٠٠٠٠٠١'||q('fullName').value!=='عضو تجريبي'||
        !q('modeSummary').textContent.includes('6 stamps')||q('submit').textContent!=='Create my card'||
        location.search!=='?store=qa-coffee&lang=en'||document.documentElement.scrollWidth>innerWidth+1)throw Error();
    }
    q('submit').click();
    step='handoff';
    await wait(()=>document.body.dataset.enrollmentState==='complete');
    const link=q('openCard');
    if(english){
     if(link.textContent!=='Open your card')throw Error();
     q('languageToggle').click();
     if(link.search)throw Error();
     q('languageToggle').click();link.focus();
    }
    if(writes!==1||document.activeElement!==link||link.href!==location.origin+'/card.html'+lang+'#token='+token)throw Error();
    link.click();
    return;
   }
   step='private_card';
   const ready=()=>!q('refreshCard').disabled&&!!q('qrcode').querySelector('canvas');
   await wait(ready);
   timings.cardReadyMs=Math.round(performance.now());
   const decodeStart=performance.now();
   if(!window.checkMemberQR())throw Error();
   timings.decodeMs=Math.round(performance.now()-decodeStart);
   if(location.search!==lang||location.hash!=='#token='+token||document.referrer||reads!==1)throw Error();
   if(q('store').textContent!==profile.store_name||q('customer').textContent!=='عضو تجريبي'||
      q('programTitle').textContent!==profile.branding.program_title||q('stampBar').value!==1||
      q('headerBalanceValue').textContent!==(10).toLocaleString(locale))throw Error();
   if(english&&(document.documentElement.lang!=='en'||document.documentElement.dir!=='ltr'||
      q('showMemberQR').textContent!=='Show QR to cashier'||!q('stampReward').textContent.includes('5 stamps')||
      q('scanRefresh').textContent!=='Refresh card after scan'||q('languageToggle').textContent!=='العربية'))throw Error();
   step='refresh';
   q('showMemberQR').click();
   if(!q('scanDialog').open||!window.checkMemberQR())throw Error();
   const refreshStart=performance.now();
   q('scanRefresh').click();
   await wait(()=>reads===2&&ready());
   timings.refreshMs=Math.round(performance.now()-refreshStart);
   if(!window.checkMemberQR())throw Error();
   if(q('scanDialog').open||q('stampBar').value!==2||q('headerBalanceValue').textContent!==(25).toLocaleString(locale)||
      document.querySelectorAll('#qrcode canvas').length!==1||document.documentElement.scrollWidth>innerWidth+1)throw Error();
   report(true,'enrollment_to_qr_refresh');
  }catch{report(false,step)}
 },{once:true});
})();
