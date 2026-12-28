/* Isolated browser fixtures. Never imported by a production page. */
(() => {
 'use strict';
 const scenario=new URLSearchParams(location.search).get('qa-case')||'journey';
 const cases=new Set(['journey','initial-absent-session','initial-expired-session','inactive-memberships','inactive-stores','missing-assigned-branch','inactive-assigned-branch']);
 if(!cases.has(scenario))throw Error('Unknown cashier fixture case');
 const id=n=>String(n).padStart(8,'0')+'-1111-4111-8111-111111111111';
 const storeA=id(1),storeB=id(2),user=id(9),a=id(11),b=id(12),c=id(13),branch=id(21),reward=id(31);
 const tokens={a:'a'.repeat(32),b:'b'.repeat(32),c:'c'.repeat(32)};
 const members=[{user_id:user,store_id:storeA,role:'cashier',status:'active'},{user_id:user,store_id:storeB,role:'cashier',status:'active'}];
 const tables={store_members:members,stores:[{id:storeA,name:'QA Points',slug:'qa-points',status:'active'},{id:storeB,name:'QA Stamps',slug:'qa-stamps',status:'active'}],store_branches:[{id:branch,store_id:storeA,name:'QA Assigned',code:'main',is_active:true}],store_cashier_branches:[{store_id:storeA,user_id:user,branch_id:branch}],loyalty_programs:[{store_id:storeA,currency:'EGP',points_per_currency:2,is_active:true},{store_id:storeB,currency:'EGP',points_per_currency:2,is_active:false}],rewards:[{id:reward,store_id:storeA,name:'QA Reward',points_required:100,is_active:true}]};
 const clients=new Map([[tokens.a,{customer_id:a,store_id:storeA,customer_name:'QA Member One',points_balance:0,serial_number:'QA-001'}],[tokens.b,{customer_id:b,store_id:storeA,customer_name:'QA Member Two',points_balance:0,serial_number:'QA-002'}],[tokens.c,{customer_id:c,store_id:storeB,customer_name:'QA Stamp Member',points_balance:0,serial_number:'QA-003'}]]);
 const sales=new Map(),closed=new Set(),redemptions=new Map(),stampRequests=new Map();
 const qa=window.__cashierQA={scenario,ids:{storeA,storeB,user,a,b,c,branch,reward},tokens,tables,clients,log:[],queries:[],authCalls:[],sales,closed,redemptions,stamps:0,failSale:null,failReward:false,holdCustomer:null,releaseCustomer:null,holdSale:false,releaseSale:null,errors:[]};
 if(scenario==='inactive-memberships')for(const member of members)member.status='inactive';
 if(scenario==='inactive-stores')for(const store of tables.stores)store.status='suspended';
 if(scenario==='missing-assigned-branch')tables.store_branches.length=0;
 if(scenario==='inactive-assigned-branch')tables.store_branches[0].is_active=false;
 if(scenario==='missing-assigned-branch'||scenario==='inactive-assigned-branch'){
  // Another usable branch must never become a fallback for an unavailable assignment.
  tables.store_branches.push({id:id(22),store_id:storeA,name:'QA Other Branch',code:'other',is_active:true});
 }
 const clone=v=>JSON.parse(JSON.stringify(v));
 const ok=data=>({data:{success:true,...data},error:null});
 const failure=(message,code,status=400)=>({data:null,error:{message,context:{status,json:async()=>({error:message,code})}}});
 const customer=id=>[...clients.values()].find(x=>x.customer_id===id);
 class Query {
  constructor(table){this.table=table;this.filters=[];this.one=false;}
  select(){return this;}eq(key,value){this.filters.push(x=>x[key]===value);return this;}
  in(key,values){this.filters.push(x=>values.includes(x[key]));return this;}
  order(){return this;}limit(){return this;}maybeSingle(){this.one=true;return this;}
  then(resolve,reject){return Promise.resolve().then(()=>{qa.queries.push(this.table);if(!Object.hasOwn(tables,this.table))throw Error('Unmocked table '+this.table);const rows=tables[this.table].filter(x=>this.filters.every(f=>f(x)));return {data:clone(this.one?rows[0]||null:rows),error:null}}).then(resolve,reject);}
 }
 async function invoke(name,{body:x}){
  qa.log.push({name,body:clone(x)});
  if(name==='cashier-get-customer'){
   const row=clients.get(x.public_token),response=row&&row.store_id===x.store_id?ok({card:clone(row)}):failure('Card not found','not_found',404);
   if(qa.holdCustomer===x.public_token){qa.holdCustomer=null;await new Promise(r=>qa.releaseCustomer=()=>{qa.releaseCustomer=null;r()});}
   return response;
  }
  if(name==='membership-tiers')return ok({tier:null});
  if(name==='cashback-loyalty'&&x.action==='state')return ok({enabled:false,balance:0,rate:null,currency:'EGP'});
  if(name==='stamp-loyalty'){
   if(x.action==='state')return ok({enabled:x.store_id===storeB,points_enabled:x.store_id!==storeB,balance:qa.stamps,stamps_required:2,reward_name:'QA Coffee'});
   if(stampRequests.has(x.request_id))return ok({...stampRequests.get(x.request_id),replayed:true});
   if(x.store_id!==storeB||x.customer_id!==c)throw Error('Invalid stamp scope');
   if(x.action==='earn')qa.stamps++;
   else if(x.action==='redeem'&&qa.stamps>=2)qa.stamps-=2;
   else return failure('Insufficient stamps','invalid');
   const result={balance:qa.stamps,reward_name:'QA Coffee'};stampRequests.set(x.request_id,result);return ok(result);
  }
  if(name==='record-sale-transaction'){
   if(qa.holdSale){qa.holdSale=false;await new Promise(r=>qa.releaseSale=()=>{qa.releaseSale=null;r()});}
   const mode=qa.failSale;qa.failSale=null;
   if(mode==='before')return failure('Connection lost',undefined,503);
   if(closed.has(x.request_id))return failure('Invoice request closed','invalid');
   const previous=sales.get(x.request_id);
   if(previous)return ok({...previous,replayed:true,new_balance:customer(x.customer_id).points_balance});
   const row=customer(x.customer_id);if(!row||row.store_id!==x.store_id)throw Error('Invalid sale scope');
   if(x.store_id===storeA&&x.branch_id!==branch)throw Error('Assigned branch missing');
   if([...sales.values()].some(r=>r.store_id===x.store_id&&r.reference_number===x.reference_number))return failure('Duplicate invoice','duplicate',409);
   const points=x.store_id===storeB?0:Math.floor(x.amount*2);row.points_balance+=points;
   const result={transaction_id:id(100+sales.size),store_id:x.store_id,customer_id:x.customer_id,status:'completed',reference_number:x.reference_number,amount:x.amount,points_earned:points,new_balance:row.points_balance};sales.set(x.request_id,result);
   return mode==='after'?failure('Response lost after commit',undefined,503):ok({...result,replayed:false});
  }
  if(name==='resolve-pending-sale'){
   const previous=sales.get(x.request_id);if(previous)return ok({...previous,state:'recorded',new_balance:customer(previous.customer_id).points_balance});
   if(x.action==='close')closed.add(x.request_id);
   return ok({state:closed.has(x.request_id)?'closed':'not_found'});
  }
  if(name==='redeem-reward'){
   if(redemptions.has(x.request_id))return ok({...redemptions.get(x.request_id),replayed:true});
   const row=customer(x.customer_id);if(x.store_id!==storeA||x.reward_id!==reward||row?.store_id!==storeA)throw Error('Invalid redemption scope');
   if(row.points_balance<100)return failure('Insufficient points','invalid');
   row.points_balance-=100;const result={redemption_id:id(300+redemptions.size),new_balance:row.points_balance,points_spent:100};redemptions.set(x.request_id,result);
   if(qa.failReward){qa.failReward=false;return failure('Response lost',undefined,503)}return ok(result);
  }
  throw Error('Unmocked function '+name);
 }
 window.supabase={createClient:()=>({auth:{
  getSession:async()=>{
   qa.authCalls.push('getSession');
   if(scenario==='initial-absent-session')return {data:{session:null},error:null};
   if(scenario==='initial-expired-session')return {data:{session:null},error:{message:'Session expired',status:401}};
   return {data:{session:{user:{id:user}}},error:null};
  },
  signOut:async()=>{qa.authCalls.push('signOut');return {error:null}},
  signInWithPassword:async()=>{qa.authCalls.push('signInWithPassword');return {data:{user:{id:user}},error:null}}
 },from:table=>new Query(table),functions:{invoke}})};
 // External integrations are deliberately unavailable. No camera or OCR is exercised.
 window.fetch=async()=>{throw Error('Unexpected external request in cashier fixture')};
 window.confirm=()=>true;
 window.addEventListener('error',e=>qa.errors.push(e.message));
 window.addEventListener('unhandledrejection',e=>qa.errors.push(String(e.reason?.message||e.reason)));
})();
