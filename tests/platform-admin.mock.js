/* Browser-only fixture. Served by tests; never loaded in production. */
(() => {
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const stores=Array.from({length:35},(_,i)=>({id:uid(i+1),name:i===0?'QA Coffee':i===1?'QA Studio':'QA Store '+(i+1),slug:'qa-'+(i+1),status:i===2?'pending':'active',created_at:'2026-12-01T12:00:00Z'}));
const tables={stores,profiles:[{id:uid(900),platform_role:'super_admin'}],subscriptions:[{id:uid(80),store_id:uid(1),status:'active',agreed_price:750,agreed_currency:'EGP',billing_period:'monthly',starts_at:'2026-12-01T17:36:22.000Z',ends_at:'2027-01-10T09:24:00.000Z'}],customers:[{id:uid(91),store_id:uid(1),full_name:'QA Member One',points_balance:250,status:'active'},{id:uid(92),store_id:uid(2),full_name:'QA Member Two',points_balance:700,status:'active'}],wallet_cards:[{id:uid(93),store_id:uid(1),serial_number:'QA-WEB-1',wallet_type:'web',status:'active'}],transactions:[{id:uid(94),store_id:uid(1),reference_number:'QA-INVOICE',amount:125,points_earned:250,status:'completed',created_at:'2026-12-01T12:00:00Z'}],rewards:[{id:uid(95),store_id:uid(1),name:'QA Coffee Gift',points_required:100,is_active:true}],loyalty_programs:[{id:uid(96),store_id:uid(1),name:'QA Points',currency:'EGP',points_per_currency:2,is_active:true,created_at:'2026-12-01T12:00:00Z'}]};
const qa=window.__qa={tables,log:[],role:'super_admin',summaryFailure:false,delayTable:null,hold:null,updates:0,rpcs:0,authListener:null};
function Query(name){this.name=name;this.filters=[];this.orders=[];this.start=0;this.end=1000;this.one=false;this.payload=null;this.options={};}
Query.prototype.select=function(columns,options={}){this.columns=columns;this.options=options;return this};
Query.prototype.eq=function(k,v){this.filters.push({type:'eq',k,v});return this};
for(const type of ['gt','lte','in','is'])Query.prototype[type]=function(k,v){this.filters.push({type,k,v});return this};
Query.prototype.ilike=function(k,v){this.filters.push({type:'ilike',k,v});return this};
Query.prototype.limit=function(n){this.end=n-1;return this};
Query.prototype.order=function(k,opts={}){this.orders.push({k,...opts});return this};
Query.prototype.range=function(a,b){this.start=a;this.end=b;return this};
Query.prototype.maybeSingle=Query.prototype.single=function(){this.one=true;return this};
Query.prototype.update=function(payload){this.payload=payload;return this};
Query.prototype.then=function(resolve,reject){return this.execute().then(resolve,reject)};
Query.prototype.execute=async function(){
 qa.log.push({table:this.name,filters:this.filters,range:[this.start,this.end],columns:this.columns,write:!!this.payload});
 if(qa.failCount===this.name&&this.options.head)return {error:{message:'Count unavailable'}};
 if(qa.delayTable===this.name){qa.delayTable=null;await new Promise(r=>qa.hold=r)}
 let rows=(tables[this.name]||[]).filter(row=>this.filters.every(f=>f.type==='in'?f.v.includes(row[f.k]):
 f.type==='is'&&f.k==='subscriptions'?!tables.subscriptions.some(r=>r.store_id===row.id):f.type==='is'?row[f.k]===f.v:f.type==='gt'?Date.parse(row[f.k])>Date.parse(f.v):
 f.type==='lte'?Date.parse(row[f.k])<=Date.parse(f.v):f.type==='eq'?row[f.k]===f.v:String(row[f.k]||'').toLowerCase().includes(f.v.slice(1,-1).replace(/\\([%_\\])/g,'$1').toLowerCase())));
 if(this.payload){qa.updates++;for(const row of rows)Object.assign(row,this.payload)}
 for(const o of [...this.orders].reverse())rows.sort((a,b)=>String(a[o.k]).localeCompare(String(b[o.k]))*(o.ascending===false?-1:1));
 const count=rows.length;rows=rows.slice(this.start,this.end+1).map(r=>({...r,stores:stores.find(s=>s.id===r.store_id)}));
 if(this.name==='profiles')rows=rows.map(r=>({...r,platform_role:qa.role}));
 return {data:this.options.head?null:this.one?rows[0]||null:rows,error:null,count};
};
function summary(){return {success:true,as_of:'2026-12-28T10:00:00Z',from:'2026-11-29',to:'2026-12-28',stores:{total:35,active:34,pending:1,suspended:0},agreements:{current:1,expiring:1,missing:34},customers:2,active_cards:1,invoices_30d:1,new_customers_30d:2,daily:Array.from({length:30},(_,i)=>({day:'2026-12-'+String(i+1).padStart(2,'0'),invoices:i===4?1:0,members:i===4?2:0})),upcoming:[{name:'QA Coffee',slug:'qa-1',ends_at:'2027-01-10T09:24:00Z'}],recent_stores:stores.slice(0,8)}}
const client={from:name=>new Query(name),rpc:async(name,args)=>{qa.log.push({rpc:name,args});qa.rpcs++;if(name==='platform_operational_summary')return qa.summaryFailure?{error:{message:'QA network failure'}}:{data:summary()};if(name==='platform_set_store_agreement'){const r=tables.subscriptions.find(r=>r.store_id===args.p_store_id);Object.assign(r||{}, {agreed_price:args.p_agreed_price,agreed_currency:args.p_currency,billing_period:args.p_billing_period,status:args.p_status,starts_at:args.p_starts_at,ends_at:args.p_ends_at});return {data:{success:true}}}if(name==='platform_create_store')return {data:{success:true}};return {error:{message:'Unexpected RPC '+name}}},functions:{invoke:async()=>({error:{message:'Invitations disabled in test'}})},auth:{getSession:async()=>({data:{session:{user:{id:uid(900)}}}}),signInWithPassword:async()=>({data:{user:{id:uid(900)}}}),signOut:async()=>{qa.authListener?.('SIGNED_OUT');return {error:null}},onAuthStateChange:fn=>{qa.authListener=fn;return {data:{subscription:{unsubscribe(){}}}}}}};
window.supabase={createClient:()=>client};
})();
