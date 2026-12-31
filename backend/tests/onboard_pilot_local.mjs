// Disposable Supabase only. Bootstrap the two Auth identities, never a store,
// branch, staff membership, loyalty program or card directly in SQL.
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';

export async function onboardPilot({api,anon,service,post,sql,uuid}){
 assert.equal(api,'http://127.0.0.1:54321');
 const credentials=()=>({email:'qa-pilot-'+randomUUID()+'@example.invalid',password:'Qa1!'+randomBytes(22).toString('hex')});
 async function principal(role){
  const login=credentials();
  const account=await post('/auth/v1/admin/users',{...login,email_confirm:true},service,service);
  assert.ok([200,201].includes(account.status),'Local pilot identity created');
  const id=account.data.id||account.data.user?.id;
  assert.ok(uuid.test(id));
  assert.ok(['super_admin','user'].includes(role));
  sql(`INSERT INTO public.profiles(id,platform_role) VALUES ('${id}','${role}')
   ON CONFLICT(id) DO UPDATE SET platform_role=excluded.platform_role;`);
  const signed=await post('/auth/v1/token?grant_type=password',login,anon);
  assert.ok(signed.status===200&&signed.data.access_token,'Local pilot login');
  return {id,token:signed.data.access_token};
 }
 const platform=await principal('super_admin'),merchant=await principal('user');
 const slug='qa-pilot-store';
 const request={p_name:'QA Pilot Store',p_slug:slug,p_owner_id:merchant.id,p_currency:'EGP',p_points_rate:1};
 const create=who=>post('/rest/v1/rpc/platform_create_store',request,anon,who.token);
 assert.equal((await create(merchant)).status,403,'Ordinary user cannot provision a store');
 const created=await create(platform);
 assert.equal(created.status,200,'Authenticated platform provisioning');
 const store=created.data.store_id;
 assert.ok(uuid.test(store)&&created.data.success&&created.data.status==='pending');
 assert.equal(sql(`SELECT require_verified_receipts FROM public.stores WHERE id='${store}'`),'t','New stores require paid receipts');
 const profile=()=>post('/functions/v1/enrollment-profile',{store_slug:slug},anon);
 assert.equal((await profile()).status,404,'Pending store is not enrollable');
 const activate=async who=>{
  const url=api+'/rest/v1/stores?id=eq.'+store+'&status=eq.pending&select=id,status';
  const response=await fetch(url,{method:'PATCH',redirect:'error',signal:AbortSignal.timeout(15000),
   headers:{apikey:anon,Authorization:'Bearer '+who.token,'Content-Type':'application/json',Prefer:'return=representation'},
   body:JSON.stringify({status:'active'})});
  assert.equal(response.status,200,'Status update request processed');
  return response.json();
 };
 assert.deepEqual(await activate(merchant),[],'Owner cannot self-activate');
 assert.deepEqual(await activate(platform),[{id:store,status:'active'}],'Platform activates once');
 const setup=(name,body)=>post('/functions/v1/'+name,{...body,store_id:store},anon,merchant.token);
 const save=async(name,body)=>{
  const result=await setup(name,body);
  assert.equal(result.status,200,'Owner '+name);
  return result.data;
 };
 await save('stamp-loyalty',{action:'mode',mode:'hybrid',stamps_required:2,reward_name:'QA Tea'});
 await save('card-branding',{action:'save',program_title:'QA Pilot Club',layout:'classic',background_color:'#123D35',
  text_color:'#FFFFFF',accent_color:'#A2B3C4',logo_url:'',cover_url:'',reward_text:'QA Tea'});
 const live=await profile();
 assert.equal(live.status,200);
 assert.equal(live.data.profile.mode,'hybrid');
 assert.equal(live.data.profile.branding.program_title,'QA Pilot Club');
 await save('store-branches',{action:'save',code:'pilot',name:'QA Pilot Branch',address:'Synthetic only',is_active:true});
 const branch=sql(`SELECT id FROM public.store_branches WHERE store_id='${store}' AND code='pilot'`);
 assert.ok(uuid.test(branch));
 const staff=credentials();
 const {employee}=await save('create-employee',{...staff,store_slug:slug,full_name:'QA Pilot Cashier',role:'cashier'});
 assert.ok(uuid.test(employee?.user_id)&&employee.role==='cashier');
 await save('set-cashier-branch',{user_id:employee.user_id,branch_id:branch});
 console.log('PASS pilot: local platform RPC, blocked self-activation, owner program, branding, branch and restricted staff');
 return {store,slug,branch,staff,setup};
}
