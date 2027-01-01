// Executed in Chrome against real localhost Supabase (no mocks).
(async()=>{
 const checks=[],errors=[],q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
 window.addEventListener('error',event=>errors.push(event.message));
 const wait=async predicate=>{for(let i=0;i<260;i++){if(predicate())return;await new Promise(r=>setTimeout(r,60))}
  throw Error('Real platform UI timeout: '+document.body.textContent.slice(-220))};
 const assert=(p,msg)=>{if(!p)throw Error(msg)};
 async function nav(page){
  if(innerWidth<=700&&getComputedStyle(q('#nav')).display==='none')q('#menuToggle').click();
  q('#nav [data-page="'+page+'"]').click();
  await wait(()=>q('#content').getAttribute('aria-busy')==='false');
 }
 try{
  await wait(()=>q('#loginForm')&&!q('#login').hidden);
  const creds=window.__LOCAL_PLATFORM_CREDENTIALS;
  assert(creds?.email&&creds?.password,'No local test credentials');
  q('#email').value=creds.email;q('#password').value=creds.password;
  q('#loginForm').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
  await wait(()=>!q('#adminApp').hidden&&q('.hero')&&q('#content').getAttribute('aria-busy')==='false');
  assert(all('.stat').length===4,'Four real-source summary metrics');
  assert(q('.priority-panel')&&all('.priority-item').length===3,'Platform action cards present');
  checks.push('real superadmin Auth login, summary and next-actions render');
  assert(getComputedStyle(q('.sidebar')).backgroundImage.includes('gradient'),'Branded premium navigation missing');
  assert(document.documentElement.scrollWidth<=innerWidth+1,'Platform overflow on actual viewport');
  checks.push('premium platform fits current viewport');
  await nav('stores');
  await wait(()=>q('#content').textContent.includes('QA Actual Platform Store'));
  const row=all('tbody tr').find(el=>el.textContent.includes('QA Actual Platform Store'));
  row.querySelector('button').click();
  await wait(()=>q('#usageMetrics'));
  all('#content button').find(el=>el.textContent==='عرض الاستخدام').click();
  await wait(()=>all('#usageMetrics dd').length===4);
  assert(all('#usageMetrics dd').every(el=>el.textContent===(0).toLocaleString('ar-EG')),'Expected exact empty activity counts for the new store');
  all('#content button').find(el=>el.textContent==='فحص النشاط').click();
  await wait(()=>all('#supportResults dd').length===5);
  assert(q('#supportResults').textContent.includes('لا يوجد مالك نشط')&&!q('#supportResults').textContent.includes('غير متاح'),'Real support diagnosis should identify missing owner');
  checks.push('real platform store registry, scoped activity and support checks');
  await nav('subscriptions');
  assert(q('#heading').textContent==='الاتفاقات الخاصة','Private agreement page unavailable');
  assert(!q('#content').textContent.includes('اختر باقة'),'No public subscription packages');
  for(const key of ['30','open','overdue','missing']){
   const control=q('#agreementWindow');control.value=key;
   control.dispatchEvent(new Event('change'));
   await wait(()=>q('#agreementResults [aria-busy=false]'));
   assert(q('#agreementResults .pagination'),'Real agreement filter failed: '+key);
   assert(q('#agreementResults').textContent.includes('QA Actual Platform Store')===(key==='30'),'Unexpected store in agreement window: '+key);
  }
  checks.push('commercial agreements remain private and renewal windows load');
  q('#themeBtn').click();
  assert(document.documentElement.dataset.theme==='dark'&&q('#themeBtn').getAttribute('aria-pressed')==='true','Dark mode accessibility');
  checks.push('accessible theme works with real session');
  q('#logout').click();
  await wait(()=>q('#adminApp').hidden&&!q('#login').hidden);
  assert(q('#content').textContent==='','Signout left platform private content');
  checks.push('real signout scrubs platform data');
  assert(errors.length===0,errors.join('; '));
  const out=document.createElement('pre');out.id='qa-result';out.textContent=JSON.stringify({success:true,checks});document.body.append(out);
 }catch(error){const out=document.createElement('pre');out.id='qa-result';out.textContent=JSON.stringify({success:false,error:error.message,checks,errors});document.body.append(out)}
})();