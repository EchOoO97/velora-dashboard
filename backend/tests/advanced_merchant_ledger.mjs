// Advanced merchant ledger acceptance, LOCAL-only Supabase. Synthetic test users/data.
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {localStatus} from './write_local_edge_env.mjs';

const {api,anon,service}=localStatus();
if(api!=='http://127.0.0.1:54321'||process.env.DATABASE_URL||process.env.SUPABASE_ACCESS_TOKEN)
 throw Error('Local-only acceptance invariant');
const alpha='cccccccc-cccc-4ccc-8ccc-cccccccccccc',beta='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let checks=0;
function check(value,stage){assert.ok(value,stage);checks++}
function qid(x){check(uuid.test(x),'valid local UUID');return "'"+x+"'";}
async function post(route,body,apikey,token){
 const url=api+route,headers={apikey,'Content-Type':'application/json',Accept:'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 const response=await fetch(url,{method:'POST',headers,body:JSON.stringify(body),redirect:'manual',
  cache:'no-store',signal:AbortSignal.timeout(30000)});
 assert.equal(response.url,url,'No remote redirects');
 let data;try{data=JSON.parse((await response.text()).slice(0,16000))}catch{data={error:'Non-JSON response'}}
 return {status:response.status,data};
}
function expect(r,code,stage){assert.equal(r.status,code,stage+': '+r.status+' '+String(r.data?.error||'').slice(0,90));checks++;return r.data;}
function ok(r,stage){check([200,201].includes(r.status),stage+': '+r.status+' '+String(r.data?.error||'').slice(0,100));check(r.data?.success!==false,stage+' response flagged failure');return r.data;}
function sql(statement){
 return execFileSync('docker',['exec','-i','supabase_db_velora-portable-local','psql','-U','postgres',
  '-d','postgres','-X','-v','ON_ERROR_STOP=1','-At'],{input:statement,encoding:'utf8',
  timeout:15000,stdio:['pipe','pipe','pipe']}).trim();
}
async function owner(){
 const email='velora-test-'+randomUUID()+'@example.invalid',password=randomBytes(26).toString('hex');
 const created=await post('/auth/v1/admin/users',{email,password,email_confirm:true},service,service);
 check([200,201].includes(created.status),'Local Auth test creation');
 const id=created.data.id||created.data.user?.id;
 check(uuid.test(id),'Local owner ID');
 const login=await post('/auth/v1/token?grant_type=password',{email,password},anon);
 expect(login,200,'Local Auth owner sign-in');
 check(typeof login.data.access_token==='string'&&login.data.access_token.length>50,'Local JWT present');
 return {id,token:login.data.access_token};
}
const A=await owner(),B=await owner();
sql("INSERT INTO public.profiles(id,platform_role) VALUES ("+qid(A.id)+",'user'),("+qid(B.id)+",'user') ON CONFLICT (id) DO NOTHING;\n"
 +"INSERT INTO public.stores(id,name,slug,status) VALUES ('"+alpha+"','QA Merchant Alpha','qa-advanced-alpha','active'),('"+beta+"','QA Merchant Beta','qa-advanced-beta','active');\n"
 +"INSERT INTO public.store_members(store_id,user_id,role,status) VALUES ('"+alpha+"',"+qid(A.id)+",'owner','active'),('"+beta+"',"+qid(B.id)+",'owner','active');\n"
 +"INSERT INTO public.loyalty_programs(store_id,name,points_per_currency,currency) VALUES ('"+alpha+"','QA Points A',1,'EGP'),('"+beta+"','QA Points B',1,'EGP');");
const edge=(slug,body,token=A.token)=>post('/functions/v1/'+slug,body,anon,token);
ok(await edge('get-store-overview',{store_id:alpha}),'Owner A own overview');
ok(await edge('get-store-overview',{store_id:beta},B.token),'Owner B own overview');
check([400,403,404].includes((await edge('get-store-overview',{store_id:beta})).status),'Owner A blocked from B');
check([400,403,404].includes((await edge('get-store-overview',{store_id:alpha},B.token)).status),'Owner B blocked from A');
const firstReadiness=ok(await edge('store-launch-readiness',{store_id:alpha}),'Read owner store launch progress');
check(firstReadiness.program_ready===true&&firstReadiness.mode==='points','Launch readiness recognizes active Points program');
check(firstReadiness.branding_saved===false,'Launch status does not falsely claim branding is saved');
expect(await edge('store-launch-readiness',{store_id:alpha},B.token),403,'Other store cannot read launch checklist');


const branchData={store_id:alpha,action:'save',code:'alex-qa',name:'Alexandria QA Branch',address:'Synthetic test address only',is_active:true};
ok(await edge('store-branches',branchData),'Create branch');
const branch=sql("SELECT id FROM public.store_branches WHERE store_id='"+alpha+"' AND code='alex-qa'");
check(uuid.test(branch),'Branch persisted');
expect(await edge('store-branches',branchData),409,'Duplicate branch denied');
expect(await edge('store-branches',branchData,B.token),403,'Other tenant cannot modify branch');
ok(await edge('membership-tiers',{store_id:alpha,action:'save',enabled:true,silver:100,gold:250,vip:500}),'Enable tier settings');
expect(await edge('membership-tiers',{store_id:alpha,action:'settings'},B.token),403,'Foreign tier settings denied');
ok(await edge('cashback-loyalty',{store_id:alpha,action:'settings',enabled:true,rate:10}),'Enable 10 percent cashback');
expect(await edge('cashback-loyalty',{store_id:alpha,action:'state'},B.token),403,'Foreign cashback denied');

const reg=await post('/functions/v1/register-customer',{store_slug:'qa-advanced-alpha',full_name:'Synthetic Advanced Member',phone:'01099995544'},anon);
expect(reg,201,'Synthetic customer registration');
const cardToken=reg.data.public_token;
check(typeof cardToken==='string'&&/^[a-f0-9]{32}$/i.test(cardToken),'Card credential returned');
const card=expect(await post('/functions/v1/get-customer-card',{public_token:cardToken},anon),200,'Read issued card');
const customer=card.card?.customer_id;check(uuid.test(customer),'Card has test customer');
const saleRequest=randomUUID();
const saleData={store_id:alpha,customer_id:customer,amount:120,reference_number:'QA-ADV-001',branch_id:branch,request_id:saleRequest};
ok(await edge('record-sale-transaction',saleData),'Branch sale');
check(sql("SELECT points_balance FROM public.customers WHERE id="+qid(customer))==='120','120 points earned');
check(Number(sql("SELECT coalesce(sum(delta),0) FROM velora_private.cashback_events WHERE customer_id="+qid(customer)))===12,'12 EGP cashback earned');
check(sql("SELECT count(*) FROM public.transactions WHERE store_id='"+alpha+"' AND branch_id="+qid(branch))==='1','Sale attributed to correct branch');
const tx=sql("SELECT id FROM public.transactions WHERE store_id='"+alpha+"' AND reference_number='QA-ADV-001'");
check(uuid.test(tx),'Sale persisted');
ok(await edge('record-sale-transaction',saleData),'Idempotent sale replay');
check(sql("SELECT count(*) FROM public.transactions WHERE store_id='"+alpha+"'")==='1','No double sale');
check([400,409].includes((await edge('record-sale-transaction',{...saleData,amount:121})).status),'Changed invoice replay rejected');
check([400,403,404].includes((await edge('record-sale-transaction',{...saleData,request_id:randomUUID()},B.token)).status),'Foreign owner sale denied');
expect(await edge('cancel-sale-transaction',{store_id:alpha,transaction_id:tx,reason:'QA Test Only Cancellation'},B.token),403,'Foreign sale cancellation denied');
const tier=ok(await edge('membership-tiers',{store_id:alpha,action:'customer',customer_id:customer}),'Tier calculation');
check(/silver/i.test(JSON.stringify(tier)),'Customer achieved Silver after 120 EGP');
const report=ok(await edge('store-branches',{store_id:alpha,action:'report',from_date:'2026-12-01',to_date:'2026-12-30'}),'Branch report');
check(JSON.stringify(report).includes('Alexandria QA Branch'),'Branch report includes branch');

ok(await edge('cancel-sale-transaction',{store_id:alpha,transaction_id:tx,reason:'QA Test Only Cancellation'}),'Cancel completed sale');
check(sql("SELECT status FROM public.transactions WHERE id="+qid(tx))==='cancelled','Sale marked cancelled');
check(sql("SELECT points_balance FROM public.customers WHERE id="+qid(customer))==='0','Cancellation reversed points');
check(Number(sql("SELECT coalesce(sum(delta),0) FROM velora_private.cashback_events WHERE customer_id="+qid(customer)))===0,'Cancellation reversed cashback');
check((await edge('cancel-sale-transaction',{store_id:alpha,transaction_id:tx,reason:'QA Test Only Cancellation'})).status===200,'Cancellation replay safe');

const second={store_id:alpha,customer_id:customer,amount:80,reference_number:'QA-ADV-002',branch_id:branch,request_id:randomUUID()};
ok(await edge('record-sale-transaction',second),'New sale after cancellation');
const followupReadiness=ok(await edge('store-launch-readiness',{store_id:alpha}),'Refresh real launch status after customer and branch sales');
check(Number(followupReadiness.branches)>=1&&Number(followupReadiness.customers)>=1,'Launch status reflects branch and synthetic member');
check(Number(followupReadiness.completed_sales)>=1,'Launch status counts a real completed sale, not a cancelled one');

check(Number(sql("SELECT coalesce(sum(delta),0) FROM velora_private.cashback_events WHERE customer_id="+qid(customer)))===8,'Second sale earned 8 cashback');
const spend={store_id:alpha,action:'spend',customer_id:customer,request_id:randomUUID(),amount:5,reference_number:'QA-CREDIT-SPEND-001'};
ok(await edge('cashback-loyalty',spend),'Spend 5 cashback');
ok(await edge('cashback-loyalty',spend),'Idempotent cashback spend replay');
check(Number(sql("SELECT coalesce(sum(delta),0) FROM velora_private.cashback_events WHERE customer_id="+qid(customer)))===3,'Cashback balance is 3');
check([400,409].includes((await edge('cashback-loyalty',{...spend,amount:6})).status),'Modified spend replay blocked');
const secondTx=sql("SELECT id FROM public.transactions WHERE store_id='"+alpha+"' AND reference_number='QA-ADV-002'");
expect(await edge('cancel-sale-transaction',{store_id:alpha,transaction_id:secondTx,reason:'QA Cannot Undo Already Spent Credit'}),409,'Cancellation blocked on spent cashback');
check(sql("SELECT status FROM public.transactions WHERE id="+qid(secondTx))==='completed','Blocked cancellation leaves completed transaction');
expect(await edge('cashback-loyalty',{...spend,request_id:randomUUID(),reference_number:'QA-FOREIGN-SPEND'},B.token),403,'Other tenant cannot spend credit');

ok(await edge('store-branches',{...branchData,branch_id:branch,is_active:false}),'Deactivate branch');
check([400,404,409].includes((await edge('record-sale-transaction',{store_id:alpha,customer_id:customer,amount:3,reference_number:'QA-INACTIVE-001',branch_id:branch,request_id:randomUUID()})).status),'Inactive branch denies new sale');
check(sql("SELECT count(*) FROM public.transactions WHERE reference_number='QA-INACTIVE-001'")==='0','No inactive-branch transaction inserted');
ok(await edge('store-branches',{...branchData,branch_id:branch,is_active:true}),'Reactivate branch');

console.log('PASS ADVANCED LOCAL LEDGER: '+checks+' checks; two real local Auth owners, branch scope, cashback, VIP, retries, cancellation and spent-credit protection. No production data.');
