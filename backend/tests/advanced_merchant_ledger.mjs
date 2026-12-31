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
function qreceipt(x){check(typeof x==='string'&&/^VL-[A-F0-9]{32}$/.test(x),'valid local receipt code');return "'"+x+"'";}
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
async function testIdentity(){
 const email='velora-test-'+randomUUID()+'@example.invalid',password=randomBytes(26).toString('hex');
 const created=await post('/auth/v1/admin/users',{email,password,email_confirm:true},service,service);
 check([200,201].includes(created.status),'Local Auth test creation');
 const id=created.data.id||created.data.user?.id;
 check(uuid.test(id),'Local user ID');
 const login=await post('/auth/v1/token?grant_type=password',{email,password},anon);
 expect(login,200,'Local Auth sign-in');
 check(typeof login.data.access_token==='string'&&login.data.access_token.length>50,'Local JWT present');
 return {id,token:login.data.access_token};
}
const A=await testIdentity(),B=await testIdentity();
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

// A cashier may only resolve their own sale while they retain the relevant scope.
const cashier=await testIdentity();
sql("INSERT INTO public.profiles(id,platform_role) VALUES ("+qid(cashier.id)+",'user') ON CONFLICT(id) DO NOTHING;"+
    "INSERT INTO public.store_members(store_id,user_id,role,status) VALUES ('"+alpha+"',"+qid(cashier.id)+",'cashier','active');");
ok(await edge('store-branches',{...branchData,code:'other-qa',name:'Other QA Branch'}),'Second active branch');
const other=sql("SELECT id FROM public.store_branches WHERE store_id='"+alpha+"' AND code='other-qa'");
const assign=id=>sql("SELECT public.set_cashier_branch("+[alpha,A.id,cashier.id,id].map(qid).join(',')+")");
assign(branch);
expect(await edge('store-launch-readiness',{store_id:alpha},cashier.token),403,'Cashier cannot read merchant setup or activity');
async function visibleIds(table,filter,token=cashier.token){
 const url=api+'/rest/v1/'+table+'?select=id&store_id=eq.'+alpha+'&'+filter;
 const response=await fetch(url,{headers:{apikey:anon,Authorization:'Bearer '+token},
  redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
 check(response.status===200,'Local RLS read '+table+' status '+response.status);
 return (await response.json()).map(row=>row.id);
}
const draft={store_id:alpha,mode:'hybrid',branch_id:branch,radius_m:300,interval_days:7,title:'QA nearby',message:'Synthetic draft only'};
const saveDraft=(changes={},jwt=A.token)=>post('/rest/v1/notification_drafts',{...draft,...changes},anon,jwt);
expect(await saveDraft(),201,'Owner can save notification draft');
expect(await saveDraft({mode:'nearby',interval_days:null}),201,'Separate entry draft');
expect(await saveDraft({mode:'periodic',radius_m:null,branch_id:null,send_time:'11:00'}),201,'Periodic draft without branch');
expect(await saveDraft({interval_days:null}),400,'Hybrid requires cooldown');
expect(await saveDraft({mode:'periodic',send_time:'11:00'}),400,'Periodic cannot include a radius');
expect(await saveDraft({radius_m:-10}),400,'Negative distance rejected');
expect(await saveDraft({},cashier.token),403,'Cashier cannot write drafts');
expect(await saveDraft({},B.token),403,'Other merchant cannot write drafts');
for(const [jwt,n] of [[A.token,3],[B.token,0],[cashier.token,0]]){
 check((await visibleIds('notification_drafts','limit=10',jwt)).length===n,'Only active managers see their drafts');
}
const comeback={mode:'return_visit',radius_m:null,branch_id:null,interval_days:21,send_time:'12:00'};
expect(await saveDraft(comeback),201,'Return reminder draft');
for(const bad of [{send_time:'08:59'},{send_time:'21:00'},{interval_days:0},{branch_id:branch},{radius_m:100}]){
 expect(await saveDraft({...comeback,...bad}),400,'Return draft bounds enforced');
}
const previewInput={store_id:alpha,action:'return_visit',interval_days:21};
const audience=ok(await edge('store-analytics',previewInput),'Owner aggregate visit preview');
assert.deepEqual(Object.keys(audience).sort(),['as_of','due','interval_days','no_visit','recent','returning','success']);
check(audience.recent>=1&&audience.interval_days===21,'Active member completed a sale');
expect(await edge('store-analytics',previewInput,cashier.token),403,'Cashier cannot inspect audience');
expect(await edge('store-analytics',previewInput,B.token),403,'No cross-store preview');
expect(await edge('store-analytics',{...previewInput,interval_days:366}),400,'Bounded return interval');
expect(await edge('store-analytics',{...previewInput,actor_id:A.id}),400,'Reject supplied identity');
const directory=()=>visibleIds('store_branches','order=code');
assert.deepEqual(await directory(),[branch],'Only assigned branch visible');
assert.deepEqual(await visibleIds('store_branches','order=code',A.token),[branch,other],'Owner sees both branches');
assert.deepEqual(await visibleIds('store_branches','order=code',B.token),[],'Foreign tenant excluded');
const invoice={...saleData,reference_number:'QA-CASHIER-001',request_id:randomUUID(),amount:5};
const submit=changes=>edge('record-sale-transaction',{...invoice,...changes},cashier.token);
const resolve=action=>edge('resolve-pending-sale',{store_id:alpha,request_id:invoice.request_id,action},cashier.token);
expect(await submit({request_id:null}),400,'Missing sale request ID rejected');
expect(await submit({reference_number:['QA-INVALID']}),400,'Non-text invoice reference rejected');
expect(await submit({branch_id:other}),403,'Wrong branch denied');
expect(await submit({branch_id:null}),403,'Missing assigned branch denied');
const receipt=ok(await submit({}),'Cashier sale at assigned branch');
check(ok(await resolve('status'),'Cashier status').transaction_id===receipt.transaction_id,'Same recorded invoice');
check(ok(await submit({}),'Authorized cashier retry').replayed===true,'Retry recognized');
const txId=receipt.transaction_id;
check(uuid.test(txId),'Verified cashier transaction ID');
const visibleSale=()=>visibleIds('transactions','id=eq.'+txId);
const visibleLedger=()=>visibleIds('points_ledger','transaction_id=eq.'+txId);
assert.deepEqual(await visibleSale(),[txId]);
assert.equal((await visibleLedger()).length,1,'Current branch ledger visible');
// Cashiers use scoped QR access. They do not need the tenant-wide contacts or card directory.
for(const table of ['customers','wallet_cards']){
 const rows=await visibleIds(table,'limit=10');
 check(rows.length===0,'No direct cashier '+table+' directory');
 check((await visibleIds(table,'limit=10',A.token)).length>0,'Owner retains '+table+' directory');
}
const deniedInsert=await post('/rest/v1/customers',{store_id:alpha,full_name:'Synthetic direct insert',phone:'01099995543'},anon,cashier.token);
expect(deniedInsert,403,'Cashier cannot bypass public enrollment controls');
const cardLookup={store_id:alpha,public_token:cardToken};
const staffCall=(name,body)=>edge(name,body,cashier.token);
const seen=ok(await staffCall('cashier-get-customer',cardLookup),'Assigned cashier can scan');
check(seen.card?.customer_id===customer&&!['phone','email','birthday','public_token'].some(k=>k in seen.card),'Scan returns no contact data or token');
ok(await edge('stamp-loyalty',{store_id:alpha,action:'mode',mode:'hybrid',stamps_required:2,reward_name:'QA Tea'}),'Enable hybrid for staff checks');
const reward=ok(await edge('create-reward',{store_id:alpha,name:'QA staff reward',points_required:2}),'Create staff reward').reward;
const common={store_id:alpha,customer_id:customer};
const loyalty=[
 ['redeem-reward',{...common,request_id:randomUUID(),reward_id:reward.id}],
 ['stamp-loyalty',{...common,action:'earn',request_id:randomUUID(),reference_number:'QA-STAFF-STAMP'}],
 ['cashback-loyalty',{...common,action:'spend',request_id:randomUUID(),amount:1,reference_number:'QA-STAFF-SPEND'}]
];
const events=[];
for(const [route,body] of loyalty){
 const created=ok(await staffCall(route,body),'Assigned cashier '+route);
 check(created.replayed===false,'Initial '+route+' committed');
 events.push(created);
}
const cancel={store_id:alpha,redemption_id:events[0].redemption_id};
const auditBalances=()=>sql(`SELECT c.points_balance,
 (SELECT count(*) FROM public.redemptions WHERE customer_id=c.id AND status='completed'),
 (SELECT coalesce(sum(delta),0) FROM velora_private.stamp_events WHERE customer_id=c.id),
 (SELECT coalesce(sum(delta),0) FROM velora_private.cashback_events WHERE customer_id=c.id)
 FROM public.customers c WHERE c.id='${customer}'`);
const snapshot=auditBalances();
const colleague=await testIdentity();
sql("INSERT INTO public.profiles(id,platform_role) VALUES ("+qid(colleague.id)+",'user') ON CONFLICT(id) DO NOTHING;"+
    "INSERT INTO public.store_members(store_id,user_id,role,status) VALUES ('"+alpha+"',"+qid(colleague.id)+",'cashier','active');"+
    "SELECT public.set_cashier_branch("+[alpha,A.id,colleague.id,branch].map(qid).join(',')+")");
ok(await edge('cashier-get-customer',cardLookup,colleague.token),'Second cashier has valid branch access');
expect(await edge('cancel-redemption',cancel,colleague.token),404,'Cashier cannot cancel a colleague’s redemption in same branch');
check(auditBalances()===snapshot,'No refund from another cashier');
check((await visibleIds('redemptions','limit=10')).length===0,'No cashier redemption directory');
check((await visibleIds('points_ledger','transaction_id=is.null')).length===0,'Store-wide ledger rows are private');
check((await visibleIds('points_ledger','transaction_id=is.null',A.token)).length>0,'Owner retains store-wide ledger history');
check((await visibleIds('redemptions','limit=10',A.token)).length>0,'Owner retains redemption history');
for(const table of ['public.redemptions','velora_private.stamp_events','velora_private.cashback_events']){
 check(sql(`SELECT count(*) FROM ${table} WHERE store_id='${alpha}' AND assigned_branch_id='${branch}'`)==='1','Recorded assignment in '+table);
}
assign(other);
assert.deepEqual(await directory(),[other]);
assert.deepEqual(await visibleSale(),[],'Reassigned cashier cannot read former branch receipt');
assert.deepEqual(await visibleLedger(),[],'Former branch receipt not disclosed in points history');
assert.deepEqual(await visibleIds('transactions','id=eq.'+txId,A.token),[txId],'Manager retains receipt access');
expect(await submit({}),403,'Old branch replay denied after reassignment');
expect(await resolve('status'),403,'Old branch status denied after reassignment');
expect(await resolve('close'),403,'Old branch close denied after reassignment');
for(const [route,body] of loyalty)expect(await staffCall(route,body),403,'Reassigned cashier cannot replay '+route);
expect(await staffCall('cancel-redemption',cancel),404,'Former branch redemption not visible for cancellation');
// Matching the original printed number in a new request must not bypass the assignment.
const applyReceipt=(pair,ref)=>staffCall(pair[0],{...pair[1],request_id:randomUUID(),reference_number:ref});
for(const action of loyalty.slice(1)){
 expect(await applyReceipt(action,'qa-cashier-٠۰۱'),403,'No loyalty action for old branch invoice '+action[0]);
 expect(await submit({branch_id:other,request_id:randomUUID(),reference_number:action[1].reference_number}),403,
  'A later invoice must respect an earlier assigned '+action[0]);
}
expect(await applyReceipt(loyalty[1],loyalty[2][1].reference_number),403,'No stamp for a spend at former branch');
expect(await applyReceipt(loyalty[2],loyalty[1][1].reference_number),403,'No spend for a stamp at former branch');
check(auditBalances()===snapshot,'Reassignment preserves every balance');
assign(branch);
ok(await edge('store-branches',{...branchData,branch_id:branch,is_active:false}),'Deactivate assigned branch');
assert.deepEqual(await directory(),[],'No fallback branch');
expect(await saveDraft(),403,'Inactive branch cannot receive new drafts');
assert.deepEqual(await visibleSale(),[],'Inactive branch receipt hidden');
expect(await submit({}),403,'Inactive branch replay denied');
expect(await resolve('status'),403,'Inactive branch status denied');
const unknownRequest=randomUUID();
const unknown=action=>staffCall('resolve-pending-sale',{store_id:alpha,request_id:unknownRequest,action});
expect(await unknown('status'),403,'Inactive branch cannot inspect a missing request');
expect(await unknown('close'),403,'Inactive branch cannot close an unrecorded request');
expect(await submit({request_id:unknownRequest,reference_number:'QA-INACTIVE-FRESH'}),403,'Inactive assignment cannot submit a fresh sale');
for(const [route,body] of [
 ['cashier-get-customer',cardLookup],['membership-tiers',{...common,action:'customer'}],
 ['stamp-loyalty',{...common,action:'state'}],['cashback-loyalty',{...common,action:'state'}],
 ['cancel-redemption',cancel],...loyalty
])expect(await staffCall(route,body),403,'Inactive assignment blocks '+route);
for(const [route,body] of loyalty){
 const fresh={...body,request_id:randomUUID(),reference_number:'QA-BLOCKED-'+route};
 expect(await staffCall(route,fresh),403,'Inactive assignment blocks new '+route);
}
check(auditBalances()===snapshot,'No balance changes under inactive assignment');
ok(await edge('cashier-get-customer',cardLookup),'Owner retains scan while cashier branch inactive');
ok(await edge('store-branches',{...branchData,branch_id:branch,is_active:true}),'Restore assigned branch');
check(ok(await unknown('status'),'Inspect missing request after restore').state==='not_found','Unauthorized close left no tombstone or sale');
check(ok(await submit({}),'Authorized again').transaction_id===receipt.transaction_id,'Original receipt restored');
check(sql("SELECT count(*) FROM public.transactions WHERE store_id='"+alpha+"' AND reference_number='QA-CASHIER-001'")==='1','Only one cashier invoice');
for(const [route,body] of loyalty){
 const retries=await Promise.all([staffCall(route,body),staffCall(route,body)]);
 for(const retry of retries)check(ok(retry,'Restored retry '+route).replayed===true,'Confirmed prior '+route);
}
check(auditBalances()===snapshot,'Restored retries never double debit or credit');
const refund=ok(await staffCall('cancel-redemption',cancel),'Cashier can cancel own redemption after restoration');
check(refund.points_refunded===2&&refund.new_balance===events[0].new_balance+2,'Refund exactly the original points');
expect(await staffCall('cancel-redemption',cancel),409,'Duplicate cancellation cannot credit twice');
const restored=ok(await staffCall('cashier-get-customer',cardLookup),'Scan restored');
check(restored.card.points_balance===refund.new_balance,'Scan reflects a single refund');
for(const action of loyalty.slice(1)){
 const linked=ok(await applyReceipt(action,'qa-cashier-٠۰۱'),'Explicit same-customer same-branch '+action[0]);
 check(linked.replayed===false,'Separate loyalty action succeeds once');
}
expect(await edge('cancel-sale-transaction',{store_id:alpha,transaction_id:txId,reason:'QA linked receipt check'}),409,
 'A linked stamp and credit spend still require reconciliation');
check(sql("SELECT status FROM public.transactions WHERE id="+qid(txId))==='completed','Linked sale preserved');
console.log('PASS POS ACCESS: restricted directory, inactive assignment, branch-bound retries, balances and cancellation');
console.log('PASS CASHIER BRANCH: real local identity, reassignment, replay and status permissions');
console.log('PASS ADVANCED LOCAL LEDGER: '+checks+' checks; two real local Auth owners, branch scope, cashback, VIP, retries, cancellation and spent-credit protection. No production data.');

// Trusted source is simulated by an administrator in the disposable database only.
sql(`UPDATE public.stores SET require_verified_receipts=true WHERE id IN ('${alpha}','${beta}')`);
const issue=(id,store=alpha)=>sql(`SELECT velora_private.issue_paid_receipt('${store}','${id}',45)`);
const issued=issue('POS-100'),cancelled=issue('POS-101');
check(/^VL-[A-F0-9]{32}$/.test(issued)&&issue('pos-100')===issued,'Stable POS issuance');
const foreignIssued=issue('POS-100',beta);
check(foreignIssued!==issued,'Same display number at other merchant is independent');
check(issue('POS-١٠٠')===issued&&issue('POS-۱۰۰')===issued,'Arabic and Persian source digits reuse issuance');
const voidSource=(id,store=alpha,total=45)=>{
 check(typeof id==='string'&&/^POS-[A-Za-z0-9٠-٩۰-۹-]+$/.test(id),'valid synthetic POS source ID');
 check(typeof total==='number'&&Number.isFinite(total),'valid synthetic POS total');
 return JSON.parse(sql("SELECT velora_private.void_paid_receipt("+qid(store)+",'"+id+"',"+total+")"));
};
const firstVoid=voidSource('POS-101');
const againVoid=voidSource('pos-101'.toUpperCase());
check(firstVoid.success&&firstVoid.verification_code===cancelled&&firstVoid.replayed===false,'Trusted source void before claim');
check(firstVoid.requires_reconciliation===false&&firstVoid.pending_sale===false&&firstVoid.linked_stamp===false&&firstVoid.linked_credit_spend===false,'Unclaimed void has nothing to reconcile');
check(againVoid.replayed===true&&againVoid.voided_at===firstVoid.voided_at,'Repeated source void preserves original timestamp');
assert.throws(()=>voidSource('POS-101',beta),/Command failed/,'Different merchant cannot void source receipt');
assert.throws(()=>voidSource('POS-101',alpha,46),/Command failed/,'Changed total cannot void source receipt');
assert.throws(()=>issue('POS-101'),/Command failed/,'Voided source cannot issue a new code');
check(sql("SELECT has_table_privilege('authenticated','velora_private.issued_receipts','INSERT') OR has_table_privilege('anon','velora_private.issued_receipts','SELECT')")==='f','Private receipt register');
async function testMember(slug,phone){
 const r=expect(await post('/functions/v1/register-customer',{store_slug:slug,full_name:'Receipt QA',phone},anon),201,'Receipt test enrollment');
 return expect(await post('/functions/v1/get-customer-card',{public_token:r.public_token},anon),200,'Receipt test card').card.customer_id;
}
const otherMember=await testMember('qa-advanced-alpha','01099008331');
const foreignMember=await testMember('qa-advanced-beta','01099008332');
const saleWith=(ref,amount=45,member=customer,store=alpha)=>edge('record-sale-transaction',{
 store_id:store,customer_id:member,amount,reference_number:ref,request_id:randomUUID(),branch_id:store===alpha?branch:null
},store===alpha?A.token:B.token);
const earnWith=(ref,member=customer,store=alpha)=>edge('stamp-loyalty',{store_id:store,customer_id:member,action:'earn',
 reference_number:ref,request_id:randomUUID()},store===alpha?A.token:B.token);
ok(await edge('stamp-loyalty',{store_id:beta,action:'mode',mode:'hybrid',stamps_required:2,reward_name:'QA Gift'},B.token),'Enable beta stamps');
const beforeRejected=auditBalances();
expect(await saleWith('POS-100'),400,'Display number alone rejected');
expect(await saleWith(issued,46),400,'Edited amount rejected');
expect(await saleWith(cancelled),400,'Voided invoice rejected');
expect(await earnWith(cancelled),400,'Voided stamp rejected');
expect(await earnWith('POS-100'),400,'No manually invented stamp');
expect(await saleWith(issued,45,foreignMember,beta),400,'Foreign merchant cannot use invoice even first');
expect(await earnWith(issued,foreignMember,beta),400,'Foreign merchant cannot stamp receipt');
const spendWith=ref=>edge('cashback-loyalty',{store_id:alpha,customer_id:customer,action:'spend',amount:1,reference_number:ref,request_id:randomUUID()});
for(const badRef of [foreignIssued,cancelled]){
 const result=expect(await spendWith(badRef),400,'Foreign or voided verification code cannot finance a credit spend');
 check(result.error.includes('تعذر التحقق من الفاتورة'),'Credit spend rejected specifically by the receipt guard');
}
assert.equal(auditBalances(),beforeRejected,'Rejected receipts preserve balances');
ok(await saleWith(issued.toLowerCase()),'Verified receipt accepted');
expect(await saleWith(issued),409,'Same sale cannot be credited twice');
expect(await earnWith(issued,otherMember),403,'Sale cannot finance a different member stamp');
ok(await earnWith(issued),'Same member may explicitly earn one stamp in hybrid mode');
expect(await earnWith(issued),409,'No second stamp');
check(sql("SELECT points_balance FROM public.customers WHERE id="+qid(foreignMember))==='0','Other brand stayed at zero');
const raceCode=issue('POS-CONCURRENT');
const race=await Promise.all([saleWith(raceCode,45,customer),saleWith(raceCode,45,otherMember)]);
check(race.filter(r=>[200,201].includes(r.status)).length===1,'Concurrent verified receipt has exactly one successful claim');
check(race.filter(r=>[403,409].includes(r.status)).length===1,'Concurrent other member is rejected');
check(sql("SELECT count(*) FROM public.transactions WHERE store_id="+qid(alpha)+" AND reference_number="+qreceipt(raceCode))==='1','Exactly one transaction for concurrent verified receipt');
// A trusted source void blocks further earning. Existing sale reversal remains explicit
// and auditable; never silently undo spent points or linked stamp/credit events.
const refundCode=issue('POS-REFUND');
const beforeRefund=auditBalances();
ok(await saleWith(refundCode),'Verified sale before source void');
const refundTx=sql("SELECT id FROM public.transactions WHERE store_id="+qid(alpha)+" AND reference_number="+qreceipt(refundCode));
const beforeUnvoidedCancel=auditBalances();
const prematureCancel=await edge('cancel-sale-transaction',{store_id:alpha,transaction_id:refundTx,reason:'QA premature manager cancellation'});
check([400,409].includes(prematureCancel.status),'Manager cannot cancel a still-paid trusted receipt');
check(auditBalances()===beforeUnvoidedCancel,'Premature cancellation leaves every balance unchanged');
check(sql("SELECT status FROM public.transactions WHERE id="+qid(refundTx))==='completed','Paid sale remains completed until source void');
const creditedVoid=voidSource('POS-REFUND');
check(creditedVoid.verification_code===refundCode&&creditedVoid.replayed===false,'Trusted POS void after credit');
check(creditedVoid.requires_reconciliation===true&&creditedVoid.pending_sale===true&&creditedVoid.linked_stamp===false,'Credited receipt reports outstanding sale without customer data');
check(voidSource('POS-REFUND').replayed===true,'Credited source void is idempotent');
expect(await earnWith(refundCode),400,'Source void blocks later stamp on paid sale');
const verifiedRefundRequest={store_id:alpha,transaction_id:refundTx,reason:'QA trusted source void'};
ok(await edge('cancel-sale-transaction',verifiedRefundRequest),'Manager reverses unlinked verified sale');
check(auditBalances()===beforeRefund,'Verified cancellation restores original balances');
ok(await edge('cancel-sale-transaction',verifiedRefundRequest),'Verified cancellation replay');
check(auditBalances()===beforeRefund,'Verified cancellation replay cannot reverse twice');
check(sql("SELECT status FROM public.transactions WHERE id="+qid(refundTx))==='cancelled','Verified sale remains cancelled');
expect(await earnWith(refundCode),400,'Cancelled receipt cannot earn again');
const reconciledVoid=voidSource('POS-REFUND');
check(reconciledVoid.replayed===true&&reconciledVoid.voided_at===creditedVoid.voided_at&&reconciledVoid.requires_reconciliation===false,'Reconciled sale is no longer outstanding');
const linkedVoid=voidSource('POS-100');
check(linkedVoid.requires_reconciliation===true&&linkedVoid.pending_sale===true&&linkedVoid.linked_stamp===true,'Hybrid receipt reports both linked obligations');
console.log('PASS VERIFIED RECEIPTS: scope, voids, amounts, cross-member, concurrent claims, credit scope and explicit cancellation');

// Independent hybrid member: exact balances, concurrent retry and consumed stamps.
const settlementMember=await testMember('qa-advanced-alpha','01099008333');
const settlementCode=issue('POS-LINKED-SETTLEMENT');
// psql outputs an integer fallback as "0" but a settled numeric(14,2)
// ledger as "0.00". Keep exact decimal text for both without rounding.
const settlementBalances=()=>sql(`SELECT c.points_balance,
 (SELECT coalesce(sum(delta),0) FROM velora_private.stamp_events WHERE customer_id=c.id AND store_id=c.store_id),
 (SELECT coalesce(sum(delta),0.00) FROM velora_private.cashback_events WHERE customer_id=c.id AND store_id=c.store_id)
 FROM public.customers c WHERE id=${qid(settlementMember)} AND store_id=${qid(alpha)}`);
const settlementBefore=settlementBalances();
assert.equal(settlementBefore,'0|0|0.00','New member starts with zero points, stamps and cashback');
ok(await saleWith(settlementCode,45,settlementMember),'Linked settlement sale');
ok(await earnWith(settlementCode,settlementMember),'Linked settlement stamp');
ok(await edge('cashback-loyalty',{store_id:alpha,customer_id:settlementMember,action:'spend',amount:1,reference_number:settlementCode,request_id:randomUUID()}),'Linked settlement spend');
const settlementTx=sql("SELECT id FROM public.transactions WHERE store_id="+qid(alpha)+" AND reference_number="+qreceipt(settlementCode));
const settlementReq={store_id:alpha,transaction_id:settlementTx,reason:'QA linked settlement'};
const pendingSettlement=voidSource('POS-LINKED-SETTLEMENT');
check(pendingSettlement.pending_sale&&pendingSettlement.linked_stamp&&pendingSettlement.linked_credit_spend,'All linked actions reported before reversal');
const settlementCredited=settlementBalances();
assert.equal(settlementCredited,'45|1|3.50','45 EGP sale, one stamp and 10% cashback less 1 EGP spend');
expect(await edge('cancel-sale-transaction',settlementReq,B.token),403,'Foreign owner cannot reconcile trusted sale');
check(settlementBalances()===settlementCredited,'Denied settlement preserves balances');
const settlementOut=(await Promise.all([edge('cancel-sale-transaction',settlementReq),edge('cancel-sale-transaction',settlementReq)])).map(r=>ok(r,'Concurrent linked settlement'));
check(settlementOut.filter(r=>r.replayed===false).length===1&&settlementOut.filter(r=>r.replayed===true).length===1,'One cancellation and one replay');
for(const r of settlementOut)check(r.stamps_reversed===1&&Number(r.cashback_refunded)===1,'Replay preserves reversal quantities');
check(settlementBalances()===settlementBefore,'Linked reversal restores original balances');
check(sql("SELECT count(*) FROM velora_private.stamp_events WHERE store_id="+qid(alpha)+" AND reference_number="+qreceipt(settlementCode)+" AND event_type='reverse_earn' AND reverses_event_id IS NOT NULL")==='1','One audited stamp reversal');
check(sql("SELECT count(*) FROM velora_private.cashback_events WHERE store_id="+qid(alpha)+" AND reference_number="+qreceipt(settlementCode)+" AND kind='reverse_spend' AND reverses_event_id IS NOT NULL")==='1','One audited spend refund');
check(voidSource('POS-LINKED-SETTLEMENT').requires_reconciliation===false,'No remaining linked awards');
const consumedCode=issue('POS-CONSUMED-STAMP');
ok(await saleWith(consumedCode,45,settlementMember),'Sale for consumed stamp test');
ok(await earnWith(consumedCode,settlementMember),'First stamp');
ok(await earnWith(issue('POS-SECOND-STAMP'),settlementMember),'Second stamp');
ok(await edge('stamp-loyalty',{store_id:alpha,customer_id:settlementMember,action:'redeem',request_id:randomUUID()}),'Consume stamps');
const consumedTx=sql("SELECT id FROM public.transactions WHERE store_id="+qid(alpha)+" AND reference_number="+qreceipt(consumedCode));
voidSource('POS-CONSUMED-STAMP');
const consumedBefore=settlementBalances();
expect(await edge('cancel-sale-transaction',{store_id:alpha,transaction_id:consumedTx,reason:'QA consumed stamp'}),409,'Consumed stamps block cancellation');
check(settlementBalances()===consumedBefore,'Blocked cancellation preserves balances');
check(sql("SELECT status FROM public.transactions WHERE id="+qid(consumedTx))==='completed','Blocked cancellation preserves status');
check(voidSource('POS-CONSUMED-STAMP').requires_reconciliation===true,'Consumed award remains outstanding');
console.log('PASS VERIFIED LINKED SETTLEMENT: atomic reversal, concurrency, tenant denial and consumed stamp guard');

// A separate, explicit settlement must never bypass the normal sale path.
const settle=(code,token=A.token,extra={})=>edge('cancel-sale-transaction',{
 store_id:alpha,verification_code:code,reason:'QA standalone void',...extra
},token);
expect(await settle(consumedCode),409,'Linked sale cannot use standalone settlement');
expect(await settle(consumedCode,A.token,{transaction_id:consumedTx}),400,'Ambiguous settlement rejected');
const consumedStandalone=voidSource('POS-SECOND-STAMP');
expect(await settle(consumedStandalone.verification_code),409,'Consumed standalone stamp cannot go negative');
check(settlementBalances()===consumedBefore,'Consumed stamp denial preserves balances');
for(const [source,stampCount,spendAmount] of [['POS-STAMP-ONLY',1,0],['POS-SPEND-ONLY',0,1],['POS-BOTH',1,1]]){
 const code=issue(source);
 const before=auditBalances();
 if(stampCount)ok(await earnWith(code),'Standalone stamp');
 if(spendAmount)ok(await spendWith(code),'Standalone spend');
 const claimed=auditBalances();
 check(claimed!==before,'Standalone activity recorded');
 expect(await settle(code),404,'No reversal before trusted void');
 const pending=voidSource(source);
 check(!pending.pending_sale&&pending.requires_reconciliation,'Outstanding standalone activity');
 expect(await settle(code,B.token),403,'Foreign owner denied');
 expect(await settle(code,cashier.token),403,'Cashier denied');
 expect(await settle(code,B.token,{store_id:beta}),404,'No receipt disclosure across stores');
 check(auditBalances()===claimed,'Denied attempts preserve activity');
 const results=(await Promise.all([settle(code.toLowerCase()),settle(code)])).map(r=>ok(r,'Standalone reconciliation'));
 assert.deepEqual(results.map(r=>r.replayed).sort(),[false,true]);
 for(const result of results)check(result.stamps_reversed===stampCount&&result.cashback_refunded===spendAmount,'Exact standalone refund on replay');
 check(auditBalances()===before,'Standalone balances restored exactly');
 check(!voidSource(source).requires_reconciliation,'Standalone obligations settled');
}
const reportDate=new Date().toISOString().slice(0,10);
const reversalReport=ok(await edge('store-analytics',{store_id:alpha,from_date:new Date(Date.now()-86400000).toISOString().slice(0,10),to_date:reportDate,timezone:'UTC'}),'Stamp reversal reporting');
check(reversalReport.store_wide.stamps.reversed===3,'One linked and two standalone stamp reversals');
console.log('PASS STANDALONE RECONCILIATION: explicit source void, tenant and role checks, concurrent replay and reporting');
