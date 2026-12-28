import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Execute the exact deployment handler with mock data access, not a rewritten handler.
const source=readFileSync(new URL('../supabase/functions/get-customer-card/index.ts',import.meta.url),'utf8');
assert.equal((source.match(/^import .*$/gm)||[]).length,1);
const code=source.replace(/^import .*\n/m,'').replace('data: unknown','data');
const token='a'.repeat(32);
function fixture({missing=null,failure=null,optionalError=false,configured=true}={}){
 let handler,clients=0;const queries=[],logs=[];
 const db={from(table){const q={table,filters:[]};queries.push(q);return{
  select(fields){q.fields=fields;return this},eq(key,value){q.filters.push([key,value]);return this},
  async maybeSingle(){
   if(failure===table)return {error:{message:'DO_NOT_LEAK_INTERNAL_DETAIL'}};
   if(missing===table)return {data:null};
   return {data:({wallet_cards:{serial_number:'TEST',wallet_type:'web',status:'active',customer_id:'customer',store_id:'store'},customers:{full_name:'QA Member',points_balance:123,status:'active'},stores:{name:'QA Store',logo_url:null}})[table]};
  },async limit(){return optionalError?{error:{message:'private'}}:{data:[{id:'program'}]}}
 }},async rpc(name,args){queries.push({rpc:name,args});return optionalError?{error:{message:'private'}}:{data:{fixture:name}}}};
 new Function('Deno','createClient','console',code)({serve(fn){handler=fn},env:{get(name){if(!configured)return undefined;return name==='SUPABASE_URL'?'https://test.invalid':JSON.stringify({default:'fake-service-key'})}}},()=>{clients++;return db},{error:m=>logs.push(m)});
 return {handler,queries,logs,get clients(){return clients}};
}
function req(body,options={}){return new Request('https://example.invalid/card',{method:'POST',body,...options})}
for(const [label,body] of [['empty',''],['invalid-json','{'],['null','null'],['array','[]'],['primitive','"text"'],['no-token','{}'],['object-token','{"public_token":{}}'],['number-token','{"public_token":12}'],['short-token','{"public_token":"aaaa"}']]){
 test('card request rejects '+label+' before data access',async()=>{const f=fixture();const r=await f.handler(req(body));assert.equal(r.status,400);assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(f.clients,0);assert.equal(f.queries.length,0);assert.equal((await r.json()).success,undefined)})
}
test('byte limit rejects actual oversized body without trusting Content-Length',async()=>{const f=fixture();const r=await f.handler(req(JSON.stringify({pad:'\u0627'.repeat(1500)})));assert.equal(r.status,413);assert.equal(f.clients,0)});
test('declared oversized body is rejected early',async()=>{const f=fixture();const r=await f.handler(req('{}',{headers:{'Content-Length':'2049'}}));assert.equal(r.status,413);assert.equal(f.clients,0)});
test('stream crossing byte limit is cancelled',async()=>{const f=fixture();let cancelled=false;const body=new ReadableStream({start(c){c.enqueue(new Uint8Array(1024));c.enqueue(new Uint8Array(1025))},cancel(){cancelled=true}});const r=await f.handler(req(body,{duplex:'half'}));assert.equal(r.status,413);assert.ok(cancelled);assert.equal(f.clients,0)});
test('invalid UTF-8 is a client error',async()=>{const f=fixture();const r=await f.handler(req(new Uint8Array([255])));assert.equal(r.status,400);assert.equal(f.clients,0)});
test('GET is rejected and preflight stays compatible',async()=>{const f=fixture();assert.equal((await f.handler(new Request('https://example.invalid',{method:'GET'}))).status,405);const r=await f.handler(new Request('https://example.invalid',{method:'OPTIONS'}));assert.equal(r.status,200);assert.equal(r.headers.get('access-control-allow-origin'),'*');assert.equal(f.clients,0)});
test('valid request retains response and tenant-scoped active filters',async()=>{const f=fixture();const r=await f.handler(req(JSON.stringify({public_token:' '+token.toUpperCase()+' '})));const d=await r.json();assert.equal(r.status,200);assert.equal(d.success,true);assert.equal(d.card.points_balance,123);assert.equal(d.card.points_enabled,true);for(const [t,k,v] of [['wallet_cards','public_token',token],['wallet_cards','wallet_type','web'],['customers','store_id','store'],['stores','id','store']])assert.ok(f.queries.find(q=>q.table===t).filters.some(x=>x[0]===k&&x[1]===v));for(const t of ['wallet_cards','customers','stores'])assert.ok(f.queries.find(q=>q.table===t).filters.some(x=>x[0]==='status'&&x[1]==='active'));assert.equal(f.queries.filter(q=>q.rpc).length,5);assert.ok(!Object.hasOwn(d.card,'public_token'))});
for(const table of ['wallet_cards','customers','stores'])test('unavailable '+table+' returns no card',async()=>{const f=fixture({missing:table});const r=await f.handler(req(JSON.stringify({public_token:token})));assert.equal(r.status,404);assert.equal((await r.json()).card,undefined)});
test('data failure never leaks underlying error',async()=>{const f=fixture({failure:'wallet_cards'});const r=await f.handler(req(JSON.stringify({public_token:token})));assert.equal(r.status,500);assert.ok(!(await r.text()).includes('DO_NOT_LEAK'));assert.ok(!f.logs.join('').includes(token))});
test('optional program failures preserve established response semantics',async()=>{const f=fixture({optionalError:true});const r=await f.handler(req(JSON.stringify({public_token:token})));const {card}=await r.json();assert.equal(r.status,200);for(const key of ['cashback','referral','tier','points_enabled','stamps','branding'])assert.equal(card[key],null)});
test('invalid input does not depend on configured secrets',async()=>{const f=fixture({configured:false});assert.equal((await f.handler(req('null'))).status,400);assert.equal((await f.handler(req(JSON.stringify({public_token:token})))).status,500);assert.equal(f.clients,0)});
