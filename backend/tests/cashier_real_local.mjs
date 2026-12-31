import {onboardPilot} from './onboard_pilot_local.mjs';
import {localScanner} from '../../tests/qr/scanner.mjs';
// Acceptance of actual cashier browser -> Supabase Auth -> Edge -> PostgreSQL.
// Explicit hard-stop unless Supabase API is disposable localhost.
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {execFileSync} from 'node:child_process';
import {runChromePage} from '../../tests/chrome-driver.mjs';
import {localOcr} from '../../tests/ocr/fixture.mjs';
import {localStatus} from './write_local_edge_env.mjs';

const {api,anon,service}=localStatus();
assert.equal(api,'http://127.0.0.1:54321','Local Supabase is mandatory');
const base=process.env.RUNNER_TEMP||'/tmp';
const umdPath=process.env.VELORA_LOCAL_SUPABASE_UMD;
assert.ok(umdPath?.startsWith(base+'/velora-browser-sdk/node_modules/')&&umdPath.endsWith('/supabase.js'),
 'Only local pinned client bundle permitted');
const umd=readFileSync(umdPath,'utf8');assert.ok(umd.length>100000);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function post(path,body,key,token){
 const url=api+path,headers={apikey:key,'Content-Type':'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 const r=await fetch(url,{method:'POST',headers,body:JSON.stringify(body),
  redirect:'manual',signal:AbortSignal.timeout(25000)});
 assert.equal(r.url,url);return {status:r.status,data:await r.json()};
}
function sql(query){
 return execFileSync('docker',['exec','-i','supabase_db_velora-portable-local','psql',
  '-U','postgres','-d','postgres','-X','-v','ON_ERROR_STOP=1','-At'],
 {input:query,encoding:'utf8',timeout:15000,stdio:['pipe','pipe','pipe']}).trim();
}
const store='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1';
const email='qa-cashier-real-'+randomUUID()+'@example.invalid',password=randomBytes(28).toString('hex');
const created=await post('/auth/v1/admin/users',{email,password,email_confirm:true},service,service);
assert.ok([200,201].includes(created.status),'Local test owner created');
const owner=created.data.id||created.data.user?.id;assert.match(owner,uuid);
const auth=await post('/auth/v1/token?grant_type=password',{email,password},anon);
assert.equal(auth.status,200,'Local Auth works');
sql("INSERT INTO public.profiles(id,platform_role) VALUES ('"+owner+"','user') ON CONFLICT(id) DO NOTHING;\n"
 +"INSERT INTO public.stores(id,name,slug,status) VALUES ('"+store+"','QA Real POS Store','qa-real-pos-store','active');\n"
 +"INSERT INTO public.store_members(store_id,user_id,role,status) VALUES ('"+store+"','"+owner+"','owner','active');\n"
 +"INSERT INTO public.loyalty_programs(store_id,name,points_per_currency,currency) VALUES ('"+store+"','QA Points',1,'EGP');");
sql("INSERT INTO velora_private.card_branding(store_id,program_title,accent_color) VALUES ('"+store+"','QA Club','#A2B3C4');");
const setup=async(name,body)=>post('/functions/v1/'+name,{store_id:store,...body},anon,auth.data.access_token);
assert.equal((await setup('stamp-loyalty',{action:'mode',mode:'hybrid',stamps_required:2,reward_name:'QA Tea'})).status,200);
assert.equal((await setup('create-reward',{name:'QA Coffee',points_required:20})).status,201);
let html=readFileSync(new URL('../../velora-cashier-pos.html',import.meta.url),'utf8');
const prod='https://tmxdujzbhbygywxccoye.supabase.co';
const pub='sb_publishable_D91tjBXNzor_RRbIwjr1Sg_0fwGfwg6';
assert.equal(html.split(prod).length,2,'Only one production URL in source');
assert.equal(html.split(pub).length,2,'Only one browser publishable key in source');
html=html.replace(prod,api).replace(pub,anon);
assert.ok(!html.includes(prod)&&!html.includes(pub),'No production backend in test HTML');
const scripts=[
 ['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0','/__qa/supabase.js']
];
for(const [from,to] of scripts){
 assert.equal(html.split(from).length,2,'Expected exact external script: '+from);
 html=html.replace(from,to);
}
html=html.replace(/<link[^>]+(?:fonts\.googleapis|fonts\.gstatic)[^>]*>/g,'');
html=html.replace('</body>','<script defer src="/__qa/real-pos.js"></script></body>');
const scenario=readFileSync(new URL('./cashier_real_local.scenario.js',import.meta.url),'utf8');
const files=new Map([
 ['/__qa/supabase.js',['application/javascript',umd]],
 ['/__qa/real-pos.js',['application/javascript',scenario]]
]);
files.set('/velora-cashier-pos.html',['text/html',localOcr(localScanner(html,files),files)]);
// Serve the real customer page and controller, changing only its local test endpoint.
const readSource=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
const enrollment=readSource('assets/enrollment.js').replace(prod,api).replace(pub,anon);
assert.ok(enrollment.includes(api)&&enrollment.includes(anon)&&!enrollment.includes(prod)&&!enrollment.includes(pub));
files.set('/register.html',['text/html',readSource('register.html').replace('</body>',
 '<script defer src="/__qa/enroll.js"></script></body>')]);
files.set('/assets/enrollment.js',['application/javascript',enrollment]);
files.set('/__qa/enroll.js',['application/javascript',readSource('backend/tests/enroll_real_local.scenario.js')]);
let cardHtml=readFileSync(new URL('../../card.html',import.meta.url),'utf8');
let cardJs=readFileSync(new URL('../../assets/member-card.js',import.meta.url),'utf8');
assert.equal(cardJs.split(prod).length,2);
assert.equal(cardJs.split(pub).length,2);
cardJs=cardJs.replace(prod,api).replace(pub,anon);
assert.ok(!cardJs.includes(prod)&&!cardJs.includes(pub));
const qrUrl='https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
assert.equal(cardHtml.split(qrUrl).length,2);
cardHtml=cardHtml.replace(qrUrl,'/__qa/card-qr.js').replace(/<link[^>]+(?:fonts\.googleapis|fonts\.gstatic)[^>]*>/g,'');
cardHtml=cardHtml.replace('</body>','<script defer src="/__qa/decode.js"></script><script defer src="/__qa/check.js"></script><script defer src="/__qa/real-card.js"></script></body>');
files.set('/card.html',['text/html',cardHtml]);
files.set('/assets/member-card.js',['application/javascript',cardJs]);
files.set('/velora-ui.css',['text/css',readFileSync(new URL('../../velora-ui.css',import.meta.url),'utf8')]);
files.set('/__qa/card-qr.js',['application/javascript',readSource('tests/qr/node_modules/qrcodejs/qrcode.min.js')]);
files.set('/__qa/decode.js',['application/javascript',readSource('tests/qr/node_modules/jsqr/dist/jsQR.js')]);
files.set('/__qa/check.js',['application/javascript',readSource('tests/qr/check.js')]);
files.set('/__qa/real-card.js',['application/javascript',`
(async()=>{
 const checks=[];
 const check=(v,label)=>{if(!v)throw Error(label);checks.push(label)};
 const $=id=>document.getElementById(id);
 const expected=window.__QA_EXPECTED_POINTS;
 const ready=async()=>{
  for(let i=0;i<300;i++){
   if(!$('card').hidden&&$('loading').hidden&&!$('refreshCard').disabled)return;
   if($('error').style.display==='block')throw Error('Card API or render failed');
   await new Promise(r=>setTimeout(r,75));
  }
  throw Error('Card load timeout');
 };
 const points=()=>Number($('headerBalanceValue').textContent.replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)));
 try{
  await ready();
  check(innerWidth===390
   ?location.search==='?lang=en'&&document.documentElement.lang==='en'&&$('showMemberQR').textContent==='Show QR to cashier'
   :!location.search&&document.documentElement.lang==='ar'&&$('showMemberQR').textContent==='عرض QR للكاشير','Localized private card');
  check(points()===expected,'Customer card header matches persisted points');
  check($('programTitle').textContent===(window.__QA_PILOT?'QA Pilot Club':'QA Club')&&$('card').style.getPropertyValue('--card-accent')==='#A2B3C4','Store branding');
  check($('customer').textContent==='QA Real Cashier Member','Correct customer name');
  check($('store').textContent===(window.__QA_PILOT?'QA Pilot Store':'QA Real POS Store'),'Correct store');
  check(!$('qrPanel').hidden&&!$('copyMemberCode').hidden,'QR area and copy fallback available');
  check(window.checkMemberQR(),'QR pixels decode to this membership');
  $('showMemberQR').click();
  check($('scanDialog').open&&$('scanSlot').contains($('qrcode'))&&window.checkMemberQR(),'Cashier view decodes the same membership');
  $('scanRefresh').click();
  check(!$('scanDialog').open&&!$('qrcode').childElementCount,'Scan refresh drops previous QR immediately');
  await ready();
  check(window.checkMemberQR(),'Refreshed QR decodes correctly');
  check(points()===expected,'Refresh preserves actual backend balance');
  check(!$('stampProgress').hidden&&$('stampBar').max===2&&$('stampBar').value===window.__QA_STAMPS&&
   $('stampGrid').querySelectorAll('.earned').length===window.__QA_STAMPS&&$('stampReward').textContent.includes('QA Tea'),'Independent stamp progress and reward');
  check(document.documentElement.scrollWidth<=window.innerWidth+1,'No horizontal overflow');
  const result=document.createElement('pre');result.id='qa-result';result.textContent=JSON.stringify({success:true,checks});document.body.append(result);
 }catch(e){const result=document.createElement('pre');result.id='qa-result';result.textContent=JSON.stringify({success:false,checks,error:e.message});document.body.append(result);}
})();
`]);
async function checkMemberCard(token,width,points,stamps=0,pilot=false){
 assert.ok(/^[a-f0-9]{32}$/i.test(token),'Invalid test membership');
 const origin='http://127.0.0.1:'+server.address().port;
 const result=await runChromePage(origin+'/card.html'+(width===390?'?lang=en':'')+'#token='+token,{
  width,height:width===390?844:1000,timeout:40000,startupTimeout:35000,commandTimeout:30000,
  preloadScript:'window.__QA_PILOT='+pilot+';window.__QA_EXPECTED_POINTS='+points+';window.__QA_STAMPS='+stamps+';',
  interceptRequest:req=>{
   const u=new URL(req.url);
   if(u.origin===origin||u.origin===api)return null;
   return {statusCode:403,body:'External request blocked'};
  }
 });
 assert.equal(result.success,true,JSON.stringify(result).slice(0,850));
 assert.equal(result.actualWidth,width);
 assert.equal(result.checks.length,13);
 console.log('PASS REAL CUSTOMER CARD '+width+' '+points+' points: '+result.checks.join('; '));
}
const server=createServer((req,res)=>{
 const p=new URL(req.url,'http://127.0.0.1').pathname;
 const file=files.get(p);if(!file){res.statusCode=404;res.end();return}
 res.setHeader('Content-Type',file[0]+'; charset=utf-8');
 res.setHeader('Cache-Control','no-store');res.end(file[1]);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
// Discard one successful response only after the real server has committed it.
// No synthetic API success, invoice ID or balance is supplied to the POS.
function loseFirstReceipt(){
 const send=window.fetch.bind(window);
 window.__saleReplies=[];
 window.fetch=async(...args)=>{
  const response=await send(...args);
  if(response.ok&&new URL(response.url).pathname==='/functions/v1/record-sale-transaction'){
   const receipt=await response.clone().json();
   if(receipt.success){
    window.__saleReplies.push(receipt.replayed);
    if(window.__saleReplies.length===1)throw new TypeError('Simulated lost receipt');
   }
  }
  return response;
 };
}
async function runPos(width,fixture,confirmations){
 const result=await runChromePage(origin+'/velora-cashier-pos.html',{
  width,height:width===390?844:1000,timeout:85000,startupTimeout:35000,commandTimeout:30000,resultViaConsole:true,
  expectedConfirmText:confirmations,
  preloadScript:'window.__LOCAL_CASHIER_FIXTURE='+JSON.stringify(fixture)+';'+
   (fixture.phase==='recovery'?'('+loseFirstReceipt.toString()+')();':'')
 });
 assert.equal(result.success,true,JSON.stringify(result).slice(0,850));
 assert.equal(result.actualWidth,width,'Browser viewport');
 console.log('PASS REAL LOCAL CASHIER '+width+' '+fixture.phase+': '+result.checks.join('; '));
 return result;
}
async function enroll(width,slug){
  const signup=await runChromePage(origin+'/register.html?store='+slug,{
   width,height:width===390?844:1000,timeout:40000,
   interceptRequest:req=>[origin,api].includes(new URL(req.url).origin)?null:{statusCode:403,body:'Blocked'}
  });
  assert.equal(signup.success,true,'Browser enrollment and private link handoff');
  assert.equal(signup.actualWidth,width);
  assert.ok(/^[a-f0-9]{32}$/.test(signup.token),'Private enrollment token');
  return signup.token;
}
async function verifiedCheckout({store,branch,staff,setup},width,token,pilot){
  const source=(pilot?'QA-PILOT-':'QA-VERIFIED-')+width;
  const verifiedCode=sql(`SELECT velora_private.issue_paid_receipt('${store}','${source}',45)`);
  assert.ok(/^VL-[A-F0-9]{32}$/.test(verifiedCode),'Trusted test receipt');
  await runPos(width,{...staff,store,token,branch,phase:'ocr',verifiedCode},[
   'تأكيد اعتماد الفاتورة وإضافة المستحق للعميل؟','إضافة ختم للعميل الحالي؟'
  ]);
  await checkMemberCard(token,width,45,1,pilot);
  const transaction_id=sql(`SELECT id FROM public.transactions WHERE store_id='${store}' AND branch_id='${branch}'
   AND reference_number='${verifiedCode}' AND status='completed' AND amount=45 AND points_earned=45`);
  assert.ok(uuid.test(transaction_id),'Exactly one verified branch sale');
  const cancel=()=>setup('cancel-sale-transaction',{transaction_id,reason:'QA verified return'});
  assert.equal((await cancel()).status,409,'Cannot reverse before source void');
  const pending=JSON.parse(sql(`SELECT velora_private.void_paid_receipt('${store}','${source}',45)`));
  assert.ok(pending.pending_sale&&pending.linked_stamp,'Both awards require settlement');
  const reversed=await cancel();
  assert.equal(reversed.status,200);
  assert.equal(reversed.data.stamps_reversed,1);
  assert.equal(reversed.data.points_reversed,45);
  await checkMemberCard(token,width,0,0,pilot);
  console.log('PASS verified checkout, explicit stamp, source void and restored web card '+width);
}
try{
 for(const width of [1440,390]){
  // Every viewport must receive a fresh wallet and ledger, never an earlier result.
  const token=await enroll(width,'qa-real-pos-store');
  await checkMemberCard(token,width,0);
  async function cashier(phase,member,confirmations){
   return runPos(width,{email,password,store,token:member,phase},confirmations);
  }
  const result=await cashier('sale',token,'تأكيد اعتماد الفاتورة وإضافة المستحق للعميل؟');
  assert.ok(result.checks.length>=9,'Expected actual POS journey assertions');
  // Check the customer's public web card independently of the cashier DOM.
  const card=await post('/functions/v1/get-customer-card',{public_token:token},anon);
  assert.equal(card.status,200,'Customer web card remains accessible after checkout');
  assert.equal(Number(card.data.card?.points_balance),45,'Customer-facing card reflects actual sale');
  await checkMemberCard(token,width,45);
  console.log('PASS PUBLIC WEB CARD '+width+': persisted 45 points after browser checkout');
  await cashier('earn',token,['استبدال QA Coffee مقابل 20 نقطة؟','إضافة ختم للعميل الحالي؟','إضافة ختم للعميل الحالي؟']);
  await checkMemberCard(token,width,25,2);
  const customer=card.data.card.customer_id;
  assert.match(customer,uuid);
  const cardId=sql("SELECT id FROM public.wallet_cards WHERE wallet_type='web' AND store_id='"+store+"' AND customer_id='"+customer+"'");
  assert.match(cardId,uuid);
  // Sign in afresh after cashier logout. Never print the bearer in assertion output.
  const manager=await post('/auth/v1/token?grant_type=password',{email,password},anon);
  assert.equal(manager.status,200);
  const details=await post('/functions/v1/get-wallet-card-details',{store_id:store,card_id:cardId},anon,manager.data.access_token);
  assert.equal(details.status,200);
  assert.ok(!('phone' in details.data.wallet_card.customers)&&/^\d{4}$/.test(details.data.wallet_card.customers.phone_suffix));
  assert.equal(details.data.benefits.stamps.balance,2,'Merchant sees both explicit stamps');
  assert.equal(details.data.benefits.stamps.required,2);
  assert.equal(details.data.benefits.stamps.reward,'QA Tea');
  assert.equal(details.data.benefits.points_enabled,true);
  const reissued=await post('/functions/v1/manage-web-card',{
   expected_version:details.data.wallet_card.card_version,
   action:'reissue',store_id:store,card_id:cardId,request_id:randomUUID(),reason:'QA lost membership'
  },anon,manager.data.access_token);
  assert.equal(reissued.status,200);
  const replacement=reissued.data.public_token;
  assert.ok(replacement!==token&&/^[a-f0-9]{32}$/.test(replacement),'New credential required');
  assert.equal((await post('/functions/v1/get-customer-card',{public_token:token},anon)).status,404);
  assert.equal((await post('/functions/v1/cashier-get-customer',{store_id:store,public_token:token},anon,manager.data.access_token)).status,404);
  await checkMemberCard(replacement,width,25,2);
  await cashier('redeem',replacement,'خصم 2 ختم مقابل QA Tea؟');
  await checkMemberCard(replacement,width,25,0);
  console.log('PASS REAL HYBRID '+width+': old QR revoked, stamps spent, 25 points retained');
 }
 // Verify database effect after both independent device-sized browser journeys.
 assert.equal(sql("SELECT count(*) FROM public.transactions WHERE store_id='"+store+"' AND status='completed'"),'2',
  'One completed invoice per browser viewport');
 assert.equal(sql("SELECT coalesce(sum(points_earned),0) FROM public.transactions WHERE store_id='"+store+"'"),'90',
  '90 points across two independent sales');
 // Keep the owner paths above and independently sign in as a restricted cashier.
 const staff={email:'qa-pos-staff-'+randomUUID()+'@example.invalid',password:randomBytes(28).toString('hex')};
 const account=await post('/auth/v1/admin/users',{...staff,email_confirm:true},service,service);
 assert.ok([200,201].includes(account.status));
 const actor=account.data.id||account.data.user?.id,branch=randomUUID();
 assert.match(actor,uuid);
 sql(`INSERT INTO public.profiles(id,platform_role) VALUES ('${actor}','user') ON CONFLICT(id) DO NOTHING;
  INSERT INTO public.store_members(store_id,user_id,role,status) VALUES ('${store}','${actor}','cashier','active');
  INSERT INTO public.store_branches(id,store_id,code,name) VALUES
   ('${branch}','${store}','allowed','QA Assigned'),('${randomUUID()}','${store}','other','QA Other');
  SELECT public.set_cashier_branch('${store}','${owner}','${actor}','${branch}');`);
 for(const width of [1440,390]){
  const registration=await post('/functions/v1/register-customer',{
   store_slug:'qa-real-pos-store',full_name:'QA Real Cashier Member',phone:width===390?'01098880004':'01098880003'
  },anon);
  assert.equal(registration.status,201,'Isolated cashier retry member');
  const token=registration.data.public_token;
  await runPos(width,{...staff,store,token,branch,phase:'recovery'},[
   'تأكيد اعتماد الفاتورة وإضافة المستحق للعميل؟','استكمال طلب الفاتورة QA-RETRY-'+width+' بقيمة 45؟'
  ]);
  await checkMemberCard(token,width,45,0);
  assert.equal(sql(`SELECT count(*) FROM public.transactions t
    JOIN velora_private.sale_requests r ON r.transaction_id=t.id AND r.store_id=t.store_id
    JOIN public.points_ledger l ON l.transaction_id=t.id AND l.store_id=t.store_id
    WHERE t.store_id='${store}' AND t.reference_number='QA-RETRY-${width}' AND t.status='completed'
      AND t.branch_id='${branch}' AND r.branch_id=t.branch_id AND r.actor_id='${actor}'
      AND r.customer_id=t.customer_id AND l.customer_id=t.customer_id AND l.points_change=45
      AND t.points_earned=45 AND t.amount=45`),'1','One assigned cashier receipt, request and ledger entry');
 }
 assert.equal(sql(`SELECT count(*) FROM public.transactions WHERE store_id='${store}'`),'4','No extra invoice on retry');
 console.log('PASS BRANCH RETRY both widths: simulated receipt loss, real cashier, one credit per sale');
 for(const width of [1440,390]){
  const registration=await post('/functions/v1/register-customer',{
   store_slug:'qa-real-pos-store',full_name:'QA Real Cashier Member',phone:width===390?'01098880006':'01098880005'
  },anon);
  assert.equal(registration.status,201,'Isolated OCR member');
  const token=registration.data.public_token;
  await runPos(width,{...staff,store,token,branch,phase:'ocr'},'تأكيد اعتماد الفاتورة وإضافة المستحق للعميل؟');
  await checkMemberCard(token,width,45,0);
  const reference=width===390?'739542':'739546';
  assert.equal(sql(`SELECT count(*) FROM public.transactions t
   JOIN velora_private.sale_requests r ON r.transaction_id=t.id AND r.store_id=t.store_id
   WHERE t.store_id='${store}' AND t.branch_id='${branch}' AND r.actor_id='${actor}'
    AND t.reference_number='${reference}' AND t.amount=45 AND t.points_earned=45
    AND t.status='completed'`),'1','Confirmed OCR receipt matches the pixels and assigned cashier');
 }
 assert.equal(sql(`SELECT count(*) FROM public.transactions WHERE store_id='${store}'`),'6','One sale per confirmed receipt');
 console.log('PASS REAL LOCAL OCR both widths: synthetic PNG, local Tesseract, assigned cashier, real sale and card');
 // Opt this synthetic legacy store into mandatory verification only after the
 // original legacy scenarios. Simulate a paid POS feed inside the disposable DB.
 sql(`UPDATE public.stores SET require_verified_receipts=true WHERE id='${store}'`);
 for(const width of [1440,390]){
  const registration=await post('/functions/v1/register-customer',{
   store_slug:'qa-real-pos-store',full_name:'QA Real Cashier Member',phone:width===390?'01098880008':'01098880007'
  },anon);
  assert.equal(registration.status,201,'Member for verified checkout');
  const token=registration.data.public_token;
  await verifiedCheckout({store,branch,staff,setup},width,token,false);
 }
 // Repeat with accounts that have no membership in the legacy store. The
 // same synthetic phone must produce a separate, empty card in the new store.
 const pilot=await onboardPilot({api,anon,service,post,sql,uuid});
 for(const width of [1440,390]){
  const token=await enroll(width,pilot.slug);
  await checkMemberCard(token,width,0,0,true);
  await verifiedCheckout(pilot,width,token,true);
  console.log('PASS pilot '+width+': onboarding to localized signup, scanned sale, stamp, source void and zero balance');
 }
}finally{await new Promise(resolve=>server.close(resolve))}
