// Concurrent request/connection-loss stress checks, entirely on disposable localhost.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {localStatus} from './write_local_edge_env.mjs';
const {api,anon,service}=localStatus();
if(api!=='http://127.0.0.1:54321')throw Error('Local-only suite');
const id='ffffffff-ffff-4fff-8fff-ffffffffffff';
let checks=0;
const verify=(p,msg)=>{assert.ok(p,msg);checks++};
function sql(query){return execFileSync('docker',['exec','-i','supabase_db_velora-portable-local',
 'psql','-U','postgres','-d','postgres','-X','-v','ON_ERROR_STOP=1','-At'],
 {input:query,encoding:'utf8',timeout:15000,stdio:['pipe','pipe','pipe']}).trim()}
async function post(path,data,key,token){
 const url=api+path,headers={apikey:key,'Content-Type':'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 const res=await fetch(url,{method:'POST',headers,body:JSON.stringify(data),redirect:'manual',
  cache:'no-store',signal:AbortSignal.timeout(35000)});
 assert.equal(res.url,url);let body;try{body=await res.json()}catch{body={error:'Non-JSON'}}
 return {status:res.status,body};
}
const email='qa-stress-'+randomUUID()+'@example.invalid',password=randomBytes(25).toString('hex');
const created=await post('/auth/v1/admin/users',{email,password,email_confirm:true},service,service);
verify([200,201].includes(created.status),'Create fake owner');
const owner=created.body.id||created.body.user?.id;
verify(/^[0-9a-f-]{36}$/i.test(owner),'Owner test UUID');
const auth=await post('/auth/v1/token?grant_type=password',{email,password},anon);
verify(auth.status===200,'Sign in fake owner');
const token=auth.body.access_token;
sql("INSERT INTO public.profiles(id,platform_role) VALUES ('"+owner+"','user') ON CONFLICT(id) DO NOTHING;\n"
 +"INSERT INTO public.stores(id,name,slug,status) VALUES ('"+id+"','QA Concurrent Store','qa-concurrent-store','active');\n"
 +"INSERT INTO public.store_members(store_id,user_id,role,status) VALUES ('"+id+"','"+owner+"','owner','active');\n"
 +"INSERT INTO public.loyalty_programs(store_id,name,points_per_currency,currency) VALUES ('"+id+"','QA One Point',1,'EGP');");
const edge=(name,data)=>post('/functions/v1/'+name,data,anon,token);
const cashback=await edge('cashback-loyalty',{store_id:id,action:'settings',enabled:true,rate:10});
verify(cashback.status===200,'Activate isolated credit program');
const reg=await post('/functions/v1/register-customer',
 {store_slug:'qa-concurrent-store',full_name:'Synthetic Load Test Member',phone:'01099993322'},anon);
verify(reg.status===201,'Register fake card');
const card=await post('/functions/v1/get-customer-card',{public_token:reg.body.public_token},anon);
verify(card.status===200,'Get synthetic member card');
const customer=card.body.card.customer_id, requestId=randomUUID();
const saleData={store_id:id,customer_id:customer,amount:100,
 reference_number:'QA-CONCURRENT-ONCE-001',request_id:requestId};
const results=await Promise.all(Array.from({length:8},()=>edge('record-sale-transaction',saleData)));
verify(results.every(r=>r.status===200),'Eight concurrent sale retries must succeed idempotently: '+results.map(r=>r.status));
verify(sql("SELECT count(*) FROM public.transactions WHERE store_id='"+id+"'")==='1','Only one sale row after eight requests');
verify(sql("SELECT points_balance FROM public.customers WHERE id='"+customer+"'")==='100','Points credited once after eight concurrent calls');
verify(Number(sql("SELECT coalesce(sum(delta),0) FROM velora_private.cashback_events WHERE customer_id='"+customer+"'"))===10,'Credit earned only once');

const reward=await edge('create-reward',{store_id:id,name:'QA Concurrent Reward',points_required:30});
verify(reward.status===201,'Create reward');
const rewardId=reward.body.reward?.id;
verify(/^[0-9a-f-]{36}$/i.test(rewardId),'Valid reward ID');
const rdata={store_id:id,customer_id:customer,reward_id:rewardId,request_id:randomUUID()};
const redemptions=await Promise.all(Array.from({length:8},()=>edge('redeem-reward',rdata)));
verify(redemptions.every(r=>r.status===201),'Eight concurrent reward retries are idempotent: '+redemptions.map(r=>r.status));
verify(sql("SELECT points_balance FROM public.customers WHERE id='"+customer+"'")==='70','Reward points deducted exactly once');
verify(sql("SELECT count(*) FROM public.redemptions WHERE customer_id='"+customer+"'")==='1','Only one redemption record');

const spendData={store_id:id,customer_id:customer,action:'spend',request_id:randomUUID(),
 amount:6,reference_number:'QA-CONCURRENT-CREDIT-001'};
const spends=await Promise.all(Array.from({length:8},()=>edge('cashback-loyalty',spendData)));
verify(spends.every(r=>r.status===200),'Eight concurrent credit spend retries succeed once: '+spends.map(r=>r.status));
verify(Number(sql("SELECT coalesce(sum(delta),0) FROM velora_private.cashback_events WHERE customer_id='"+customer+"'"))===4,
 'Only six EGP credit debited once');

const mode=await edge('stamp-loyalty',{store_id:id,action:'mode',mode:'stamps',stamps_required:3,reward_name:'QA Bonus'});
verify(mode.status===200,'Switch to stamp-only');
const stamp={store_id:id,action:'earn',customer_id:customer,request_id:randomUUID(),reference_number:'QA-CONCURRENT-STAMP-001'};
const stamps=await Promise.all(Array.from({length:8},()=>edge('stamp-loyalty',stamp)));
verify(stamps.every(r=>r.status===200),'Eight concurrent stamp retries are idempotent: '+stamps.map(r=>r.status));
verify(sql("SELECT count(*) FROM velora_private.stamp_events WHERE customer_id='"+customer+"'")==='1','Only one stamp event');
verify(sql("SELECT coalesce(sum(delta),0) FROM velora_private.stamp_events WHERE customer_id='"+customer+"'")==='1','Only one stamp earned');
verify(sql("SELECT points_balance FROM public.customers WHERE id='"+customer+"'")==='70','Stamps do not change historical points');

const distinct=[
 {...saleData,request_id:randomUUID(),reference_number:'QA-SAME-RECEIPT-02',amount:15},
 {...saleData,request_id:randomUUID(),reference_number:'QA-SAME-RECEIPT-02',amount:15}
];
const duplicate=await Promise.all(distinct.map(x=>edge('record-sale-transaction',x)));
verify(duplicate.filter(x=>x.status===200).length===1,'Exactly one different request accepted for same invoice');
verify(duplicate.filter(x=>x.status===409).length===1,'Duplicate invoice rejected across different request IDs');
verify(sql("SELECT count(*) FROM public.transactions WHERE reference_number='QA-SAME-RECEIPT-02'")==='1',
 'One reference persists across simultaneous distinct requests');
verify(sql("SELECT points_balance FROM public.customers WHERE id='"+customer+"'")==='70',
 'Stamp-only sale never adds points');
// OCR and cashiers may write the same printed number in different digit sets.
// Keep the previous identical-string race and test a separate mixed-script race.
const mixedRefs=['QA-MIX-٠٣','qa-mix-۰۳','QA-MIX-03'];
const mixed=await Promise.all(mixedRefs.map(reference_number=>edge('record-sale-transaction',{
 ...saleData,request_id:randomUUID(),reference_number,amount:15
})));
verify(mixed.filter(x=>x.status===200).length===1&&mixed.filter(x=>x.status===409).length===2,
 'One receipt across Arabic, Persian and Latin digits');
verify(sql("SELECT count(*) FROM public.transactions WHERE store_id='"+id+"' AND reference_number='QA-MIX-03'")==='1',
 'Canonical reference retains leading zero');
for(const [route,request] of [['record-sale-transaction',saleData],['stamp-loyalty',stamp],['cashback-loyalty',spendData]]){
 const alternate={...request,reference_number:request.reference_number.replace(/001$/,'۰٠١')};
 const replay=await edge(route,alternate);
 verify(replay.status===200&&replay.body.replayed===true,route+' same ID recognizes alternative digits');
 const duplicate=await edge(route,{...alternate,request_id:randomUUID(),...(route==='cashback-loyalty'?{amount:1}:{})});
 verify(duplicate.status===409,route+' duplicate reference cannot create a second event');
}
verify(sql("SELECT points_balance FROM public.customers WHERE id='"+customer+"'")==='70','Digit variations never credit twice');
verify(sql("SELECT count(*) FROM velora_private.stamp_events WHERE customer_id='"+customer+"'")==='1','No second stamp');
verify(sql("SELECT count(*) FROM velora_private.cashback_events WHERE customer_id='"+customer+"' AND kind='spend'")==='1','No second discount');
// Two valid customers do not share a customer row lock. A sale and an
// independent stamp racing on the same printed number must agree on identity.
const otherReg=await post('/functions/v1/register-customer',
 {store_slug:'qa-concurrent-store',full_name:'Synthetic Second Member',phone:'01099993323'},anon);
verify(otherReg.status===201,'Register second fake member');
const otherCard=await post('/functions/v1/get-customer-card',{public_token:otherReg.body.public_token},anon);
verify(otherCard.status===200,'Second member has a real local card');
const other=otherCard.body.card.customer_id;
verify(other!==customer,'Two distinct customers');
const saleForOther=reference_number=>edge('record-sale-transaction',{...saleData,customer_id:other,request_id:randomUUID(),reference_number});
const stampForOther=reference_number=>edge('stamp-loyalty',{...stamp,customer_id:other,request_id:randomUUID(),reference_number});
verify((await saleForOther(stamp.reference_number)).status===403,'Stamp first cannot be linked to another customer sale');
verify((await saleForOther(spendData.reference_number)).status===403,'Spend first cannot be linked to another customer sale');
verify((await stampForOther(saleData.reference_number)).status===403,'Sale first cannot be stamped for another customer');
for(let n=0;n<3;n++){
 const ref='QA-BOUND-'+n;
 const results=await Promise.all([saleForOther(ref),edge('stamp-loyalty',{...stamp,request_id:randomUUID(),reference_number:'qa-bound-'+'٠١٢'[n]})]);
 verify(results.map(x=>x.status).sort().join(',')==='200,403','Only one customer can claim a receipt across concurrent sale and stamp');
 verify(sql(`SELECT (SELECT count(*) FROM public.transactions WHERE store_id='${id}' AND reference_number='${ref}')
   + (SELECT count(*) FROM velora_private.stamp_events WHERE store_id='${id}' AND reference_number='${ref}')`)==='1','Exactly one receipt owner persisted');
}
console.log('PASS CONCURRENT LOCAL RETRIES: '+checks+' verified invariants after 8-way sales, redemptions, credit spends and stamp earns; no external data.');
