(async()=>{
 const qa=window.__storeQA,checks=[],$=id=>document.getElementById(id),assert=(v,m)=>{if(!v)throw Error(m)};
 const wait=async fn=>{for(let i=0;i<250;i++){if(fn())return;await new Promise(r=>setTimeout(r,10))}throw Error('Timed out: '+fn)};
 const tick=()=>new Promise(r=>setTimeout(r,30));
 const nav=key=>document.querySelector('#nav [data-section="'+key+'"]').click();
 const textButton=t=>[...document.querySelectorAll('#sectionContent button')].find(b=>b.textContent===t);
 const calls=name=>qa.calls.filter(c=>c.name===name);
 const submit=f=>f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
 const changeStore=id=>{$('storeChooser').value=id;$('storeChooser').dispatchEvent(new Event('change',{bubbles:true}))};
 const rewardForm=async()=>{nav('rewards');await wait(()=>document.querySelector('#sectionContent form'));const f=document.querySelector('#sectionContent form');f.querySelector('input[type=text]').value='QA Coffee';f.querySelector('input[type=number]').value='50';return f};
 const isLogin=()=>$('appView').classList.contains('hidden')&&!$('loginView').classList.contains('hidden');
 try{
  if(['cashier','expired','sdk-missing'].includes(qa.mode)){
   await wait(()=>$('loginError').textContent);assert(isLogin(),'access must remain closed');assert(!$('homeContent').textContent,'no private home');
   if(qa.mode==='cashier')assert(!qa.calls.some(c=>c.table==='stores'),'cashier cannot enumerate manager stores');
   if(qa.mode==='expired')assert(!qa.calls.some(c=>c.table==='store_members'),'unverified session cannot start member lookup');
   if(qa.mode==='sdk-missing')assert($('loginBtn').disabled,'missing SDK disables sign in');
  }else{
   await wait(()=>document.querySelectorAll('#homeContent .stat').length===6&&$('homeContent').getAttribute('aria-busy')==='false');
   assert($('storeName').textContent==='Alpha Cafe','initial store');
   if(qa.mode==='premium-ui'){
    const manifestUrl=document.querySelector('link[rel=manifest]').href;
    assert(manifestUrl===location.origin+'/store.webmanifest','fixed install manifest');
    const manifest=await (await fetch(manifestUrl)).json();
    assert(['scope','id','start_url'].every(k=>manifest[k]==='/store-dashboard.html')&&manifest.display==='standalone','merchant launch excludes session data');
    for(const size of [192,512]){
     const image=new Image();
     image.src=manifest.icons.find(i=>i.sizes===size+'x'+size).src;
     await image.decode();
     assert(image.naturalWidth===size&&image.naturalHeight===size,'decoded store install icon');
    }
    const install=$('installStore'),offer=new Event('beforeinstallprompt',{cancelable:true});
    let prompts=0;offer.prompt=async()=>{prompts++};
    dispatchEvent(offer);
    assert(offer.defaultPrevented&&!install.hidden&&document.documentElement.scrollWidth<=innerWidth+1,'store install affordance');
    install.click();install.click();
    assert(install.hidden&&prompts===1,'one user action per prompt');
    dispatchEvent(offer);dispatchEvent(new Event('appinstalled'));
    assert(install.hidden,'installed app clears stale prompt');
   }
   if(qa.mode==='customer-activity'){
    nav('customers');await wait(()=>textButton('عرض'));
    const members=[...document.querySelectorAll('#sectionContent button')].filter(el=>el.textContent==='عرض');
    qa.pause='get-customer-details';members[0].click();await wait(()=>qa.hold);
    members[1].click();await wait(()=>$('customerActivity')&&textButton('حفظ البيانات'));
    qa.hold();await tick();
    const panel=$('customerActivity');
    assert(document.querySelector('#sectionContent form input').value==='second member','late customer cannot replace editor');
    assert(panel.textContent.includes('VL-…BBBBBB')&&!panel.textContent.includes('B'.repeat(32)),'short receipt reference');
    qa.pause='list-redemptions';textButton('الاستبدالات').click();await wait(()=>qa.hold);
    textButton('حركة النقاط').click();qa.hold();await tick();
    assert(panel.textContent.includes('reviewed debit'),'late reward cannot replace points');
    qa.foreign=true;textButton('الاستبدالات').click();await wait(()=>textButton('إعادة تحميل السجل'));
    assert(!panel.querySelector('table'),'reject mixed members');
    qa.foreign=false;textButton('إعادة تحميل السجل').click();await wait(()=>textButton('التالي'));
    textButton('التالي').click();await wait(()=>panel.textContent.includes((80).toLocaleString('ar-EG')));
    const reads=calls('list-redemptions');
    assert(reads.every(c=>c.body.store_id==='store-a'&&c.body.customer_id==='second')&&reads.at(-1).body.page===2,'scoped history page');
    qa.empty=true;textButton('الاستبدالات').click();await wait(()=>panel.textContent.includes('لا توجد بيانات'));
    assert(document.documentElement.scrollWidth<=innerWidth+1,'activity fits viewport');
   }else if(qa.mode==='campaign-search'){
    qa.drafts=Array.from({length:23},(_,i)=>({id:'draft-'+i,store_id:i===22?'store-b':'store-a',revision:'v1',
     title:i===21?'Coffee 20%':'Sample '+i,message:'Text '+i,mode:i===21?'return_visit':'periodic',interval_days:7,send_time:'13:00'}));
    const rows=()=>document.querySelectorAll('.nt-row');
    nav('notifications');await wait(()=>rows().length===20);
    textButton('التالي').click();await wait(()=>rows().length===2);
    assert(rows()[1].textContent.includes('Coffee'),'second page and tenant scope');
    const form=document.querySelector('.nt-search'),query=form.querySelector('input'),filter=form.querySelector('select');
    qa.pause='notification_drafts';query.value='Sample';submit(form);await wait(()=>qa.hold);
    query.value='20%';filter.value='return_visit';filter.dispatchEvent(new Event('change'));
    await wait(()=>rows().length===1);qa.hold();await tick();
    assert(rows().length===1&&rows()[0].textContent.includes('Coffee'),'late response discarded');
    textButton('نسخ كمسودة').click();await wait(()=>document.querySelector('.nt-grid'));
    const title=document.querySelector('.nt-grid input[type=text]');
    assert(title.value==='Coffee 20%'&&document.querySelector('.nt-grid textarea').value==='Text 21','copy includes original settings');
    const body=document.querySelector('.nt-grid textarea');
    const setBody=text=>{body.value=text;body.dispatchEvent(new Event('input',{bubbles:true}))};
    document.querySelector('.nt-delivery').open=true;
    for(const [sample,encoding,parts] of [['a'.repeat(160),'GSM-7',1],['^'.repeat(81),'GSM-7',2],['ع'.repeat(70),'Unicode',1],['ع'.repeat(71),'Unicode',2],['😀'.repeat(67),'Unicode',3]]){
     setBody(sample);
     assert($('smsEstimate').textContent.includes(encoding)&&$('smsEstimate').textContent.endsWith(parts.toLocaleString('ar-EG')),'SMS boundary '+encoding+' '+parts);
    }
    setBody('https://qa.invalid/card.html#token=PRIVATE_FIXTURE');
    submit(document.querySelector('.nt-grid form'));await tick();
    assert(qa.drafts.length===23&&!document.querySelector('.nt-preview').textContent.includes('PRIVATE_FIXTURE')&&document.querySelector('.nt-grid [role=alert]').textContent.includes('احذف'),'private link excluded from preview and draft save');
    setBody('https://qa.invalid/register.html?store=alpha');
    title.value='New draft';qa.failDraftRead=true;submit(document.querySelector('.nt-grid form'));
    await wait(()=>textButton('إعادة تحميل المسودات'));
    assert($('sectionContent').textContent.includes('اتحفظت المسودة')&&qa.drafts[0].id!=='draft-21'&&qa.drafts[0].title==='New draft','save remains confirmed on list failure');
    assert(qa.drafts.find(d=>d.id==='draft-21').title==='Coffee 20%'&&qa.drafts.length===24,'copy leaves original intact');
    qa.failDraftRead=false;textButton('إعادة تحميل المسودات').click();await wait(()=>rows().length===20);
    assert(rows()[0].textContent.includes('New draft')&&document.documentElement.scrollWidth<=innerWidth+1,'retry reads only and fits screen');
    query.value='Nothing';submit(form);await wait(()=>$('sectionContent').textContent.includes('لا توجد مسودات مطابقة'));
    textButton('مسح البحث').click();await wait(()=>rows().length===20);
   }else if(qa.mode==='loyalty-retention'){
    nav('notifications');await wait(()=>document.querySelector('.nt-grid'));
    const choice=m=>document.querySelector('.nt-modes [value="'+m+'"]').click();
    choice('return_visit');textButton('صالون · ٢١ يوم').click();
    const days=$('returnDays'),clock=$('draftClock'),preview=document.querySelector('.nt-audience');
    const edit=(el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}))};
    assert(days.value==='21'&&!preview.hidden&&document.querySelector('.nt-preview').textContent.includes('قصّة جديدة'),'salon preset');
    edit(clock,'08:59');assert(!clock.checkValidity(),'quiet hours');
    edit(clock,'20:59');assert(clock.checkValidity(),'last minute');
    textButton('معاينة أعداد العملاء').click();await wait(()=>preview.querySelectorAll('.stat').length===4);
    assert(JSON.stringify(calls('store-analytics').at(-1).body)===JSON.stringify({action:'return_visit',interval_days:21,store_id:'store-a'}),'scoped aggregate only');
    assert(document.documentElement.scrollWidth<=innerWidth+1,'retention layout fits');
    edit(days,'22');assert(!preview.querySelector('.stat'),'expire old audience');
    qa.pause='store-analytics';textButton('معاينة أعداد العملاء').click();await wait(()=>qa.hold);
    choice('periodic');qa.hold();await tick();
    assert(preview.hidden&&!preview.querySelector('.stat')&&!clock.min,'late result discarded');
    choice('return_visit');textButton('كافيه · ٧ أيام').click();assert(days.value==='7','cafe preset');
    textButton('متجر · ٣٠ يوم').click();assert(days.value==='30','retail preset');
   }
   else if(qa.mode==='premium-ui'){
    const sidebar=document.querySelector('.sidebar'),welcome=document.querySelector('.welcome');
    assert(getComputedStyle(sidebar).backgroundImage.includes('gradient'),'merchant premium sidebar background');
    assert(getComputedStyle(welcome).backgroundImage.includes('gradient'),'merchant branded welcome panel');
    assert(document.querySelectorAll('.nav button').length>=12,'merchant navigation remains complete');
    assert(document.documentElement.scrollWidth<=innerWidth+1,'premium merchant shell must fit viewport');
    const period=document.querySelector('.activity-chart select');
    const initial=calls('store-analytics')[0].body;
    assert(initial.store_id==='store-a'&&initial.branch_id===null&&initial.timezone==='Africa/Cairo'&&Date.parse(initial.to_date)-Date.parse(initial.from_date)===6*86400000,'weekly store activity scoped');
    document.querySelector('[data-measure="transactions"]').click();
    assert(document.querySelector('.activity-summary').textContent.includes('فاتورة')&&calls('store-analytics').length===1,'change metric without refetch');
    period.value='30';period.dispatchEvent(new Event('change'));
    await wait(()=>calls('store-analytics').length===2&&document.querySelector('.activity-bars'));
    const month=calls('store-analytics')[1].body;
    assert(Date.parse(month.to_date)-Date.parse(month.from_date)===29*86400000,'30 Cairo days inclusive');
    if(innerWidth<=900){
     assert(!$('nav').offsetWidth,'mobile navigation collapses');
     $('openSections').click();
     assert($('nav').offsetWidth&&$('openSections').getAttribute('aria-expanded')==='true','mobile navigation opens');
     $('openSections').click();
    }
    const toggle=$('storeTheme'),was=document.documentElement.dataset.theme==='dark';
    toggle.click();
    assert((document.documentElement.dataset.theme==='dark')!==was,'merchant theme toggle changes mode');
    assert(toggle.getAttribute('aria-pressed')===String(!was),'theme announced to assistive devices');
    try{assert(localStorage.getItem('velora-store-theme')===(!was?'dark':'light'),'theme choice persisted')}catch(e){if(e.name!=='SecurityError')throw e}
    toggle.click();
    assert((document.documentElement.dataset.theme==='dark')===was,'theme can be restored');
   }else if(['launch-points','launch-stamps','launch-hybrid'].includes(qa.mode)){
    nav('launch');
    await wait(()=>document.querySelector('#sectionContent .v-launch-progress')&&document.querySelector('#sectionContent').getAttribute('aria-busy')==='false');
    assert(calls('store-launch-readiness').length===1&&calls('store-launch-readiness')[0].body.store_id==='store-a','launch status scoped to selected merchant');
    const progress=document.querySelector('#sectionContent progress'),content=document.querySelector('#sectionContent').textContent;
    if(qa.mode==='launch-stamps'){
      assert(progress.max===2&&progress.value===2,'stamps-only does not require a first sale before onboarding');
      assert(content.includes('اختيارية للأختام')&&content.includes('إضافة واستبدال الختم'),'stamps guide separate manual earn and redemption');
      assert(!content.includes('النظام الحالي: Points'),'stamps mode reflected in UI');
    }else{
      assert(progress.max===4&&progress.value===3,'points program requires a first completed invoice');
      assert(content.includes('أول فاتورة مكتملة')&&!content.includes('اختيارية للأختام'),'points launch keeps first sale requirement');
    }
    assert(content.includes('مؤشر إعداد النشاط وليس شهادة جاهزية'),'do not claim native wallet or device launch readiness');
    assert(document.documentElement.scrollWidth<=innerWidth+1,'launch checklist fits mobile');
    const activity=document.querySelector('#sectionContent .v-activity');
    assert(activity.querySelectorAll('li').length===({'launch-points':2,'launch-stamps':3,'launch-hybrid':4})[qa.mode],'only relevant activity');
    if(qa.mode==='launch-points')assert(activity.textContent.includes('غير متاح'),'missing historical data must not claim completion');
    else assert(activity.textContent.includes('إضافة ختم مستقلموجود')&&activity.textContent.includes('استبدال مكافأة بالأختاملسه مفيش'),'independent stamp activity');
    if(qa.mode==='launch-hybrid'){
     let blocked=true;const copied=[];
     Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{if(blocked)throw Error('denied');copied.push(value)}}});
     textButton('QR تسجيل العملاء').click();
     await wait(()=>$('enrollmentUrl'));
     const url=location.origin+'/register.html?store=alpha',copy=textButton('نسخ رابط التسجيل');
     assert($('enrollmentUrl').readOnly&&$('enrollmentUrl').value===url,'public URL must contain only selected store');
     const poster=new URL(document.querySelector('a[href*="registration-qr.html"]').href);
     assert(poster.origin===location.origin&&poster.searchParams.get('store')==='alpha'&&poster.searchParams.get('name')==='Alpha Cafe','correct branchless public poster');
     copy.click();await wait(()=>$('enrollmentCopyStatus').textContent.includes('يدويًا'));
     assert($('enrollmentUrl').selectionEnd===url.length&&$('enrollmentUrl').selectionStart===0,'manual selection');
     blocked=false;copy.click();await wait(()=>copied.length===1&&!copy.disabled);
     assert(copied[0]===url&&document.documentElement.scrollWidth<=innerWidth+1,'copy safe URL and fit screen');
     const language=$('enrollmentLanguage');
     language.value='en';language.dispatchEvent(new Event('change'));
     assert(!$('enrollmentCopyStatus').textContent&&$('enrollmentUrl').value===url+'&lang=en','English link clears old confirmation');
     assert(document.querySelector('a[href*="registration-qr.html"]').href===poster.href+'&lang=en','poster uses same locale');
     copy.click();await wait(()=>copied.length===2&&!language.disabled);
     assert(copied[1]===url+'&lang=en','copy English registration');
     language.value='ar';language.dispatchEvent(new Event('change'));
     assert($('enrollmentUrl').value===url,'restore Arabic default');
     changeStore('store-b');await wait(()=>$('storeName').textContent==='Beta Studio'&&!$('enrollmentUrl'));
     copy.click();await tick();assert(copied.length===2,'detached store link cannot copy');
    }
   }else if(['overview','admin'].includes(qa.mode)){
    assert(qa.calls.some(c=>c.auth==='getUser'),'verify saved user');assert($('storeChooser').options.length===2,'two scoped stores');assert(calls('get-store-overview')[0].body.store_id==='store-a','overview scoped');
    changeStore('store-b');await wait(()=>$('storeName').textContent==='Beta Studio'&&$('homeContent').getAttribute('aria-busy')==='false');assert(calls('get-store-overview').at(-1).body.store_id==='store-b','second store scoped');
   }else if(qa.mode==='read-switch'){
    qa.pause='list-customers';nav('customers');await wait(()=>qa.hold);changeStore('store-b');await wait(()=>$('homeContent').getAttribute('aria-busy')==='false');qa.hold();await tick();
    assert(!$('sectionContent').textContent.includes('Alpha Member'),'late old store customer must not render');assert($('storeName').textContent==='Beta Studio','new context kept');
   }else if(qa.mode==='stale-form'){
    const f=await rewardForm();changeStore('store-b');await wait(()=>$('homeContent').getAttribute('aria-busy')==='false');submit(f);await tick();assert(!calls('create-reward').length,'detached form must not write');
   }else if(['mutation-lock','mutation-logout','failed-write'].includes(qa.mode)){
    const f=await rewardForm();
    if(qa.mode==='failed-write'){
     qa.failWrite=true;submit(f);await wait(()=>f.querySelector('.error').textContent);assert(!f.querySelector('fieldset').disabled,'form unlocked');assert(!$('storeChooser').disabled,'context unlocked');assert(calls('create-reward').length===1,'no automatic retry');
    }else{
     qa.pause='create-reward';submit(f);submit(f);await wait(()=>qa.hold);assert(calls('create-reward').length===1,'duplicate submit blocked');assert(f.querySelector('input').matches(':disabled'),'all fields frozen');assert($('storeChooser').disabled,'store lock');
     if(qa.mode==='mutation-lock'){
      changeStore('store-b');assert($('storeChooser').value==='store-a','programmatic store switch blocked');document.querySelector('#nav [data-section=customers]').dispatchEvent(new Event('click',{bubbles:true}));assert(!calls('list-customers').length,'navigation locked during write');qa.hold();await wait(()=>calls('list-rewards').length===2&&!$('storeChooser').disabled);assert(calls('create-reward')[0].body.store_id==='store-a','write bound to original store');
     }else{
      $('logoutBtn').click();assert(isLogin(),'logout may scrub in-flight write');qa.hold();await tick();assert(!$('homeContent').textContent&&!$('sectionContent').textContent,'write response cannot restore logged-out view');
     }
    }
   }else if(['signout-pending','signout-error'].includes(qa.mode)){
    qa.pause='signOut';$('logoutBtn').click();assert(isLogin(),'immediate logout before network');assert(!$('homeContent').textContent&&!$('sectionContent').textContent&&!$('storeName').textContent&&!$('userRole').textContent,'scrub all records');await wait(()=>qa.hold);qa.hold();await wait(()=>!$('loginBtn').disabled);assert(qa.calls.find(c=>c.auth==='signOut').options.scope==='local','local signout only');if(qa.mode==='signout-error')assert($('loginError').textContent,'failure not reported as server success');
   }else if(qa.mode==='external-signout'){
    qa.emit('SIGNED_OUT');assert(isLogin()&&!$('homeContent').textContent,'external logout scrubs view');
   }else if(qa.mode==='login-race'){
    qa.emit('SIGNED_OUT');qa.pause='store_members';$('email').value='owner@example.invalid';$('password').value='synthetic-password';submit($('loginForm'));await wait(()=>qa.hold);qa.emit('SIGNED_OUT');qa.hold();await tick();assert(isLogin()&&!$('homeContent').textContent,'late login context must not reopen dashboard');
   }else if(qa.mode==='page-restore'){
    dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));assert(isLogin(),'pagehide scrub');qa.verified=false;dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));await wait(()=>$('loginError').textContent);assert(isLogin()&&!$('homeContent').textContent,'restored session reverified');assert(qa.calls.filter(c=>c.auth==='getUser').length===2,'second server user check');
   }else if(['wallet-link-refresh-failure','wallet-disable-refresh-failure','wallet-link-store-switch'].includes(qa.mode)){
    nav('wallet');await wait(()=>textButton('عرض'));textButton('عرض').click();
    await wait(()=>document.querySelector('#sectionContent form'));
    const form=document.querySelector('#sectionContent form');
    const reason=form.querySelector('input[type=text]');assert(!!reason,'reason field');reason.value='QA test card rotation';
    if(qa.mode==='wallet-disable-refresh-failure'){const choice=form.querySelector('select');choice.value='disable';choice.dispatchEvent(new Event('change'));}
    qa.failWalletRefresh=true;
    submit(form);await wait(()=>calls('manage-web-card').length===1);
    const requested=calls('manage-web-card')[0].body;
    assert(requested.store_id==='store-a'&&requested.request_id,'request is scoped and idempotent');
    await wait(()=>textButton('تحديث قائمة الكروت'));
    const link=document.querySelector('#sectionContent a[href*="card.html#token="]');
    if(qa.mode==='wallet-disable-refresh-failure'){
     assert(!link,'disable must not reveal a private link');
     assert(document.querySelector('#sectionContent').textContent.includes('تم إيقاف الكارت بنجاح'),'confirmed disable visible');
    }else{
     assert(link&&link.hash==='#token='+ 'a'.repeat(32),'confirmed private URL survives list failure');
     assert(!!textButton('نسخ الرابط الخاص'),'confirmed link remains actionable');
     assert(!document.querySelector('#sectionContent form'),'completed form removed');
     if(qa.mode==='wallet-link-store-switch'){
      changeStore('store-b');
      await wait(()=>$('storeName').textContent==='Beta Studio'&&$('homeContent').getAttribute('aria-busy')==='false');
      assert(!document.querySelector('a[href*="card.html#token="]'),'private URL removed after store switch');
     }
    }
   }else if(qa.mode==='loyalty-reconciliation'){
    nav('transactions');
    await wait(()=>textButton('إلغاء'));
    const root=$('sectionContent'),panel=root.querySelector('details'),f=panel.querySelector('form');
    const [code,reason]=f.querySelectorAll('input'),writes=()=>calls('cancel-sale-transaction');
    panel.open=true;
    const receipt='VL-'+'B'.repeat(32);
    reason.value='  مراجعة الإيصال  ';code.value='VL-123';
    submit(f);await wait(()=>f.querySelector('.error').textContent);
    assert(!writes().length,'invalid receipt never submitted');
    code.value=receipt.toLowerCase();window.confirm=()=>false;submit(f);await tick();
    assert(!writes().length,'dismissed confirmation has no effect');
    window.confirm=()=>true;qa.pause='cancel-sale-transaction';submit(f);await wait(()=>qa.hold);submit(f);
    assert(writes().length===1&&$('storeChooser').disabled,'pending settlement locked');
    const request=writes()[0].body;
    assert(request.store_id==='store-a'&&request.verification_code===receipt&&!request.transaction_id&&request.reason==='مراجعة الإيصال','standalone settlement scoped and normalized');
    qa.hold();await wait(()=>panel.textContent.includes('تمت تسوية الإيصال'));
    assert(!code.value&&!reason.value&&panel.textContent.includes('رصيد الخصم المسترد '+(2.5).toLocaleString('ar-EG')),'private fields cleared and credited amount shown');
    qa.replay=true;code.value=receipt;reason.value='مراجعة الإيصال';submit(f);
    await wait(()=>panel.textContent.includes('دون تغيير إضافي'));qa.replay=false;
    textButton('إلغاء').click();
    const cancel=textButton('تأكيد الإلغاء الكامل').form;
    cancel.querySelector('input').value='إلغاء كامل';submit(cancel);
    await wait(()=>root.textContent.includes('تم تأكيد إلغاء الفاتورة'));
    assert(writes().length===3&&writes()[2].body.transaction_id==='qa-sale'&&!writes()[2].body.verification_code&&root.textContent.includes('الأختام المعكوسة '+(1).toLocaleString('ar-EG')),'sale action separate and stamp reversal shown');
    assert(!root.textContent.includes('A'.repeat(32))&&!root.textContent.includes(receipt)&&document.documentElement.scrollWidth<=innerWidth+1,'masked codes and responsive layout');
    nav('settings');await wait(()=>textButton('سجل الأختام'));textButton('سجل الأختام').click();
    await wait(()=>root.textContent.includes('عكس ختم'));textButton('Cashback').click();
    await wait(()=>root.textContent.includes('استرداد خصم'));
    assert(!root.textContent.includes('A'.repeat(32)),'history masks receipt code');
    nav('transactions');await wait(()=>textButton('مراجعة التسوية'));
    const stale=textButton('مراجعة التسوية').form;
    stale.querySelector('input').value=receipt;changeStore('store-b');await tick();
    assert(!stale.isConnected&&!root.querySelector('input'),'store switch removes receipt inputs');
   }else if(['loyalty-points','loyalty-stamps','loyalty-hybrid'].includes(qa.mode)){
    nav('settings');
    await wait(()=>document.querySelectorAll('#sectionContent input[name="loyaltyMode"]').length===3);
    const radios=[...document.querySelectorAll('#sectionContent input[name="loyaltyMode"]')];
    const selected=()=>radios.find(r=>r.checked)?.value;
    const expected=qa.mode.slice('loyalty-'.length);
    const section=()=>document.querySelector('#sectionContent .v-mode-points-settings');
    const stampFields=()=>document.querySelector('#sectionContent input[max="100"][min="2"]');
    const rewardField=()=>document.querySelector('#sectionContent input[maxlength="120"]');
    assert(selected()===expected,'mode matches current store program');
    assert(!!section()&&!!stampFields()&&!!rewardField(),'program-specific settings present');
    assert(section().hidden===(expected==='stamps'),'points settings must be hidden only for stamps-only');
    assert(stampFields().disabled===(expected==='points'),'stamp inputs must be disabled in points-only');
    assert(document.querySelector('#sectionContent').textContent.includes('لا تمنح الفاتورة ختمًا تلقائيًا')||document.querySelector('#sectionContent').textContent.includes('يسجلها الكاشير'),'manual stamp accrual is explained');

    const preview=document.querySelector('#sectionContent .stamp-demo');
    assert(preview&&!!preview.getClientRects().length===(expected!=='points'),'preview follows selected program');
    if(expected!=='points'){
     const saved=stampFields().value;
     const before=calls('stamp-loyalty').length;
     for(const invalid of ['1','2.5','101','']){
      stampFields().value=invalid;stampFields().dispatchEvent(new Event('input'));
      assert(!stampFields().checkValidity()&&stampFields().getAttribute('aria-invalid')==='true'&&preview.querySelector('progress').hidden,'invalid stamp target blocked');
      stampFields().form.requestSubmit();
     }
     for(let goal=2;goal<=100;goal++){
      stampFields().value=String(goal);stampFields().dispatchEvent(new Event('input'));
      const bar=preview.querySelector('progress');
      assert(stampFields().checkValidity()&&bar.max===goal&&bar.value===0&&!bar.hidden,'every integer goal starts empty: '+goal);
      assert(preview.querySelector('.demo-grid').childElementCount===(goal<=20?goal:0),'stamp grid bounded: '+goal);
     }
     preview.querySelector('button[value="2"]').click();
     assert(stampFields().checkValidity()&&preview.querySelector('.demo-grid').childElementCount===2,'minimum goal');
     preview.querySelector('button[value="5"]').click();
     const add=preview.querySelector('.demo-add');
     for(let i=0;i<5;i++)add.click();
     assert(add.disabled&&preview.querySelectorAll('.done').length===5&&preview.textContent.includes('جاهز للاستبدال'),'demo reward threshold');
     preview.querySelector('.demo-actions button:last-child').click();
     assert(preview.querySelector('progress').value===0,'reset only preview');
     preview.querySelector('button[value="100"]').click();
     for(let i=0;i<100;i++)add.click();
     assert(add.disabled&&preview.querySelector('progress').value===100&&preview.textContent.includes('جاهز للاستبدال'),'100-stamp reward reached');
     assert(preview.querySelector('progress').max===100&&!preview.querySelector('.demo-grid').childElementCount,'large target uses progress');
     stampFields().value=saved;stampFields().dispatchEvent(new Event('input'));
     assert(calls('stamp-loyalty').length===before,'preview made no stamp requests');
    }
    const target=expected==='points'?'stamps':expected==='stamps'?'points':'stamps';
    const next=radios.find(r=>r.value===target);
    next.checked=true;next.dispatchEvent(new Event('change',{bubbles:true}));
    assert(selected()===target,'switching selected mode');
    assert(section().hidden===(target==='stamps'),'switch immediately hides inappropriate points controls');
    assert(stampFields().disabled===(target==='points'),'switch immediately locks unrelated stamp inputs');
    assert(!!document.querySelector('#sectionContent .v-mode-chosen'),'selected option has visible state');
    const form=document.querySelector('#sectionContent input[name="loyaltyMode"]').closest('form');
    if(target==='stamps'){
     stampFields().value=expected==='hybrid'?'100':'2';stampFields().dispatchEvent(new Event('input'));
    }
    submit(form);
    await wait(()=>calls('stamp-loyalty').some(c=>c.body.action==='mode'));
    const change=calls('stamp-loyalty').find(c=>c.body.action==='mode');
    assert(change.body.mode===target&&change.body.store_id==='store-a','save scoped to merchant and selected mode');
    if(target==='stamps')assert(change.body.stamps_required===(expected==='hybrid'?100:2),'save uses the exact chosen goal');
    assert(!calls('update-loyalty-settings').length,'switch does not accidentally change points rate');
    await wait(()=>qa.loyaltyMode===target);
    assert(document.documentElement.scrollWidth<=innerWidth+1,'loyalty mode settings fit actual viewport');
   }else if(qa.mode==='designer-cover-crop'){
    nav('branding');await wait(()=>document.querySelector('.v-cover-upload'));
    const panel=document.querySelector('.v-cover-upload'),editor=document.querySelector('.v-brand-editor form'),file=panel.querySelector('input[type=file]'),crop=panel.querySelector('.v-studio-crop'),canvas=crop.querySelector('canvas'),y=crop.querySelector('.v-crop-y');
    const oldCover=editor.querySelectorAll('input[type=url]')[1].value;
    const image=document.createElement('canvas');image.width=image.height=400;
    const ctx=image.getContext('2d');ctx.fillStyle='#ff0000';ctx.fillRect(0,0,400,200);ctx.fillStyle='#0000ff';ctx.fillRect(0,200,400,200);
    const blob=await new Promise(resolve=>image.toBlob(resolve,'image/png'));
    function pick(f){const data=new DataTransfer();data.items.add(f);file.files=data.files;file.dispatchEvent(new Event('change',{bubbles:true}))}
    pick(new File([blob],'cover.png',{type:'image/png'}));await wait(()=>!crop.hidden);
    assert(!qa.uploads?.length,'selection and crop make no upload');
    assert(canvas.width===1300&&canvas.height===500&&crop.querySelector('.v-crop-x').disabled&&!y.disabled,'wide crop and relevant axis');
    y.value='0';y.dispatchEvent(new Event('input'));let pixel=canvas.getContext('2d').getImageData(650,250,1,1).data;
    assert(pixel[0]>240&&pixel[2]<10,'top crop shows red');
    y.value='100';y.dispatchEvent(new Event('input'));pixel=canvas.getContext('2d').getImageData(650,250,1,1).data;
    assert(pixel[2]>240&&pixel[0]<10,'bottom crop shows blue');
    editor.requestSubmit();await wait(()=>editor.querySelector('.error').textContent.includes('الغلاف الجديد'));
    assert(!calls('card-branding').some(c=>c.body.action==='save'),'unuploaded crop cannot silently save');
    const upload=[...panel.querySelectorAll('button')].find(b=>b.textContent==='رفع الصورة');
    qa.failUpload=true;upload.click();await wait(()=>panel.textContent.includes('Rejected fixture upload'));
    assert(!crop.hidden&&editor.querySelectorAll('input[type=url]')[1].value===oldCover,'failed upload preserves draft and prior URL');
    qa.failUpload=false;upload.click();await wait(()=>crop.hidden&&qa.uploads.length===2);
    const sent=qa.uploads[1],bitmap=await createImageBitmap(sent.blob);const sample=document.createElement('canvas');sample.width=bitmap.width;sample.height=bitmap.height;
    sample.getContext('2d').drawImage(bitmap,0,0);bitmap.close();
    pixel=sample.getContext('2d').getImageData(650,250,1,1).data;
    assert(sent.bucket==='velora-brand-assets'&&sent.objectPath.startsWith('store-a/cover/')&&sent.options.upsert===false&&sample.width===1300&&sample.height===500&&pixel[2]>220&&pixel[0]<30,'uploaded encoded bytes contain chosen crop in scoped object');
    assert(!calls('card-branding').some(c=>c.body.action==='save'),'upload does not publish branding');
    const newUrl=editor.querySelectorAll('input[type=url]')[1].value;
    pick(new File(['bad'],'bad.png',{type:'image/png'}));await wait(()=>file.value==='');
    assert(crop.hidden&&editor.querySelectorAll('input[type=url]')[1].value===newUrl,'invalid replacement preserves uploaded crop URL');
    editor.requestSubmit();await wait(()=>document.querySelector('.v-studio-dialog')?.open);
    document.querySelector('.v-studio-dialog').querySelectorAll('button')[1].click();
    await wait(()=>calls('card-branding').some(c=>c.body.action==='save'));
    assert(calls('card-branding').find(c=>c.body.action==='save').body.cover_url===newUrl,'explicit save uses cropped uploaded asset');
   }else if(['wallet-designer-points','wallet-designer-stamps','designer-min','designer-hybrid'].includes(qa.mode)){
    nav('branding');await wait(()=>document.querySelector('#sectionContent .v-wallet-preview'));
    const root=document.querySelector('#sectionContent .v-wallet-preview');
    assert(root.querySelector('.v-preview-head')&&root.querySelector('.v-preview-media')&&root.querySelector('.v-preview-summary')&&root.querySelector('.v-preview-qr'),'Wallet layout sections');
    const positions=['.v-preview-head','.v-preview-media','.v-preview-summary','.v-preview-qr'].map(s=>root.querySelector(s).getBoundingClientRect().top);
    assert(positions.every((v,i)=>i===0||v>=positions[i-1]),'Wallet header, banner, summary and QR order');
    assert(root.querySelector('.v-preview-qr-pattern').getBoundingClientRect().width>=180,'prominent QR placeholder');
    assert(!root.textContent.includes('token='),'preview may not reveal a real membership token');
    assert(root.querySelector('.v-preview-merchant strong').textContent==='Alpha Cafe','merchant-branded card');
    const choices=document.querySelectorAll('.v-palette-grid button');
    assert(choices.length===6,'six per-store palettes');
    const prior=root.style.getPropertyValue('--preview-bg');
    assert(document.querySelector('#brandingDraftStatus').dataset.dirty==='false','initial branding matches saved settings');
    const poster=document.querySelector('.v-studio-poster');const posterUrl=new URL(poster.href);
    assert(posterUrl.pathname.endsWith('/registration-qr.html')&&posterUrl.searchParams.get('store')==='alpha'&&!posterUrl.hash&&!posterUrl.searchParams.has('token'),'registration poster is public and store scoped');
    choices[3].click();
    assert(root.style.getPropertyValue('--preview-bg')==='#fbe3ea'&&choices[3].getAttribute('aria-pressed')==='true','palette preview');
    assert(root.querySelector('.v-preview-merchant strong').textContent==='Alpha Cafe','palette keeps store identity');
    assert(document.querySelector('#brandingDraftStatus').dataset.dirty==='true','palette updates draft status');
    choices[3].parentElement.nextElementSibling.click();
    assert(root.style.getPropertyValue('--preview-bg')===prior,'restore saved colors');
    const editor=document.querySelector('.v-brand-editor form');
    const [back,ink,accent]=editor.querySelectorAll('input[type=color]');
    const [logo,cover]=editor.querySelectorAll('input[type=url]');
    logo.value='https://qa.invalid/logo.png';cover.value='https://qa.invalid/cover.png';
    ink.value=back.value;ink.dispatchEvent(new Event('input'));
    const improve=textButton('اختيار لون نص أوضح');
    assert(!improve.hidden,'low contrast guidance');
    assert(root.style.getPropertyValue('--preview-ink')==='#000000','preview uses readable foreground without silently changing input');
    improve.click();
    assert(improve.hidden&&ink.value==='#000000'&&back.value===prior&&document.activeElement===ink,'contrast correction changes only text color');
    textButton('استعادة ألوان Velora').click();
    assert(root.style.getPropertyValue('--preview-bg')==='#18382f'&&accent.value==='#e8bd71','Velora color defaults');
    assert(root.querySelector('.v-preview-program').textContent==='QA Club'&&root.querySelector('.v-preview-marketing').textContent==='مكافأة خاصة','colors retain title and reward');
    assert(logo.value.endsWith('/logo.png')&&cover.value.endsWith('/cover.png')&&editor.querySelector('select').value==='cover','color reset keeps unsaved images and cover layout');
    assert(!calls('card-branding').some(c=>c.body.action==='save'),'preview must never persist without explicit save');
    const counter=root.querySelector('.v-preview-counter'),summary=root.querySelector('.v-preview-summary'),valueColumn=summary.querySelectorAll('.v-preview-summary-cell')[1];
    const demo=root.querySelector('.v-preview-stamps'),bar=demo.querySelector('progress');
    assert(demo.hidden===(qa.mode==='wallet-designer-points'),'only stamp programs show the stamp reward');
    const marks=demo.querySelector('.v-studio-stamp-marks');
    assert(marks.hidden===(qa.mode==='wallet-designer-points'||qa.mode==='designer-hybrid'),'bounded stamp grid only for small stamp goals');
    if(!marks.hidden)assert(marks.children.length===bar.max&&marks.querySelectorAll('.earned').length===bar.value,'stamp marks match actual configured threshold');
    const mark=editor.querySelector('#brandingStampMark');assert(mark&&mark.disabled===(qa.mode==='wallet-designer-points')&&mark.value==='check','default mark and points-only control');
    if(!mark.disabled){mark.value='heart';mark.dispatchEvent(new Event('change',{bubbles:true}));if(!marks.hidden)assert([...marks.querySelectorAll('.earned')].every(e=>e.textContent==='♥'),'merchant mark preview');}
    assert(!root.querySelector('.v-preview-logo-fallback').hidden&&getComputedStyle(root.querySelector('.v-preview-logo')).display==='none','logo fallback without a broken image');
    if(qa.mode==='designer-min'){
     assert(counter.querySelector('strong').textContent==='1'&&summary.textContent.includes('1 / 2 ختم')&&bar.max===2&&bar.value===1&&valueColumn.hidden,'minimum goal never overflows');
     assert(demo.textContent.includes('حلاقة مجانية'),'configured reward in preview');
    }else if(qa.mode==='designer-hybrid'){
     assert(counter.textContent.includes('POINTS')&&!valueColumn.hidden&&bar.max===100&&bar.value===3&&demo.textContent.includes('3 / 100 ختم'),'hybrid previews both balances');
    }else if(qa.mode==='wallet-designer-stamps'){
     assert(counter.textContent.includes('STAMPS')&&summary.textContent.includes('3 / 8 ختم'),'stamps-only counter and reward progress');
     assert(valueColumn.hidden&&summary.textContent.includes('مكافأة بعد 8 ختم'),'stamps have no fabricated cash equivalent');
    }else{
     assert(counter.textContent.includes('POINTS')&&counter.textContent.includes('250'),'points-only header balance');
     assert(!valueColumn.hidden&&valueColumn.textContent.includes('25.00 ج.م'),'configured 0.10 EGP rate means 250 points = 25 EGP');
     const price=[...document.querySelectorAll('#sectionContent input[type=number]')].find(x=>x.step==='0.000001');
     assert(price,'redemption display rate editor exists');price.value='';price.dispatchEvent(new Event('input',{bubbles:true}));
     assert(valueColumn.textContent.includes('حسب مكافآت المتجر'),'no monetary claim when rate cleared');
    }
    assert(root.scrollWidth<=root.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1,'Wallet designer fits actual viewport');
    if(qa.mode==='designer-hybrid'){
     editor.requestSubmit();
     await wait(()=>document.querySelector('.v-studio-dialog')?.open);
     let dialog=document.querySelector('.v-studio-dialog');
     assert(document.activeElement===dialog.querySelector('button'),'confirmation initially focuses cancel');
     dialog.querySelector('button').click();
     await wait(()=>!document.querySelector('.v-studio-dialog')&&!editor.querySelector('[type=submit]').disabled);
     assert(!calls('card-branding').some(c=>c.body.action==='save'),'cancel does not publish');
     editor.requestSubmit();await wait(()=>document.querySelector('.v-studio-dialog')?.open);
     dialog=document.querySelector('.v-studio-dialog');
     dialog.querySelectorAll('button')[1].click();
     await wait(()=>calls('card-branding').some(c=>c.body.action==='save'));
     const saved=calls('card-branding').find(c=>c.body.action==='save').body;
     assert(saved.stamp_mark==='heart','explicit save includes selected stamp artwork');
     assert(saved.store_id==='store-a'&&saved.program_title==='QA Club'&&saved.reward_text==='مكافأة خاصة'&&saved.layout==='cover','save retains branded content and tenant');
     assert(saved.logo_url==='https://qa.invalid/logo.png'&&saved.cover_url==='https://qa.invalid/cover.png'&&saved.background_color==='#18382f','palette save preserves new image URLs');
    }
   }else if(['report-csv','stale-report','failed-report','viewport'].includes(qa.mode)){
    assert(calls('store-analytics').length===1,'one overview activity request before reports');
    if(qa.mode==='stale-report')qa.pause='store-analytics';nav('reports');
    if(qa.mode==='stale-report'){
     await wait(()=>qa.hold);const tz=document.querySelectorAll('#sectionContent select')[1];tz.value='UTC';tz.dispatchEvent(new Event('change'));qa.hold();await tick();assert(textButton('تصدير CSV').disabled,'old response cannot enable export');assert(!document.querySelector('.v-sales-bar'),'old chart discarded');submit(document.querySelector('#sectionContent form'));
    }
    await wait(()=>textButton('تصدير CSV')&&!textButton('تصدير CSV').disabled);
    const report=$('sectionContent').textContent;
    assert(report.includes('أختام مكتسبة قبل التسويات'+(5).toLocaleString('ar-EG'))&&report.includes('أختام معكوسة خلال الفترة'+(2).toLocaleString('ar-EG')),'store-wide stamp earnings and reversals are separate event totals');
    if(qa.mode==='report-csv'){
     textButton('تصدير CSV').click();await wait(()=>qa.blobs.length);const csv=await qa.blobs[0].text();assert(csv.includes('Completed invoices')&&csv.includes('"100"')&&csv.includes('"200"'),'actual CSV bytes');assert(!csv.includes('01000000000'),'export excludes member contact');textButton('طباعة التقرير').click();assert(qa.prints===1,'print action');
     const [branch,tz]=document.querySelectorAll('#sectionContent select');branch.value='branch-a';branch.selectedOptions[0].textContent='=SUM(1,2)';branch.dispatchEvent(new Event('change'));tz.value='UTC';tz.dispatchEvent(new Event('change'));assert(textButton('تصدير مقارنة CSV').disabled&&textButton('تصدير CSV').disabled,'filter invalidates CSV');submit(document.querySelector('#sectionContent form'));await wait(()=>calls('store-analytics').length===3&&!textButton('تصدير CSV').disabled);const request=calls('store-analytics').at(-1).body;assert(request.store_id==='store-a'&&request.branch_id==='branch-a'&&request.timezone==='UTC','all report scope filters');
     textButton('تصدير مقارنة CSV').click();await wait(()=>qa.blobs.length===2);
     const comparison=await qa.blobs[1].text();
     assert(comparison.includes(`"UTC","EGP","'=SUM(1,2)","sales","300","150"`),'escaped branch with period comparison');
     assert(comparison.includes('"All branches","stamps_reversed","2",""')&&!comparison.includes('01000000000'),'store totals separated from filtered sales');
    }else if(qa.mode==='failed-report'){
     qa.reportFailure=true;submit(document.querySelector('#sectionContent form'));await wait(()=>document.querySelector('#sectionContent form .error').textContent);assert(textButton('تصدير CSV').disabled&&!document.querySelector('.v-sales-bar'),'failed read must not export old numbers');
    }else if(qa.mode==='viewport')assert(document.documentElement.scrollWidth<=innerWidth+1,'no horizontal page overflow');
   }else throw Error('Unknown scenario '+qa.mode);
  }
  assert(!qa.errors.length,qa.errors.join('; '));checks.push(qa.mode);
  const result=document.createElement('pre');result.id='qa-result';result.textContent=JSON.stringify({success:true,checks});document.body.append(result);
 }catch(error){const result=document.createElement('pre');result.id='qa-result';result.textContent=JSON.stringify({success:false,error:error.message,checks,errors:qa.errors,mode:qa.mode});document.body.append(result)}
})();
