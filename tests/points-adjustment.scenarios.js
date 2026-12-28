(async()=>{
 const qa=window.__storeQA,p=window.__pointsQA,checks=[];
 const assert=(v,m)=>{if(!v)throw Error(m)},sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const wait=async(fn,label)=>{for(let i=0;i<100;i++){if(fn())return;await sleep(20)}throw Error('Timeout: '+label)};
 const visible=e=>e&&e.isConnected&&!e.hidden&&!e.closest('[hidden],.hidden');
 const button=t=>[...document.querySelectorAll('#sectionContent button')].find(e=>e.textContent===t&&visible(e));
 const root=()=>document.querySelector('#sectionContent');
 const calls=action=>qa.calls.filter(c=>c.name==='manage-points-adjustment'&&(!action||c.body.action===action));
 const status=()=>document.getElementById('pointsAdjustmentStatus')?.textContent||'';
 const labels={check:'التحقق من الطلب السابق',retry:'استكمال نفس الطلب',close:'إغلاق الطلب غير المنفذ',search:'بحث'};
 const open=async()=>{document.querySelector('[data-section=points]').click();await wait(()=>document.getElementById('pointsAdjustmentStatus'),'points view')};
 const prepare=async(points=25)=>{root().querySelector('input[type=search]').value='QA';button(labels.search).click();await wait(()=>root().querySelector('form select').options.length===1,'search results');root().querySelector('input[type=number]').value=String(points);root().querySelector('form input[type=text]').value='QA adjustment reason';};
 const submit=()=>root().querySelector('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
 const pending=()=>sessionStorage.getItem(p.key)!==null;
 try{
  await wait(()=>!document.getElementById('appView').classList.contains('hidden'),'login');await open();
  const c=qa.mode;
  if(c==='restored'){
   assert(calls().length===0,'no automatic submit or status');assert(!button(labels.retry),'payload not persisted');button(labels.check).click();await wait(()=>!pending(),'restored resolve');assert(calls('status').length===1&&p.applied===0,'status only');
  }else if(c==='corrupt-marker'){
   assert(!visible(root().querySelector('form button[type=submit]')),'corrupt marker locks submit');assert(calls().length===0,'no automatic repair/write');
  }else{
   await prepare(c==='debit'?-25:25);
   if(c==='cancel-confirm'){window.confirm=()=>false;submit();await sleep(60);assert(calls().length===0&&!pending(),'cancel is not a write')}
   else if(c==='invalid'){root().querySelector('input[type=number]').value='0';submit();await sleep(60);assert(calls().length===0&&!pending(),'zero blocked')}
   else if(c==='storage-failure'){submit();await sleep(60);assert(calls().length===0,'must save marker before write')}
   else{
    submit();await wait(()=>calls('submit').length===1,'initial submission');
    if(c==='double-submit'){await wait(()=>p.hold,'hold');submit();submit();assert(calls('submit').length===1,'duplicate events ignored');p.hold();await wait(()=>!pending(),'confirmation');assert(p.applied===1,'one application')}
    else if(c==='logout-during'){await wait(()=>p.hold,'hold');document.getElementById('logoutBtn').click();await sleep(40);p.hold();await sleep(80);assert(document.getElementById('appView').classList.contains('hidden'),'no stale view');assert(pending(),'unconfirmed pointer retained');assert(!document.getElementById('pointsAdjustmentStatus'),'private display removed')}
    else if(c==='lost-response'||c==='close-applied'){
     await wait(()=>button(labels.retry)&&!button(labels.retry).disabled,'uncertain');assert(pending()&&p.applied===1,'recorded before lost response');const marker=JSON.parse(sessionStorage.getItem(p.key));assert(JSON.stringify(Object.keys(marker).sort())===JSON.stringify(['request_id','version']),'pointer has no personal data/payload');assert(!JSON.stringify(marker).includes('QA'),'no names or reason');
     button(c==='close-applied'?labels.close:labels.retry).click();await wait(()=>!pending(),'safe reconcile');assert(p.applied===1&&p.balance===225n,'no repeated points or reversal');if(c==='lost-response')assert(JSON.stringify(calls('submit')[0].body)===JSON.stringify(calls('submit')[1].body),'same payload/request');
    }else if(c==='close-missing'){
     await wait(()=>button(labels.check)&&!button(labels.check).disabled,'uncertain');button(labels.check).click();await wait(()=>calls('status').length===1&&!button(labels.check).disabled,'not found');assert(pending()&&p.applied===0,'not_found does not discard pointer');button(labels.close).click();await wait(()=>!pending(),'close');assert(p.applied===0&&p.balance===200n,'unapplied close no balance change');
    }else if(c==='malformed'){
     await wait(()=>button(labels.check)&&!button(labels.check).disabled,'malformed');assert(pending()&&!status().includes('NaN'),'malformed result not success');button(labels.check).click();await wait(()=>!pending(),'recheck');assert(p.applied===1,'no second mutation');
    }else if(c==='store-switch'){
     await wait(()=>button(labels.check)&&!button(labels.check).disabled,'uncertain');const chooser=document.getElementById('storeChooser');chooser.value='store-b';chooser.dispatchEvent(new Event('change'));await sleep(50);await open();assert(!button(labels.check),'no foreign-store request');chooser.value='store-a';chooser.dispatchEvent(new Event('change'));await sleep(50);await open();assert(button(labels.check),'original request restored');button(labels.check).click();await wait(()=>!pending(),'resolve original');assert(calls().every(x=>x.body.store_id==='store-a'),'actor/store scope');
    }else{await wait(()=>!pending(),'confirmed');assert(p.applied===1,'single adjustment');assert(p.balance===(c==='debit'?175n:c==='large-balance'?9007199254741023n:225n),'exact balance');if(c==='large-balance')assert(status().includes((9007199254741023n).toLocaleString('ar-EG')),'no numeric precision loss');}
   }
  }
  assert(qa.errors.length===0,JSON.stringify(qa.errors));assert(document.documentElement.scrollWidth<=window.innerWidth+1,'viewport overflow');checks.push(qa.mode);
  const out=document.createElement('pre');out.id='qa-result';out.textContent=JSON.stringify({success:true,checks});out.hidden=true;document.body.append(out);
 }catch(e){const out=document.createElement('pre');out.id='qa-result';out.textContent=JSON.stringify({success:false,error:e.message,checks,errors:qa.errors});out.hidden=true;document.body.append(out)}
})();
