// SECURITY DEFINER compatibility RPC test on disposable local Supabase REST.
// No hosted project access; all identities and customers are fake.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {localStatus} from './write_local_edge_env.mjs';
const {api,anon,service}=localStatus();
if(api!=='http://127.0.0.1:54321')throw Error('Non-local API');
const A='99999999-9999-4999-8999-999999999991',B='99999999-9999-4999-8999-999999999992';
const ca='99999999-9999-4999-8999-999999999993',cb='99999999-9999-4999-8999-999999999994';
let passed=0;
function check(ok,why){assert.ok(ok,why);passed++}
async function post(route,body,key,token){
 const url=api+route,headers={apikey:key,'Content-Type':'application/json',Accept:'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 const response=await fetch(url,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(30000)});
 assert.equal(response.url,url);
 let data;try{data=await response.json()}catch{data={error:'Non-JSON response'}}
 return {status:response.status,data};
}
function sql(q){return execFileSync('docker',['exec','-i','supabase_db_velora-portable-local','psql','-U','postgres','-d','postgres','-X','-v','ON_ERROR_STOP=1','-At'],
 {input:q,encoding:'utf8',timeout:15000,stdio:['pipe','pipe','pipe']}).trim()}
const email='velora-secdef-'+randomUUID()+'@example.invalid',password=randomBytes(28).toString('hex');
const user=await post('/auth/v1/admin/users',{email,password,email_confirm:true},service,service);
check([200,201].includes(user.status),'Local test Auth created');
const uid=user.data.id||user.data.user?.id;
check(/^[0-9a-f-]{36}$/.test(uid),'Test identity UUID');
const login=await post('/auth/v1/token?grant_type=password',{email,password},anon);
check(login.status===200,'Local identity signed in');
const token=login.data.access_token;
sql("INSERT INTO public.profiles(id,platform_role) VALUES ('"+uid+"','user') ON CONFLICT(id) DO NOTHING;\n"
 +"INSERT INTO public.stores(id,name,slug,status) VALUES ('"+A+"','Definer Own Store','qa-definer-own','active'),('"+B+"','Definer Foreign Store','qa-definer-other','active');\n"
 +"INSERT INTO public.store_members(store_id,user_id,role,status) VALUES ('"+A+"','"+uid+"','owner','active');\n"
 +"INSERT INTO public.loyalty_programs(store_id,name,points_per_currency,currency) VALUES ('"+A+"','QA Points Own',1,'EGP'),('"+B+"','QA Points Other',1,'EGP');\n"
 +"INSERT INTO public.customers(id,store_id,full_name,phone,status) VALUES ('"+ca+"','"+A+"','QA Own','01099994444','active'),('"+cb+"','"+B+"','QA Other','01099994445','active');");
const rpc=(name,args,key=anon,jwt=token)=>post('/rest/v1/rpc/'+name,args,key,jwt);
const ownMember=await rpc('is_store_member',{p_store_id:A});
check(ownMember.status===200&&ownMember.data===true,'Own store member identity predicate true');
const foreignMember=await rpc('is_store_member',{p_store_id:B});
check(foreignMember.status===200&&foreignMember.data===false,'No membership disclosure across tenants');
const ownAdmin=await rpc('is_store_admin',{p_store_id:A});
check(ownAdmin.status===200&&ownAdmin.data===true,'Own admin scope true');
const foreignAdmin=await rpc('is_store_admin',{p_store_id:B});
check(foreignAdmin.status===200&&foreignAdmin.data===false,'Foreign admin scope false');
const superAdmin=await rpc('is_super_admin',{});
check(superAdmin.status===200&&superAdmin.data===false,'Store owner cannot gain platform superadmin role');
const ownSale=await rpc('approve_invoice_and_award_points',
 {p_store_id:A,p_customer_id:ca,p_amount:5,p_invoice_number:'QA-SECDEF-OWN-001'});
check(ownSale.status===200&&ownSale.data?.success===true,'Legacy authorized owner invoice works');
check(sql("SELECT points_balance FROM public.customers WHERE id='"+ca+"'")==='5','Authorized legacy sale earns precisely five points');
const foreignSale=await rpc('record_purchase',
 {p_store_id:B,p_customer_id:cb,p_amount:15,p_reference_number:'QA-SECDEF-FORBIDDEN-001'});
check(foreignSale.status===200&&foreignSale.data?.success===false,'Legacy SECURITY DEFINER denies cross-tenant purchase');
const crossed=await rpc('approve_invoice_and_award_points',
 {p_store_id:A,p_customer_id:cb,p_amount:15,p_invoice_number:'QA-SECDEF-WRONG-CUSTOMER-002'});
check(crossed.status===200&&crossed.data?.success===false,'Legacy SECURITY DEFINER cannot apply foreign customer to own store');
check(sql("SELECT count(*) FROM public.transactions WHERE store_id='"+B+"'")==='0','No foreign sale written');
check(sql("SELECT points_balance FROM public.customers WHERE id='"+cb+"'")==='0','No foreign points awarded');
const anonymous=await rpc('approve_invoice_and_award_points',
 {p_store_id:A,p_customer_id:ca,p_amount:5,p_invoice_number:'QA-SECDEF-ANON-003'},anon,null);
check([401,403,404].includes(anonymous.status),'Anon cannot invoke privileged legacy sale RPC');
const posArgs={p_store_id:A,p_actor_id:uid,p_lock:false};
check([401,403,404].includes((await rpc('require_pos_access',posArgs)).status),'Signed-in browser cannot supply a POS actor');
check([401,403,404].includes((await rpc('require_pos_access',posArgs,anon,null)).status),'Anon cannot query POS assignments');
const privateSale=await rpc('record_sale_transaction',
 {p_store_id:A,p_customer_id:ca,p_amount:5,p_reference_number:'QA-SECDEF-PRIVILEGED-004',p_actor_id:uid});
check([401,403,404].includes(privateSale.status),'Signed-in browser cannot invoke service-only core sale RPC');
check(sql("SELECT count(*) FROM public.transactions WHERE store_id='"+A+"'")==='1','Only allowed sale was recorded');
console.log('PASS LEGACY DEFINER LOCAL SECURITY: '+passed+' assertions, owner/foreign checks, RLS helper identity and no cross-store writes. 0 production access.');
