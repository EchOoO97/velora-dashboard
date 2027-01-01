// Test-only provider; no real account, customer, API request or balance change.
(() => {
 const mode=new URLSearchParams(location.search).get('case')||'overview';
 const qa=window.__storeQA={mode,calls:[],errors:[],hold:null,pause:null,failWrite:false,reportFailure:false,failWalletRefresh:false,verified:true,blobs:[],prints:0,loyaltyMode:['loyalty-stamps','wallet-designer-stamps','designer-min'].includes(mode)?'stamps':['loyalty-hybrid','designer-hybrid'].includes(mode)?'hybrid':'points'};
 addEventListener('error',e=>qa.errors.push(e.message));addEventListener('unhandledrejection',e=>qa.errors.push(String(e.reason?.message||e.reason)));
 window.confirm=()=>true;window.alert=text=>qa.errors.push('Unexpected alert: '+text);
 const person={id:'qa-owner',email:'owner@example.invalid'};let sessionUser=person,listener;
 qa.emit=(event,user)=>{if(event==='SIGNED_OUT')sessionUser=null;listener?.(event,user?{user}:null)};
 async function pause(key){if(qa.pause!==key)return;qa.pause=null;await new Promise(resolve=>{qa.hold=()=>{qa.hold=null;resolve()}})}
 const stores=[{id:'store-a',slug:'alpha',name:'Alpha Cafe',status:'active'},{id:'store-b',slug:'beta',name:'Beta Studio',status:'active'}];
 const members=stores.map(s=>({store_id:s.id,user_id:person.id,status:'active',role:mode==='cashier'?'cashier':mode==='admin'?'admin':'owner'}));
 const branches=[{id:'branch-a',store_id:'store-a',name:'Alpha branch',is_active:true}];
 class Query{
  constructor(table){this.table=table;this.filters=[]}
  range(start,end){this.start=start;this.end=end;return this}
  ilike(key,pattern){
   const term=pattern.slice(1,-1).replace(/\\([%_*\\])/g,'$1').toLowerCase();
   this.filters.push(r=>r[key].toLowerCase().includes(term));return this
  }
  insert(row){this.create=row;return this}
  select(){return this}order(){return this}limit(){return this}eq(key,value){this.filters.push(r=>r[key]===value);return this}in(key,values){this.filters.push(r=>values.includes(r[key]));return this}
  async run(){qa.calls.push({table:this.table});await pause(this.table);if(this.table==='notification_drafts'){
    if(this.create){
     qa.drafts.unshift(structuredClone(this.create));
     return {data:[structuredClone(this.create)],error:null};
    }
    if(qa.failDraftRead)return {data:null,error:{message:'unavailable'}};
    const matches=(qa.drafts||[]).filter(r=>this.filters.every(f=>f(r)));
    return {data:structuredClone(matches.slice(this.start,this.end+1)),count:matches.length,error:null};
   }
   const rows=({store_members:members,stores,store_branches:branches,store_cashier_branches:[]})[this.table];if(!rows)throw Error('Unexpected table '+this.table);return {data:structuredClone(rows.filter(r=>this.filters.every(f=>f(r)))),error:null}}
  then(ok,bad){return this.run().then(ok,bad)}async maybeSingle(){const r=await this.run();return {...r,data:r.data[0]||null}}
 }
 const summary={sales:300,transactions:2,average_invoice:150,points_earned:600,purchasing_customers:1};
 const api=async(name,{body})=>{
  qa.calls.push({name,body:structuredClone(body)});await pause(name);
  if(name==='create-reward')return qa.failWrite?{error:{message:'Rejected fixture write'}}:{data:{success:true}};
  if(name==='card-branding')return {data:{success:true,branding:{program_title:'QA Club',logo_url:'',cover_url:'',background_color:'#F3E7DF',text_color:'#30211F',accent_color:'#BD8653',reward_text:'مكافأة خاصة',layout:'cover',points_value_egp_per_point:'0.10'},default_logo:''}};
  if(name==='get-loyalty-settings')return {data:{success:true,active_program:qa.loyaltyMode==='stamps'?null:{id:'qa-program',name:'QA Points',currency:'EGP',points_per_currency:2}}};
  if(mode==='loyalty-reconciliation'){
   const event={reference_number:'VL-'+'A'.repeat(32),created_at:'2026-12-01T10:00:00Z',customer_name:'QA'};
   if(name==='list-transactions')return {data:{success:true,transactions:[{...event,id:'qa-sale',amount:100,points_earned:20,status:qa.cancelled?'cancelled':'completed'}]}};
   if(name==='cancel-sale-transaction'){
    if(body.transaction_id)qa.cancelled=true;
    return {data:{success:true,points_reversed:body.transaction_id?20:0,cashback_reversed:body.transaction_id?5:0,stamps_reversed:1,cashback_refunded:2.5,replayed:!!qa.replay}};
   }
   if(name==='stamp-loyalty'&&body.action==='history')return {data:{success:true,events:[{...event,event_type:'reverse_earn',delta:-1}]}};
   if(name==='cashback-loyalty'&&body.action==='state')return {data:{success:true,enabled:true,rate:5}};
   if(name==='cashback-loyalty'&&body.action==='history')return {data:{success:true,events:[{...event,kind:'reverse_spend',delta:2.5}]}};
  }
  if(name==='stamp-loyalty'){
   if(body.action==='mode'){qa.loyaltyMode=body.mode;return {data:{success:true,mode:body.mode}};}
   if(body.action==='state')return {data:{success:true,enabled:qa.loyaltyMode!=='points',points_enabled:qa.loyaltyMode!=='stamps',stamps_required:qa.mode==='designer-min'?2:qa.mode==='designer-hybrid'?100:8,reward_name:'حلاقة مجانية'}};
  }
  if(name==='update-loyalty-settings')return {data:{success:true}};
  if(name==='store-launch-readiness')return {data:{success:true,mode:qa.mode.slice(7),activity:qa.mode==='launch-points'?undefined:{web_card:true,stamp_earned:true,stamps_redeemed:false,points_redeemed:false},program_ready:true,branding_saved:false,has_logo:false,active_rewards:qa.mode==='launch-stamps'?0:1,staff:1,branches:0,customers:1,completed_sales:0}};
  if(name==='get-store-overview')return {data:{success:true,customers_total:body.store_id==='store-a'?11:22,customers_active:1,completed_transactions:2,total_sales:300,points_earned_from_sales:600,customers_points_balance:400}};
  if(mode==='customer-activity'){
   const members=['first','second'].map(id=>({id,full_name:id+' member',status:'active',phone:'01000000000'}));
   const row={customer_id:body.customer_id,store_id:body.store_id,created_at:'2026-12-01T10:00:00Z',status:'completed'};
   if(name==='list-customers')return {data:{success:true,customers:members}};
   if(name==='get-customer-details')return {data:{success:true,customer:members.find(c=>c.id===body.customer_id),
    transactions:[{...row,reference_number:'VL-'+'B'.repeat(32),points_earned:5,amount:10}],
    points_history:[{...row,points_change:-4,reason:'reviewed debit'}]}};
   if(name==='membership-tiers'||name==='cashback-loyalty')return {data:{success:true}};
   if(name==='list-redemptions')return {data:{success:true,total:qa.empty?0:21,redemptions:qa.empty?[]:[{...row,customer_id:qa.foreign?'first':body.customer_id,points_spent:body.page===1?40:80}]}};
  }
  if(name==='list-customers')return {data:{success:true,customers:[{id:'member-a',full_name:body.store_id==='store-a'?'Alpha Member':'Beta Member',phone:'01000000000',points_balance:50,status:'active'}],pagination:{page:1,total:1,total_pages:1}}};
  if(name==='list-rewards')return {data:{success:true,rewards:[]}};
  if(name==='list-wallet-cards')return qa.failWalletRefresh?{error:{message:'Fixture wallet list unavailable'}}:{data:{success:true,page:1,page_size:20,total:1,wallet_cards:[{id:'qa-card',serial_number:'QA-001',wallet_type:'web',status:qa.mode==='wallet-disable'?'disabled':'active',created_at:'2026-12-01T10:00:00Z'}]}};
  if(name==='get-wallet-card-details')return {data:{success:true,wallet_card:{id:'qa-card',card_version:1,serial_number:'QA-001',wallet_type:'web',status:'active',customer_id:'qa-member',customers:{full_name:'Fixture Member',points_balance:300}}}};
  if(name==='manage-web-card')return {data:body.action==='reissue'?{success:true,status:'active',public_token:'a'.repeat(32)}:{success:true,status:'disabled'}};
  if(name==='store-analytics'){
   if(body.action==='return_visit')return {data:{success:true,interval_days:body.interval_days,due:4,recent:5,no_visit:2,returning:3}};
   if(qa.reportFailure)return {error:{message:'Report unavailable'}};
   return {data:{success:true,summary,previous:{...summary,sales:150},from:body.from_date,to:body.to_date,timezone:body.timezone,branch_id:body.branch_id,currency:'EGP',repeat_customers:1,cancelled_transactions:0,daily:[{day:body.from_date,transactions:1,sales:100,points:200},{day:body.to_date,transactions:1,sales:200,points:400}],store_wide:{new_customers:1,active_customers:11,redemptions:{completed:0,cancelled:0,points_spent:0},stamps:{earned:5,reversed:2,redeemed:0}}}};
  }
  throw Error('Unexpected function '+name);
 };
 const client={from:table=>new Query(table),functions:{invoke:api},storage:{from:bucket=>({
  upload:async(objectPath,blob,options)=>{qa.uploads??=[];qa.uploads.push({bucket,objectPath,blob,options});await pause('brand-upload');return qa.failUpload?{error:{message:'Rejected fixture upload'}}:{error:null}},
  getPublicUrl:objectPath=>({data:{publicUrl:'https://qa.invalid/assets/'+objectPath}})
 })},auth:{
  getSession:async()=>({data:{session:sessionUser?{user:sessionUser}:null}}),
  getUser:async()=>{qa.calls.push({auth:'getUser'});return qa.verified&&mode!=='expired'?{data:{user:sessionUser}}:{error:{message:'Expired'},data:{user:null}}},
  signInWithPassword:async()=>{sessionUser=person;return {data:{user:person}}},
  onAuthStateChange:fn=>{listener=fn;return {data:{subscription:{unsubscribe(){}}}}},
  signOut:async options=>{qa.calls.push({auth:'signOut',options});await pause('signOut');if(mode==='signout-error')return {error:{message:'Offline'}};sessionUser=null;listener?.('SIGNED_OUT',null);return {error:null}}
 }};
 if(mode!=='sdk-missing')window.supabase={createClient:()=>client};
 const originalObjectURL=URL.createObjectURL.bind(URL);URL.createObjectURL=blob=>{qa.blobs.push(blob);return originalObjectURL(blob)};
 document.addEventListener('click',e=>{const link=e.target.closest?.('a[download]');if(link)e.preventDefault()},true);
 window.print=()=>{qa.prints++};
})();
