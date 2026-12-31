// Real Chrome + Supabase Auth + Edge + SQL, all on disposable loopback.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {execFileSync} from 'node:child_process';
import {hardenStoreDashboard} from '../../scripts/store-session-hardening.mjs';
import {hardenPointsAdjustment} from '../../scripts/store-points-adjustment.mjs';
import {runChromePage} from '../../tests/chrome-driver.mjs';
import {localStatus} from './write_local_edge_env.mjs';

const {api,anon,service}=localStatus();
if(api!=='http://127.0.0.1:54321')throw Error('Refusing non-local backend');
const umdPath=process.env.VELORA_LOCAL_SUPABASE_UMD;
const runnerTemp=process.env.RUNNER_TEMP||'/tmp';
if(!umdPath||!umdPath.startsWith(runnerTemp+'/velora-browser-sdk/node_modules/')||!umdPath.endsWith('/supabase.js'))
 throw Error('Local pinned UMD bundle path is required');
const umd=readFileSync(umdPath,'utf8');
assert.ok(umd.length>100000&&umd.includes('supabase'),'Expected pinned local SDK browser bundle');
async function post(route,body,key,token){
 const url=api+route,headers={apikey:key,'Content-Type':'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 const r=await fetch(url,{method:'POST',headers,body:JSON.stringify(body),redirect:'manual',signal:AbortSignal.timeout(20000)});
 assert.equal(r.url,url,'No external redirects allowed');
 return {status:r.status,data:await r.json()};
}
function sql(query){
 return execFileSync('docker',['exec','-i','supabase_db_velora-portable-local',
  'psql','-U','postgres','-d','postgres','-X','-v','ON_ERROR_STOP=1','-At'],
  {input:query,encoding:'utf8',timeout:15000,stdio:['pipe','pipe','pipe']}).trim();
}
const store='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',email='velora-browser-'+randomUUID()+'@example.invalid';
const password=randomBytes(28).toString('hex');
const created=await post('/auth/v1/admin/users',{email,password,email_confirm:true},service,service);
assert.ok([200,201].includes(created.status),'Synthetic browser owner Auth');
const owner=created.data.id||created.data.user?.id;
assert.match(owner,/^[0-9a-f-]{36}$/i);
const auth=await post('/auth/v1/token?grant_type=password',{email,password},anon);
assert.equal(auth.status,200,'Synthetic owner sign-in');
const token=auth.data.access_token;assert.ok(typeof token==='string'&&token.length>40);
sql("INSERT INTO public.profiles(id,platform_role) VALUES ('"+owner+"','user') ON CONFLICT (id) DO NOTHING;\n"
 +"INSERT INTO public.stores(id,name,slug,status) VALUES ('"+store+"','QA Real Browser Store','qa-browser-store','active');\n"
 +"INSERT INTO public.store_members(store_id,user_id,role,status) VALUES ('"+store+"','"+owner+"','owner','active');\n"
 +"INSERT INTO public.loyalty_programs(store_id,name,points_per_currency,currency) VALUES ('"+store+"','QA Local Points',1,'EGP');");
sql("INSERT INTO public.store_branches(store_id,code,name,is_active) VALUES ('"+store+"','test','QA Branch',true)");
const reg=await post('/functions/v1/register-customer',
 {store_slug:'qa-browser-store',full_name:'QA Browser Member',phone:'01098760000'},anon);
assert.equal(reg.status,201,'Local registration for browser fixture');
const member=await post('/functions/v1/get-customer-card',{public_token:reg.data.public_token},anon);
assert.equal(member.status,200);
const customer=member.data.card.customer_id;
const sale=await post('/functions/v1/record-sale-transaction',
 {store_id:store,customer_id:customer,amount:25,reference_number:'QA-BROWSER-001',request_id:randomUUID()},anon,token);
assert.equal(sale.status,200,'Browser fixture has real completed sale');

const read=name=>readFileSync(new URL('../../'+name,import.meta.url),'utf8');
let html=read('store-dashboard.html');
const prod='https://tmxdujzbhbygywxccoye.supabase.co';
const pub='sb_publishable_D91tjBXNzor_RRbIwjr1Sg_0fwGfwg6';
assert.equal(html.split(prod).length,2,'Source contains exactly one prod endpoint');
assert.equal(html.split(pub).length,2,'Source contains exactly one browser key');
html=html.replace(prod,api).replace(pub,anon);
assert.ok(!html.includes(prod)&&!html.includes(pub),'Compiled browser test cannot use prod settings');
html=hardenPointsAdjustment(hardenStoreDashboard(html));
const cdn='<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0"></script>';
assert.equal(html.split(cdn).length,2);
html=html.replace(cdn,'<script src="/__qa/supabase.js"></script>');
html=html.replace(/<link[^>]+(?:fonts\.googleapis|fonts\.gstatic)[^>]*>/g,'');
html=html.replace('https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js','/__qa/delivery.js');
html=html.replace('</body>','<script defer src="/__qa/decoder.js"></script><script defer src="/__qa/real-browser-scenario.js"></script></body>');
const script=String.raw`(async()=>{
 const checks=[],errors=[];window.addEventListener('error',e=>errors.push(e.message));
 const $=id=>document.getElementById(id),wait=async fn=>{
  for(let i=0;i<240;i++){if(fn())return;await new Promise(r=>setTimeout(r,75))}
  throw Error('Timed out in real local browser');
 };
 try{
  await wait(()=>$('loginForm')&&$('loginView')&&!$('loginView').classList.contains('hidden'));
  $('email').value=window.__LOCAL_BROWSER_CREDENTIALS.email;
  $('password').value=window.__LOCAL_BROWSER_CREDENTIALS.password;
  $('loginForm').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
  await wait(()=>$('appView')&&!$('appView').classList.contains('hidden')&&$('homeContent').getAttribute('aria-busy')==='false');
  if($('storeName').textContent!=='QA Real Browser Store')throw Error('Real owner store context unavailable');
  if(document.querySelectorAll('#homeContent .stat').length!==6)throw Error('Real summary metrics not rendered');
  checks.push('real Auth login and six live store summary metrics');
  if(!getComputedStyle(document.querySelector('.sidebar')).backgroundImage.includes('gradient'))throw Error('Premium branding missing');
  if(document.documentElement.scrollWidth>innerWidth+1)throw Error('Horizontal overflow');
  checks.push('premium visual shell fits viewport');
  document.querySelector('#nav [data-section="launch"]').click();
  await wait(()=>document.querySelector('#sectionContent .v-activity')&&$('sectionContent').getAttribute('aria-busy')==='false');
  const states=[...document.querySelectorAll('.v-activity li strong')].map(n=>n.textContent);
  if(states.length!==2||states[0]!=='موجود'||states[1]!=='لسه مفيش')throw Error('Live card and redemption status mismatch');
  checks.push('active web card and no point redemption in real store activity');
  const join=[...document.querySelectorAll('#sectionContent button')].find(b=>b.textContent==='QR تسجيل العملاء');
  join.click();
  await wait(()=>$('enrollmentUrl')&&$('sectionContent').getAttribute('aria-busy')==='false');
  if($('enrollmentUrl').value!==location.origin+'/register.html?store=qa-browser-store')throw Error('Wrong local enrollment link');
  const poster=new URL(document.querySelector('#sectionContent a[href*="registration-qr.html"]').href);
  if(poster.origin!==location.origin||poster.searchParams.get('store')!=='qa-browser-store'||poster.searchParams.has('token'))throw Error('Unexpected poster URL');
  if(document.documentElement.scrollWidth>innerWidth+1)throw Error('Enrollment toolbar overflow');
  checks.push('merchant public registration link and printable QR scoped to active store');
  document.querySelector('#nav [data-section="customers"]').click();
  await wait(()=>$('sectionContent').textContent.includes('QA Browser Member')&&$('sectionContent').getAttribute('aria-busy')==='false');
  checks.push('real member record appears in merchant dashboard');
  document.querySelector('#nav [data-section="transactions"]').click();
  await wait(()=>$('sectionContent').textContent.includes('QA-BROWSER-001')&&$('sectionContent').getAttribute('aria-busy')==='false');
  checks.push('real completed invoice in transaction table');
  const within=selector=>document.querySelector('#sectionContent '+selector);
  const button=label=>[...document.querySelectorAll('#sectionContent button')].find(el=>el.textContent===label);
  if(innerWidth===390){
   document.querySelector('#nav [data-section="customers"]').click();
   await wait(()=>button('عرض'));
   button('عرض').click();
   await wait(()=>button('عرض كروت العميل')&&$('customerActivity')?.textContent.includes('QA-BROWSER-001'));
   button('حركة النقاط').click();
   await wait(()=>$('customerActivity').querySelector('tbody td:nth-child(2)')?.textContent===(25).toLocaleString('ar-EG'));
   button('الاستبدالات').click();
   await wait(()=>$('customerActivity').textContent.includes('لا توجد بيانات'));
   checks.push('customer activity shows the recorded invoice, earned points and empty redemption history');
   button('عرض كروت العميل').click();
   await wait(()=>$('sectionContent').textContent.includes('كروت العميل · QA Browser Member'));
  }else document.querySelector('#nav [data-section="wallet"]').click();
  await wait(()=>within('.wc-person')?.textContent.includes('QA Browser Member')&&$('sectionContent').getAttribute('aria-busy')==='false');
  const by=within('.wc-search select');
  by.value='phone';by.dispatchEvent(new Event('change'));
  $('walletSearch').value='٠١٠٩٨٧٦٠٠٠٠';button('بحث').click();
  await wait(()=>within('.wc-row button')&&!button('بحث').disabled);
  within('.wc-row button').click();
  await wait(()=>within('.wc-tools form'));
  within('.wc-tools input').value='QA browser owner delivery';
  within('.wc-tools form').requestSubmit();
  await wait(()=>button('عرض QR للتسليم')&&!within('.wc-search').inert);
  button('عرض QR للتسليم').click();
  await wait(()=>within('.wc-qr canvas'));
  const canvas=within('.wc-qr canvas'),pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
  const decoded=jsQR(pixels.data,canvas.width,canvas.height)?.data;
  const link=within('.wc-tools a');
  if(!decoded||decoded!==link.href||link.origin!==location.origin||link.pathname!=='/card.html'||link.search||!/^#token=[a-f0-9]{32}$/.test(link.hash)||within('.wc-qr').hasAttribute('title'))throw Error('Invalid private handoff');
  if(document.documentElement.scrollWidth>innerWidth+1)throw Error('Card handoff overflow');
  button('تم التسليم وإخفاء الرابط').click();
  if(within('.wc-qr')||within('a[href*="#token="]'))throw Error('Private delivery controls remained');
  checks.push('owner phone search, card rotation, decoded private delivery QR and cleanup');
  const openDrafts=async()=>{
   document.querySelector('#nav [data-section="notifications"]').click();
   await wait(()=>button('إشعار جديد')&&$('sectionContent').getAttribute('aria-busy')==='false');
  };
  await openDrafts();
  if(!within('.nt-grid'))button('إشعار جديد').click();
  const title='QA Hybrid '+innerWidth;
  within('.nt-modes [value="hybrid"]').click();
  within('.nt-grid input[type=text]').value=title;
  within('.nt-grid textarea').value='Only synthetic draft text';
  within('.nt-grid textarea').dispatchEvent(new Event('input',{bubbles:true}));
  if(!within('.nt-preview').textContent.includes('QA Branch'))throw Error('Missing hybrid branch');
  within('.nt-grid form').requestSubmit();
  await wait(()=>!within('.nt-grid')&&$('sectionContent').textContent.includes(title));
  await openDrafts();
  if(!within('.nt-row').textContent.includes(title))throw Error('Missing saved draft');
  within('.nt-row button').click();
  within('.nt-modes [value="periodic"]').click();
  within('.nt-grid form').requestSubmit();
  await wait(()=>!within('.nt-grid')&&within('.nt-row')?.textContent.includes('دوري'));
  if(document.documentElement.scrollWidth>innerWidth+1)throw Error('Draft editor overflow');
  checks.push('real manager saves and edits a notification draft without dispatch');
  button('إشعار جديد').click();
  within('.nt-modes [value="return_visit"]').click();
  within('.nt-presets button').click();
  button('معاينة أعداد العملاء').click();
  await wait(()=>within('.nt-audience .stat'));
  if(within('#returnDays').value!=='21')throw Error('Missing salon interval');
  within('.nt-grid form').requestSubmit();
  await wait(()=>!within('.nt-grid')&&within('.nt-row')?.textContent.includes('رجوع العملاء'));
  await openDrafts();
  if(!within('.nt-row').textContent.includes('رجوع العملاء'))throw Error('Missing saved return reminder');
  const cloneTitle='QA copy '+innerWidth;
  button('نسخ كمسودة').click();
  const clone=within('.nt-grid input[type=text]');
  if(!clone.value||within('#returnDays').value!=='21')throw Error('Copy lost the return rule');
  clone.value=cloneTitle;
  within('.nt-grid form').requestSubmit();
  await wait(()=>!within('.nt-grid')&&within('.nt-row')?.textContent.includes(cloneTitle));
  const filter=within('.nt-search select'),term=within('.nt-search input');
  term.value=cloneTitle;filter.value='periodic';filter.dispatchEvent(new Event('change'));
  await wait(()=>$('sectionContent').textContent.includes('لا توجد مسودات مطابقة'));
  filter.value='return_visit';filter.dispatchEvent(new Event('change'));
  await wait(()=>within('.nt-row')?.textContent.includes(cloneTitle));
  if(document.querySelectorAll('.nt-row').length!==1)throw Error('Title filter did not isolate the copy');
  checks.push('persisted return draft, aggregate preview and filtered independent copy');
  $('storeTheme').click();
  if(document.documentElement.dataset.theme!=='dark'||$('storeTheme').getAttribute('aria-pressed')!=='true')throw Error('Theme toggle broken');
  checks.push('accessible dark mode toggles');
  $('logoutBtn').click();
  await wait(()=>$('appView').classList.contains('hidden')&&!$('loginView').classList.contains('hidden'));
  if($('sectionContent').textContent||$('homeContent').textContent)throw Error('Private DOM not wiped on signout');
  checks.push('session signout clears all merchant private DOM');
  if(errors.length)throw Error(errors.join('; '));
  const out=document.createElement('pre');out.id='qa-result';out.textContent=JSON.stringify({success:true,checks,viewport:innerWidth});document.body.append(out);
 }catch(e){const out=document.createElement('pre');out.id='qa-result';out.textContent=JSON.stringify({success:false,error:e.message,checks,errors});document.body.append(out)}
})();`;
const files=new Map([
 ['/store-dashboard.html',['text/html',html]],['/velora-ui.css',['text/css',read('velora-ui.css')]],
 ['/__qa/delivery.js',['application/javascript',read('tests/qr/node_modules/qrcodejs/qrcode.min.js')]],
 ['/__qa/decoder.js',['application/javascript',read('tests/qr/node_modules/jsqr/dist/jsQR.js')]],
 ['/__qa/supabase.js',['application/javascript',umd]],
 ['/__qa/real-browser-scenario.js',['application/javascript',script]]
]);
const server=createServer((req,res)=>{
 const p=new URL(req.url,'http://127.0.0.1').pathname;
 const item=files.get(p);
 if(!item){res.statusCode=404;res.end();return}
 res.setHeader('Content-Type',item[0]+'; charset=utf-8');
 res.setHeader('Cache-Control','no-store');
 res.end(item[1]);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
try{
 for(const width of [1440,390]){
  const result=await runChromePage('http://127.0.0.1:'+server.address().port+'/store-dashboard.html',
   {width,height:width===390?844:1000,timeout:70000,startupTimeout:35000,
    expectedConfirmText:'تأكيد إصدار رابط جديد وإلغاء الرابط القديم؟',
    preloadScript:'window.__LOCAL_BROWSER_CREDENTIALS='+JSON.stringify({email,password})+';'});
  assert.equal(result.success,true,JSON.stringify(result).slice(0,700));
  assert.equal(result.actualWidth,width);
  assert.equal(result.checks.length,width===390?12:11);
  assert.equal(sql("SELECT count(*) FROM public.notification_drafts WHERE store_id='"+store+"' AND mode='periodic' AND branch_id IS NULL AND radius_m IS NULL"),width===1440?'1':'2');
  assert.equal(sql("SELECT count(*) FROM public.notification_drafts WHERE store_id='"+store+"' AND mode='return_visit' AND interval_days=21"),width===1440?'2':'4','Original and copied campaigns persist separately');
  assert.equal(sql("SELECT count(*) FROM velora_private.card_actions WHERE store_id='"+store+"' AND action='reissue'"),width===1440?'1':'2','One rotation per handoff');
  assert.equal(sql("SELECT points_balance FROM public.customers WHERE id='"+customer+"'"),'25','Owner handoff preserved points');
  console.log('PASS REAL AUTH BROWSER '+width+': '+result.checks.join('; '));
 }
}finally{await new Promise(resolve=>server.close(resolve))}
