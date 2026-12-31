/* Real browser interactions against an isolated mock Supabase client. */
(async()=>{
 const checks=[],errors=[];window.addEventListener('error',e=>errors.push(e.message));
 const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],assert=(v,m)=>{if(!v)throw Error(m)};
 const wait=async fn=>{for(let i=0;i<200;i++){if(fn())return;await new Promise(r=>setTimeout(r,10))}throw Error('Timed out: '+fn)};
 const byText=(text,root=document)=>[...root.querySelectorAll('button')].find(b=>b.textContent.trim()===text);
 async function nav(key){if(innerWidth<=700&&getComputedStyle(q('#nav')).display==='none')q('#menuToggle').click();q('#nav [data-page="'+key+'"]').click();await wait(()=>q('#content').getAttribute('aria-busy')==='false')}
 try{
  await wait(()=>q('.hero'));assert(all('.stat').length===4,'four summary metrics');assert(all('.chart-bar').length===60,'daily series');checks.push('overview renders real-source summary contract');
  assert(document.documentElement.scrollWidth<=innerWidth+1,'overview fits viewport');
  if(innerWidth<=700){
   const toggle=q('#menuToggle');toggle.click();
   const first=q('#nav button');first.focus();
   first.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
   assert(toggle.getAttribute('aria-expanded')==='false'&&document.activeElement===toggle&&getComputedStyle(q('#nav')).display==='none','escape closes menu and restores focus');
  }
  const priorities=all('.priority-item');
  assert(priorities.length===3,'three real-data priority cards');
  assert(priorities.map(x=>x.querySelector('strong').textContent).join('|')===[1,1,34].map(n=>n.toLocaleString('ar-EG')).join('|'),'priorities match operational summary values');
  assert(q('.hero-verified')?.textContent.includes('القاهرة'),'summary timezone is visible');
  checks.push('actionable onboarding and private agreement priorities use actual data');
  assert(getComputedStyle(q('.sidebar')).backgroundImage.includes('gradient'),'premium sidebar has branded color treatment');
  assert(parseFloat(getComputedStyle(q('.hero')).borderRadius)>15,'premium hero has rounded treatment');
  checks.push('premium branded workspace styles are applied');
  byText('عرض الاتفاقات',q('.priority-panel')).click();
  await wait(()=>q('#agreementWindow')?.value==='30'&&q('#content .pagination'));
  await nav('dashboard');
  byText('تنظيم الاتفاقات',q('.priority-panel')).click();
  await wait(()=>q('#agreementWindow')?.value==='missing'&&q('#content .pagination'));
  assert(q('#agreementCycle').disabled&&all('tbody tr').length===30&&!q('tbody').textContent.includes('QA Coffee'),'missing agreement scope');
  byText('التالي').click();await wait(()=>all('tbody tr').length===4);
  byText('تسجيل اتفاق للنشاط').click();
  await wait(()=>q('input[placeholder="my-store"]')?.disabled);
  assert(q('input[placeholder="my-store"]').value===all('tbody tr')[0].cells[1].textContent,'new agreement targets selected merchant');
  await nav('dashboard');
  byText('مراجعة المتاجر',q('.priority-panel')).click();
  await wait(()=>q('#heading').textContent==='المتاجر'&&q('#content').getAttribute('aria-busy')==='false'&&all('tbody tr').length===1);
  assert(document.activeElement===q('#heading')&&q('#nav [aria-current="page"]').dataset.page==='stores','store navigation moves focus and marks active section');
  assert(q('.filters select')?.value==='pending','pending priority passes an explicit status filter');
  checks.push('onboarding priority opens only pending merchants');

  await nav('stores');await wait(()=>all('tbody tr').length===30);assert(all('details.disclosure').every(x=>!x.open),'forms collapsed');checks.push('directory hides optional onboarding forms');
  byText('التالي').click();await wait(()=>all('tbody tr').length===5);assert(byText('التالي').disabled,'last page disabled');checks.push('pagination 30 plus 5, correct last-page control');
  const search=q('input[type=search]');search.value='No such store';q('.filters').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));await wait(()=>!!q('.empty'));assert(!q('tbody'),'empty search');checks.push('empty search is explicit, not a fake count');
  search.value='QA Coffee';q('.filters').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));await wait(()=>all('tbody tr').length===1);byText('عرض النشاط').click();await wait(()=>!!q('.key-values')&&all('.stat').length===4);assert(q('#heading').textContent==='QA Coffee','profile heading');checks.push('consolidated merchant profile and counts');
  const storeId=window.__qa.tables.stores[0].id,otherId=window.__qa.tables.stores[1].id;
  window.__qa.tables.store_members=[{store_id:storeId,role:'owner',status:'active'},{store_id:storeId,role:'cashier',status:'active'},
   {store_id:storeId,role:'cashier',status:'blocked'},{store_id:otherId,role:'cashier',status:'active'}];
  window.__qa.tables.store_branches=[{store_id:storeId,is_active:true},{store_id:otherId,is_active:true}];
  window.__qa.failCount='store_branches';byText('عرض الاستخدام').click();
  await wait(()=>byText('إعادة تحميل الاستخدام'));
  const readings=()=>all('#usageMetrics dd').map(item=>item.textContent);
  assert(readings()[0]==='غير متاح'&&readings()[1]===(2).toLocaleString('ar-EG')&&readings()[2]===(1).toLocaleString('ar-EG'),'partial usage and scoped team');
  window.__qa.failCount=null;byText('إعادة تحميل الاستخدام').click();
  await wait(()=>byText('تحديث الاستخدام'));
  assert(readings()[0]===(1).toLocaleString('ar-EG')&&readings().length===4&&document.documentElement.scrollWidth<=innerWidth+1,'usage retry and layout');
  checks.push('scoped activity counts and partial read recovery');
  window.__qa.tables.transactions=[{store_id:storeId,status:'pending'},{store_id:otherId,status:'pending'}];
  const before=window.__qa.log.length;
  byText('فحص النشاط').click();
  await wait(()=>byText('نسخ ملخص بدون أسماء'));
  assert(q('#supportResults').textContent.includes('راجع الفواتير المعلقة')&&all('#supportResults dd').at(-1).textContent===(1).toLocaleString('ar-EG'),'pending invoice advice');
  assert(window.__qa.log.slice(before).every(e=>!e.write&&!e.rpc&&['status','id'].includes(e.columns)),'diagnostics only read counts and status');
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('unavailable')}}});
  byText('نسخ ملخص بدون أسماء').click();await wait(()=>q('#supportResults textarea'));
  const summary=q('#supportResults textarea').value;
  assert(!summary.includes('QA')&&!summary.includes(storeId)&&!summary.includes('750')&&summary.includes('فواتير معلّقة'),'support handoff privacy');
  window.__qa.failCount='transactions';
  byText('إعادة فحص النشاط').click();await wait(()=>q('#supportResults').textContent.includes('غير متاح'));
  assert(!q('#supportResults textarea'),'stale summary cleared');
  window.__qa.failCount=null;
  window.__qa.tables.transactions[0].reference_number='VL-'+'A'.repeat(32);
  window.__qa.tables.transactions.push({store_id:storeId,status:'completed',reference_number:'QA-completed'});
  byText('إعادة فحص النشاط').click();await wait(()=>byText('عرض الفواتير المعلقة'));
  byText('عرض الفواتير المعلقة').click();
  await wait(()=>q('#invoiceStatus')?.value==='pending'&&q('tbody'));
  assert(all('tbody tr').length===1&&q('tbody').textContent.includes('VL-…AAAAAA')&&!q('tbody').textContent.includes('A'.repeat(32)),'masked pending invoice for selected store');
  q('#invoiceStatus').value='completed';q('#invoiceStatus').dispatchEvent(new Event('change'));
  await wait(()=>q('tbody')?.textContent.includes('QA-completed'));
  assert(all('tbody tr').length===1,'invoice status filter');
  byText('ملف النشاط').click();await wait(()=>q('.key-values')&&all('.stat').length===4);
  checks.push('support triage isolates store, suppresses private fields and handles missing counters');
  byText('العملاء',q('#content')).click();await wait(()=>!!q('.scope')&&!!q('tbody'));assert(q('tbody').textContent.includes('QA Member One')&&!q('tbody').textContent.includes('QA Member Two'),'store scope');assert(window.__qa.log.filter(x=>x.table==='customers').at(-1).filters.some(f=>f.k==='store_id'),'server query filter');checks.push('merchant customer query remains scoped');
  byText('كل الأنشطة').click();await wait(()=>all('tbody tr').length===2);assert(!q('.scope'),'scope reset');checks.push('all-merchant reset removes the filter');
  await nav('subscriptions');
  const qa=window.__qa,agreements=qa.tables.subscriptions,original=agreements.slice();
  const iso=days=>new Date(Date.now()+days*86400000).toISOString();
  agreements.splice(0,agreements.length,...[
   [10,'active','monthly'],[3,'trial','yearly'],[-1,'active','monthly'],[null,'active',null],[2,'cancelled','monthly'],[32,'active','monthly'],[15,'active','yearly',5]
  ].map(([days,status,billing_period,start=-20],i)=>({...original[0],id:'agreement-'+i,store_id:qa.tables.stores[i].id,
   starts_at:iso(start),ends_at:days===null?null:iso(days),status,billing_period})));
  const choose=(id,value)=>{const control=q('#agreement'+id);control.value=value;control.dispatchEvent(new Event('change'))};
  const rows=()=>all('tbody tr').map(r=>r.cells[0].textContent);
  const expectRows=async names=>{await wait(()=>q('#content .pagination'));assert(JSON.stringify(rows())===JSON.stringify(names),'agreement filter '+rows().join(','))};
  const transactions=qa.rpcs,updates=qa.updates;
  choose('Window','30');await expectRows(['QA Studio','QA Coffee']);
  choose('Cycle','monthly');await expectRows(['QA Coffee']);
  choose('Window','7');await expectRows([]);
  choose('Cycle','');await expectRows(['QA Studio']);
  choose('Window','overdue');await expectRows(['QA Store 3']);
  choose('Window','open');await expectRows(['QA Store 4']);
  choose('Window','future');await expectRows(['QA Store 7']);
  qa.hold=null;qa.delayTable='subscriptions';choose('Window','30');await wait(()=>qa.hold);
  choose('Window','cancelled');await expectRows(['QA Store 5']);qa.hold();qa.hold=null;
  await new Promise(r=>setTimeout(r,20));await expectRows(['QA Store 5']);
  assert(qa.rpcs===transactions&&qa.updates===updates,'filters never write');
  assert(document.documentElement.scrollWidth<=innerWidth+1,'agreement viewport');
  agreements.splice(0,agreements.length,...original);
  byText('مسح الفلاتر').click();await expectRows(['QA Coffee']);
  checks.push('agreement windows, billing cycle, stale responses and reset');
  await nav('stores');q('input[type=search]').value='QA Coffee';q('.filters').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));await wait(()=>all('tbody tr').length===1);byText('عرض النشاط').click();await wait(()=>byText('عرض وتعديل الاتفاق'));byText('عرض وتعديل الاتفاق').click();await wait(()=>q('input[type=number]')&&!q('input[type=number]').closest('section').hidden);
  q('input[type=number]').value='900';window.confirm=()=>true;byText('حفظ الاتفاق').click();await wait(()=>window.__qa.log.some(x=>x.rpc==='platform_set_store_agreement'));
  const saved=window.__qa.log.filter(x=>x.rpc==='platform_set_store_agreement').at(-1).args;assert(saved.p_starts_at==='2026-12-01T17:36:22.000Z'&&saved.p_ends_at==='2027-01-10T09:24:00.000Z','timestamp preservation');assert(saved.p_agreed_price===900,'price update');checks.push('private agreement edit preserves exact dates');
  await nav('stores');q('input[type=search]').value='QA Coffee';q('.filters').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));await wait(()=>all('tbody tr').length===1);byText('عرض النشاط').click();await wait(()=>byText('إيقاف النشاط'));
  const writes=window.__qa.updates;window.confirm=()=>false;byText('إيقاف النشاط').click();await new Promise(r=>setTimeout(r,20));assert(window.__qa.updates===writes,'cancel must not write');checks.push('store suspension requires explicit confirmation');
  window.confirm=()=>true;window.__qa.tables.stores[0].status='suspended';byText('إيقاف النشاط').click();await wait(()=>!q('#pageNotice').hidden);const last=window.__qa.log.filter(x=>x.write).at(-1);assert(last.filters.some(f=>f.k==='status'&&f.v==='active'),'optimistic condition');checks.push('stale store status uses a conditional update');
  q('#themeBtn').click();assert(document.documentElement.dataset.theme==='dark','theme');assert(q('#themeBtn').getAttribute('aria-pressed')==='true','toggle state');checks.push('dark mode toggle has accessible state');
  assert(document.documentElement.scrollWidth<=innerWidth+1,'horizontal page overflow');if(innerWidth<=700){assert(getComputedStyle(q('#nav')).display==='none','mobile menu collapsed');q('#menuToggle').click();assert(getComputedStyle(q('#nav')).display==='grid','mobile menu expands');}checks.push('responsive layout contains tables and navigation');
  window.__qa.summaryFailure=true;await nav('dashboard');await wait(()=>byText('إعادة المحاولة'));assert(!q('.hero')&&q('#content [role=alert]')&&!q('#content').textContent.includes('QA network failure'),'failed summary is safe and announced');window.__qa.summaryFailure=false;byText('إعادة المحاولة').click();await wait(()=>q('.hero'));checks.push('summary error and retry recovery');
  await nav('stores');window.__qa.delayTable='stores';q('.filters').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));await wait(()=>window.__qa.hold);q('#logout').click();window.__qa.hold();await new Promise(r=>setTimeout(r,30));assert(q('#adminApp').hidden&&q('#content').textContent==='','stale response after signout');checks.push('late response after signout does not redisplay records');
  window.__qa.role='user';q('#email').value='qa@example.invalid';q('#password').value='qa-password';q('#loginForm').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));await wait(()=>q('#loginError').textContent&&!q('#loginBtn').disabled);assert(q('#adminApp').hidden,'nonadmin rejected');checks.push('regular-user profile cannot open platform UI');
  assert(!errors.length,errors.join('; '));
  const out=document.createElement('pre');out.id='qa-result';out.textContent=JSON.stringify({success:true,viewport:innerWidth,checks});document.body.append(out);
 }catch(e){const out=document.createElement('pre');out.id='qa-result';out.textContent=JSON.stringify({success:false,error:e.message,checks,errors});document.body.append(out);}
})();
