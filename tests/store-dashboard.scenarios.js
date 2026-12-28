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
   if(['overview','admin'].includes(qa.mode)){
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
   }else if(['wallet-designer-points','wallet-designer-stamps'].includes(qa.mode)){
    nav('branding');await wait(()=>document.querySelector('#sectionContent .v-wallet-preview'));
    const root=document.querySelector('#sectionContent .v-wallet-preview');
    assert(root.querySelector('.v-preview-head')&&root.querySelector('.v-preview-media')&&root.querySelector('.v-preview-summary')&&root.querySelector('.v-preview-qr'),'Wallet layout sections');
    const positions=['.v-preview-head','.v-preview-media','.v-preview-summary','.v-preview-qr'].map(s=>root.querySelector(s).getBoundingClientRect().top);
    assert(positions.every((v,i)=>i===0||v>=positions[i-1]),'Wallet header, banner, summary and QR order');
    assert(root.querySelector('.v-preview-qr-pattern').getBoundingClientRect().width>=180,'prominent QR placeholder');
    assert(!root.textContent.includes('token='),'preview may not reveal a real membership token');
    assert(root.querySelector('.v-preview-merchant strong').textContent==='Alpha Cafe','merchant-branded card');
    const counter=root.querySelector('.v-preview-counter'),summary=root.querySelector('.v-preview-summary'),valueColumn=summary.querySelectorAll('.v-preview-summary-cell')[1];
    if(qa.mode==='wallet-designer-stamps'){
     assert(counter.textContent.includes('STAMPS')&&summary.textContent.includes('3 / 8 ختم'),'stamps-only counter and reward progress');
     assert(valueColumn.hidden&&summary.textContent.includes('مكافأة بعد 8 ختم'),'stamps have no fabricated cash equivalent');
    }else{
     assert(counter.textContent.includes('POINTS')&&counter.textContent.includes('250'),'points-only header balance');
     assert(!valueColumn.hidden&&valueColumn.textContent.includes('25.00 ج.م'),'configured 0.10 EGP rate means 250 points = 25 EGP');
     const price=[...document.querySelectorAll('#sectionContent input[type=number]')].find(x=>x.step==='0.000001');
     assert(price,'redemption display rate editor exists');price.value='';price.dispatchEvent(new Event('input',{bubbles:true}));
     assert(valueColumn.textContent.includes('حسب مكافآت المتجر'),'no monetary claim when rate cleared');
    }
    assert(document.documentElement.scrollWidth<=innerWidth+1,'Wallet designer fits actual viewport');
   }else if(['report-csv','stale-report','failed-report','viewport'].includes(qa.mode)){
    if(qa.mode==='stale-report')qa.pause='store-analytics';nav('reports');
    if(qa.mode==='stale-report'){
     await wait(()=>qa.hold);const tz=document.querySelectorAll('#sectionContent select')[1];tz.value='UTC';tz.dispatchEvent(new Event('change'));qa.hold();await tick();assert(textButton('تصدير CSV').disabled,'old response cannot enable export');assert(!document.querySelector('.v-sales-bar'),'old chart discarded');submit(document.querySelector('#sectionContent form'));
    }
    await wait(()=>textButton('تصدير CSV')&&!textButton('تصدير CSV').disabled);
    if(qa.mode==='report-csv'){
     textButton('تصدير CSV').click();await wait(()=>qa.blobs.length);const csv=await qa.blobs[0].text();assert(csv.includes('Completed invoices')&&csv.includes('"100"')&&csv.includes('"200"'),'actual CSV bytes');assert(!csv.includes('01000000000'),'export excludes member contact');textButton('طباعة التقرير').click();assert(qa.prints===1,'print action');
     const [branch,tz]=document.querySelectorAll('#sectionContent select');branch.value='branch-a';branch.dispatchEvent(new Event('change'));tz.value='UTC';tz.dispatchEvent(new Event('change'));assert(textButton('تصدير CSV').disabled,'filter invalidates CSV');submit(document.querySelector('#sectionContent form'));await wait(()=>calls('store-analytics').length===2&&!textButton('تصدير CSV').disabled);const request=calls('store-analytics').at(-1).body;assert(request.store_id==='store-a'&&request.branch_id==='branch-a'&&request.timezone==='UTC','all report scope filters');
    }else if(qa.mode==='failed-report'){
     qa.reportFailure=true;submit(document.querySelector('#sectionContent form'));await wait(()=>document.querySelector('#sectionContent form .error').textContent);assert(textButton('تصدير CSV').disabled&&!document.querySelector('.v-sales-bar'),'failed read must not export old numbers');
    }else if(qa.mode==='viewport')assert(document.documentElement.scrollWidth<=innerWidth+1,'no horizontal page overflow');
   }else throw Error('Unknown scenario '+qa.mode);
  }
  assert(!qa.errors.length,qa.errors.join('; '));checks.push(qa.mode);
  const result=document.createElement('pre');result.id='qa-result';result.textContent=JSON.stringify({success:true,checks});document.body.append(result);
 }catch(error){const result=document.createElement('pre');result.id='qa-result';result.textContent=JSON.stringify({success:false,error:error.message,checks,errors:qa.errors,mode:qa.mode});document.body.append(result)}
})();
