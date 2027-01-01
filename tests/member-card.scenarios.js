/* Browser acceptance uses real HTML/controller and isolated service + QR mocks. */
(async()=>{
'use strict';
const checks=[],errors=[],A='a'.repeat(32),B='b'.repeat(32);
const assert=(ok,msg)=>{if(!ok)throw Error(msg)},sleep=ms=>new Promise(r=>setTimeout(r,ms));
const wait=async predicate=>{for(let i=0;i<400;i++){if(predicate())return;await sleep(5);}throw Error('Member check timed out: '+predicate);};
async function open(suffix='#token='+A){
 await wait(()=>window.__memberQA&&document.getElementById('refreshCard'));
 window.__memberQA.reset();history.replaceState(null,'','/card.html'+suffix);window.dispatchEvent(new HashChangeEvent('hashchange'));
 await wait(()=>document.getElementById('loading').hidden);
 return {w:window,d:document,qa:window.__memberQA,get:id=>document.getElementById(id)};
}
async function settled(c){await wait(()=>!c.get('refreshCard').disabled&&c.get('loading').hidden);}
async function reload(c){c.get('refreshCard').click();await settled(c);}
function visible(c,id){return !c.get(id).hidden;}
try{
 let c=await open();assert(visible(c,'card')&&c.qa.calls.length===1,'initial card');assert(c.qa.calls[0].cache==='no-store'&&c.qa.calls[0].referrerPolicy==='no-referrer'&&c.qa.calls[0].credentials==='omit','request privacy');assert(c.d.querySelector('[data-qr]').dataset.qr===A,'QR must contain raw member token');checks.push('valid points card and private request settings');
 assert(!c.get('wallet-google')&&!c.get('wallet-apple'),'disabled by default');
 c.qa.card.wallet_providers={google:true,apple:true};await reload(c);
 const originalFetch=window.fetch,click=HTMLAnchorElement.prototype.click,links=[];
 HTMLAnchorElement.prototype.click=function(){links.push(this.href);};
 try{
  let count=0;
  window.fetch=async(url,opts)=>{
   count++;
   assert(url.endsWith('/issue-wallet-card')&&opts.redirect==='error'&&JSON.parse(opts.body).public_token===A,'issuer privacy');
   if(JSON.parse(opts.body).provider==='apple')return new Response('PK\x03\x04fixture',{headers:{'Content-Type':'application/vnd.apple.pkpass'}});
   return Response.json({save_url:count===1?'https://example.invalid':'https://pay.google.com/gp/v/save/a.b.c'});
  };
  const google=c.get('wallet-google'),apple=c.get('wallet-apple');
  google.click();apple.click();await wait(()=>!google.disabled);
  assert(count===1&&!links.length,'reject external URL and duplicate click');
  google.click();await wait(()=>!google.disabled);
  apple.click();await wait(()=>!apple.disabled);
  assert(links[0]==='https://pay.google.com/gp/v/save/a.b.c'&&links[1].startsWith('blob:'),'provider handoff');
 }finally{window.fetch=originalFetch;HTMLAnchorElement.prototype.click=click;}
 delete c.qa.card.wallet_providers;await reload(c);
 assert(!c.get('wallet-google')&&!c.get('wallet-apple'),'remove on refresh');
 checks.push('optional native wallet handoff with test responses');
 c=await open();
 const scan=c.get('showMemberQR'),modal=c.get('scanDialog'),qr=c.get('qrcode');
 scan.click();
 assert(modal.open&&modal.contains(qr)&&document.querySelectorAll('[data-qr]').length===1&&c.qa.calls.length===1,'show original QR without a request');
 c.get('closeScan').click();
 assert(!modal.open&&c.get('qrPanel').contains(qr),'restore inline QR');
 checks.push('cashier view uses one QR and restores it');
 assert(c.get('headerBalanceLabel').textContent==='POINTS'&&c.get('headerBalanceValue').textContent,'top wallet balance');
 assert(c.get('summaryProgress').textContent.includes(Number(250).toLocaleString('ar-EG'))&&c.get('summaryValue').textContent==='حسب مكافآت المتجر','earn rate cannot be falsely displayed as redemption cash');
 assert(visible(c,'walletSummary')&&visible(c,'qrPanel')&&c.get('walletSummary').compareDocumentPosition(c.get('qrPanel'))&Node.DOCUMENT_POSITION_FOLLOWING,'wallet structure requires QR before supplementary sections');
 assert(c.get('cardCoverFallback').hidden===false,'cover missing still has brand-safe placeholder');
 assert(c.get('notice').textContent.includes('تحديث الرصيد')&&!c.get('notice').textContent.includes('تحديث الأختام'),'points-only cashier instruction');
 checks.push('brand-first wallet layout and honest value placeholder');
 c.get('saveCardLink').click();await wait(()=>c.qa.copied.length===1);let privateLink=new URL(c.qa.copied[0]);assert(privateLink.pathname==='/card.html'&&privateLink.search===''&&privateLink.hash==='#token='+A,'saved card URL');
 c.qa.clipboardFail=true;c.get('saveCardLink').click();await wait(()=>visible(c,'savedCardLink'));assert(c.get('savedCardLink').value===privateLink.href,'save fallback');
 c.qa.mode='denied';await reload(c);assert(!visible(c,'saveCardLink')&&!visible(c,'savedCardLink')&&!c.get('savedCardLink').value,'revoked link retained');checks.push('private card link can be saved explicitly and is scrubbed on revocation');
 c=await open('?token='+A.toUpperCase());assert(c.w.location.search===''&&c.w.location.hash==='#token='+A,'legacy token canonicalization');checks.push('legacy URL becomes fragment before lookup');
 for(const suffix of ['?token='+A+'#token='+B,'?token='+A+'&token='+A,'#token='+A+'&token='+A,'#token=not-a-token']){c=await open(suffix);assert(c.qa.calls.length===0&&!visible(c,'card')&&!visible(c,'memberControls'),'invalid or ambiguous credentials accepted');}checks.push('ambiguous duplicate and malformed tokens fail without lookup');
 c=await open();c.qa.card={...c.qa.card,points_enabled:false,points_balance:0,stamps:{enabled:true,balance:3,stamps_required:5,reward_name:'QA coffee'}};await reload(c);assert(!visible(c,'memberPoints')&&visible(c,'stampProgress')&&c.get('stampGrid').children.length===5,'stamps-only');checks.push('stamps-only card and earned stamp grid');
 assert(c.get('refreshCard').textContent==='تحديث الأختام','stamp refresh label');
 assert(c.get('headerBalanceLabel').textContent==='STAMPS'&&c.get('headerBalanceValue').textContent==='٣','stamp-only top shows stamps not points');
 assert(c.get('summaryValueColumn').hidden&&c.get('summaryReward').textContent==='QA coffee'&&c.get('walletSummary').classList.contains('stamps-mode'),'stamp reward not fake money');
 assert(c.get('notice').textContent.includes('تحديث الأختام')&&!c.get('notice').textContent.includes('تحديث الرصيد'),'stamp-only cashier instruction');
 checks.push('stamps-only card uses stamp count and reward without money');
 c.qa.card.points_enabled=true;c.qa.card.points_balance=120;await reload(c);assert(visible(c,'memberPoints')&&visible(c,'stampProgress'),'hybrid');assert(c.get('stampGrid').children.length===5,'duplicate stamps on reload');c.qa.card.branding={stamp_mark:'heart'};await reload(c);assert([...c.get('stampGrid').querySelectorAll('.earned')].every(e=>e.textContent==='♥'),'saved heart marks appear on earned stamps');
 c.qa.card.branding={stamp_mark:'<img src=x onerror=alert(1)>'};await reload(c);assert([...c.get('stampGrid').querySelectorAll('.earned')].every(e=>e.textContent==='✓')&&!c.get('stampGrid').querySelector('img'),'invalid mark falls back to check');
 c.qa.card.branding=null;await reload(c);assert(c.get('stampGrid').querySelector('.earned').textContent==='✓','legacy branding fallback');
 checks.push('hybrid refresh does not duplicate stamp marks');
 assert(c.get('headerBalanceLabel').textContent==='POINTS'&&!c.get('summaryValueColumn').hidden&&c.get('summaryReward').textContent.includes('QA coffee'),'hybrid shows points and stamp reward');
 assert(c.get('notice').textContent.includes('تحديث الرصيد والأختام'),'hybrid cashier instruction');
 checks.push('hybrid header and reward retain both programs');
 c.qa.card.branding={points_value_egp_per_point:0.10,layout:'classic',program_title:'QA Coffee Club'};
 await reload(c);
 assert(c.get('summaryValue').textContent.includes(Number(12).toLocaleString('ar-EG'))&&c.get('summaryValue').textContent.endsWith('.00 ج.م'),'configured exact money value');
 // 120 points × 0.10 = EGP 12.00, not 120 EGP merely because earning rate is one point per pound.
 checks.push('store-specific EGP value uses redemption rate rather than earning rate');
 c.qa.card.branding.points_value_egp_per_point=0;await reload(c);
 assert(c.get('summaryValue').textContent==='حسب مكافآت المتجر','invalid or disabled rate cannot invent cash value');
 checks.push('no money balance when rate invalid or absent');
 c.qa.card.branding=null;await reload(c);

 c.qa.card.points_enabled=false;
 c.qa.card.branding={points_value_egp_per_point:'0.10',reward_text:'برنامج النقاط',layout:'classic'};
 await reload(c);
 assert(!visible(c,'memberPoints')&&c.get('headerBalanceLabel').textContent==='STAMPS'&&c.get('headerBalanceValue').textContent==='٣','stamps must be primary even with 120 historical points');
 assert(visible(c,'legacyPointsNotice')&&c.get('legacyPointsNotice').textContent.includes(Number(120).toLocaleString('ar-EG')),'historical points remain visible only as secondary note');
 assert(c.get('summaryReward').textContent==='QA coffee'&&c.get('summaryValue').textContent==='حسب مكافآت المتجر','points branding cannot overwrite stamp reward or show dormant points as cash');
 checks.push('stamps-only stays primary while existing 120 points remain preserved');
 assert(c.get('summaryValueColumn').hidden&&getComputedStyle(c.get('summaryValueColumn')).display==='none','stamps-only VALUE must be visually hidden, not only DOM hidden');
 assert(c.get('cardCover').hidden&&getComputedStyle(c.get('cardCover')).display==='none','empty banner image must remain visually hidden');
 assert(!c.get('cardCoverFallback').hidden&&getComputedStyle(c.get('cardCoverFallback')).display!=='none','cover placeholder remains visible without source');
 checks.push('card CSS really hides unused VALUE and cover image');
 c.get('cardCover').hidden=false;c.get('cardCoverFallback').hidden=true;c.get('fallback').hidden=true;
 assert(getComputedStyle(c.get('cardCoverFallback')).display==='none'&&getComputedStyle(c.get('fallback')).display==='none','loaded cover and logo must hide their placeholders');
 checks.push('image load can visually hide old cover and logo placeholders');
 c.qa.card.points_enabled=true;await reload(c);
 assert(!visible(c,'legacyPointsNotice')&&getComputedStyle(c.get('summaryValueColumn')).display!=='none','switch back to hybrid clears stale stamp-only legacy note and unmasks value');
 checks.push('hybrid refresh resets stamp-only presentation');
 c.qa.card.stamps={enabled:true,balance:2,stamps_required:2,reward_name:''};await reload(c);
 assert(c.get('stampGrid').children.length===2&&c.get('stampReward').textContent.includes('مكافأة المتجر')&&c.get('stampBar').value===2,'minimum goal and reward fallback');
 assert(c.get('stampGrid').querySelector('.earned').getBoundingClientRect().width<=51,'small stamp goal stays compact');
 c.qa.card.stamps={enabled:true,balance:20,stamps_required:100,reward_name:'QA gift'};await reload(c);assert(c.get('stampGrid').children.length===0&&c.get('stampBar').max===100,'large stamp goal');checks.push('large goals use bounded progress rather than oversized grid');
 c.qa.card.points_enabled=false;c.qa.card.stamps=null;await reload(c);
 assert(!visible(c,'card')&&!visible(c,'qrPanel')&&c.get('error').textContent,'incomplete stamp-only backend state must not show fake points card');
 checks.push('missing stamp-only state fails closed rather than misrepresenting points');
 c.qa.card.points_enabled=true;c.qa.card.stamps={enabled:true,balance:20,stamps_required:100,reward_name:'QA gift'};await reload(c);
 c.qa.card.cashback={enabled:false,balance:'12.50',currency:'EGP'};c.qa.card.tier={level:'Gold',next_level:'VIP',remaining:200,currency:'EGP'};await reload(c);assert(visible(c,'creditPanel')&&visible(c,'tierPanel')&&c.get('tierLevel').textContent==='Gold','cashback/tier');checks.push('retained cashback and next-tier progress');
 c.qa.card.referral={code:'c'.repeat(32),store_slug:'qa-coffee',bonus_points:50,min_purchase:100};await reload(c);c.get('copyReferral').click();await wait(()=>c.qa.copied.length);const shared=new URL(c.qa.copied.at(-1));assert(shared.pathname==='/register.html'&&shared.searchParams.get('ref')==='c'.repeat(32)&&!shared.href.includes(A)&&!shared.hash,'private token in invite');checks.push('referral sharing excludes private card credential');
 c.qa.card.branding={program_title:'QA Club',reward_text:'<img src=x onerror=alert(1)>',background_color:'#FFFFFF',text_color:'#112233',accent_color:'#123456',logo_url:'javascript:alert(1)',layout:'cover',cover_url:'https://user:pass@images.invalid/private.png'};await reload(c);assert(c.get('card').style.getPropertyValue('--card-bg')==='#FFFFFF'&&c.get('card').style.getPropertyValue('--card-accent-fg')==='#ffffff','branding');assert(c.get('cardCoverFallback').hidden===false,'unsafe cover must use placeholder');assert(!c.get('logo').hasAttribute('src')&&!c.get('cardCover').hasAttribute('src')&&!c.get('customRewardText').querySelector('img'),'unsafe markup/URL');checks.push('branding contrast and untrusted text/image safety');
 c.qa.card.branding={background_color:'#ffffff',text_color:'#ffffff',accent_color:'#777777'};await reload(c);
 assert(c.get('card').style.getPropertyValue('--card-fg')==='#000000'&&c.get('card').style.getPropertyValue('--card-accent-fg')==='#000000','inaccessible white text or mid-tone accent not corrected');
 assert(getComputedStyle(c.get('summaryProgressLabel')).opacity==='1','summary text must not lose contrast through opacity');
 c.qa.card.branding={background_color:'#000000',text_color:'#000000',accent_color:'#000000'};await reload(c);
 assert(c.get('card').style.getPropertyValue('--card-fg')==='#ffffff'&&c.get('card').style.getPropertyValue('--card-accent-fg')==='#ffffff','dark merchant branding needs legible foreground');
 c.qa.card.branding={background_color:'#ffffff',text_color:'#112233',accent_color:'#123456'};await reload(c);
 assert(c.get('card').style.getPropertyValue('--card-fg')==='#112233','accessible merchant text must be preserved');
 checks.push('merchant brand contrast fallback preserves readable colors');
 c.qa.card.branding=null;c.qa.card.stamps=null;c.qa.card.cashback=null;c.qa.card.tier=null;c.qa.card.referral=null;await reload(c);assert(c.get('headerBalanceLabel').textContent==='POINTS'&&!c.get('walletSummary').classList.contains('stamps-mode'),'stamp header must reset');assert(!c.get('card').classList.contains('v-custom-card')&&!visible(c,'stampProgress')&&!visible(c,'creditPanel')&&!visible(c,'tierPanel')&&!visible(c,'referralPanel'),'stale feature panels');checks.push('removed features and branding reset on reload');
 scan.click();assert(modal.open,'open before refresh');c.qa.mode='hold';c.get('scanRefresh').click();assert(!modal.open&&scan.hidden&&!qr.childElementCount,'clear open QR on refresh');await wait(()=>c.qa.held.length===1);assert(!visible(c,'card')&&!visible(c,'qrPanel')&&!c.get('customer').textContent&&!c.get('qrcode').children.length,'old card visible during refresh');c.qa.mode='ok';c.qa.release(0,{...c.qa.card,points_balance:300});await settled(c);assert(visible(c,'card'),'refresh result');checks.push('refresh clears previous balance and QR until confirmed');
 c.qa.mode='denied';await reload(c);assert(!visible(c,'card')&&!c.get('points').textContent&&!c.get('qrcode').children.length,'revoked old card retained');checks.push('revoked card response scrubs prior data');
 c.qa.mode='offline';await reload(c);assert(!visible(c,'card')&&!c.get('error').textContent.includes(A),'network diagnostic leak');c.qa.mode='ok';await reload(c);assert(visible(c,'card'),'manual retry');checks.push('network failure supports manual retry without diagnostic leakage');
 for(const mode of ['badjson','invalid','limited']){c.qa.mode=mode;await reload(c);assert(!visible(c,'card')&&c.get('error').textContent&&!c.get('error').textContent.includes(A),'invalid data became an empty balance');}checks.push('malformed response invalid balance and rate limiting remain errors');
 c.qa.mode='timeout';await reload(c);assert(c.qa.aborted>0&&!visible(c,'card'),'timeout did not abort');c.qa.mode='ok';await reload(c);checks.push('bounded timeout aborts request and retry recovers');
 delete c.w.QRCode;await reload(c);assert(visible(c,'card')&&visible(c,'copyMemberCode')&&c.get('qrcode').textContent.includes('QR'),'QR missing hides card');c.qa.clipboardFail=true;c.get('copyMemberCode').click();await wait(()=>visible(c,'memberCode'));assert(c.get('memberCode').value===A,'copy fallback');
 c.qa.clipboardFail=false;c.get('copyMemberCode').click();await wait(()=>c.qa.copied.includes(A));
 assert(c.get('memberCode').hidden&&!c.get('memberCode').value,'successful retry clears private code');checks.push('QR library failure retains member view and explicit manual-code fallback');
 c=await open();c.qa.qrMode='throw';await reload(c);assert(scan.hidden&&visible(c,'card')&&!c.get('qrcode').querySelector('[data-qr]'),'QR renderer failed whole card');c.get('copyMemberCode').click();await wait(()=>c.qa.copied.length);assert(c.qa.copied.at(-1)===A,'copy raw token');checks.push('QR render failure is isolated and private code copies correctly');
 c=await open();c.qa.mode='hold';c.get('refreshCard').click();await wait(()=>c.qa.held.length===1);c.qa.mode='ok';c.w.location.hash='token='+B;await wait(()=>c.get('customer').textContent==='Second Member');c.qa.release(0,{...c.qa.card,customer_name:'STALE MEMBER'});await sleep(30);assert(c.get('customer').textContent==='Second Member'&&c.d.querySelector('[data-qr]').dataset.qr===B,'late response replaced member');checks.push('late response cannot overwrite newly selected member');
 c.w.dispatchEvent(new c.w.PageTransitionEvent('pagehide',{persisted:true}));assert(!visible(c,'card')&&!c.get('customer').textContent&&!c.get('memberCode').value,'pagehide did not scrub');c.w.dispatchEvent(new c.w.PageTransitionEvent('pageshow',{persisted:true}));await wait(()=>visible(c,'card'));checks.push('page lifecycle scrubs private view and revalidates restored page');
 c.qa.card.store_name='VeryLongStoreName'.repeat(25);c.qa.card.customer_name='QA Customer '.repeat(30);c.qa.card.serial_number='Q'.repeat(100);await reload(c);assert(c.d.documentElement.scrollWidth<=c.w.innerWidth+1,'horizontal overflow');checks.push('long merchant/member labels fit desktop and mobile');
 c.w.location.hash='token=bad';await wait(()=>c.get('error').textContent&&!visible(c,'memberControls'));assert(!visible(c,'card')&&!c.get('customer').textContent&&!c.get('qrcode').children.length,'invalid navigation retained card');checks.push('invalid navigation clears every prior card detail');
 assert(!errors.length,errors.join('; '));
 const output=document.createElement('pre');output.id='qa-result';output.hidden=true;output.textContent=JSON.stringify({success:true,checks,viewport:innerWidth});document.body.append(output);
}catch(err){const output=document.createElement('pre');output.id='qa-result';output.textContent=JSON.stringify({success:false,error:err.message,checks,errors});document.body.append(output);}
})();
