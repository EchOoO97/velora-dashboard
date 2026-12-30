// Test-only extension of the store provider. No real Auth, API or customer records.
(() => {
 const qa=window.__storeQA,caseName=qa.mode,client=window.supabase.createClient(),original=client.functions.invoke;
 const member='cccccccc-cccc-4ccc-cccc-cccccccccccc',restored='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
 const p=window.__pointsQA={receipts:new Map(),balance:caseName==='large-balance'?9007199254740998n:200n,applied:0,loss:caseName==='lost-response'||caseName==='close-applied'||caseName==='store-switch',reject:caseName==='close-missing',hold:null,malformed:caseName==='malformed',historyFail:false};
 const key='velora-points-request:qa-owner:store-a';p.key=key;
 const record=(id,points)=>({success:true,request_id:id,state:'applied',replayed:false,customer_id:member,points,balance_after:p.balance.toString(),current_balance:p.balance.toString()});
 if(caseName==='restored'){p.receipts.set(restored,record(restored,25));sessionStorage.setItem(key,JSON.stringify({version:1,request_id:restored}))}
 if(caseName==='corrupt-marker')sessionStorage.setItem(key,'invalid');
 if(caseName==='storage-failure'){const originalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===key)throw Error('storage unavailable');return originalSet.call(this,k,v)}}
 client.functions.invoke=async(name,options)=>{
  const b=options.body;
  if(!['search-customers','list-points-history','manage-points-adjustment'].includes(name))return original(name,options);
  qa.calls.push({name,body:structuredClone(b)});
  if(name==='search-customers')return {data:{success:true,customers:[{id:member,full_name:'QA Member',phone:'0000000000',status:'active',points_balance:Number(p.balance)}]}};
  if(name==='list-points-history')return p.historyFail?{error:{message:'sensitive ledger error'}}:{data:{success:true,points_history:[],pagination:{page:1,total:0,total_pages:1}}};
  if((caseName==='double-submit'||caseName==='logout-during')&&b.action==='submit')await new Promise(resolve=>p.hold=resolve);
  let existing=p.receipts.get(b.request_id);
  if(b.action==='status')return {data:existing?{...existing,replayed:true,current_balance:existing.state==='applied'?p.balance.toString():undefined}:{success:true,request_id:b.request_id,state:'not_found'}};
  if(b.action==='close'){if(!existing){existing={success:true,request_id:b.request_id,state:'closed'};p.receipts.set(b.request_id,existing)}return {data:existing}};
  if(p.reject)return {error:{message:'sensitive rejected request'}};
  if(!existing){p.balance+=BigInt(b.points);p.applied++;existing=record(b.request_id,b.points);p.receipts.set(b.request_id,existing)}
  if(p.loss){p.loss=false;return {error:{message:'sensitive post-commit connection failure'}}}
  if(p.malformed){p.malformed=false;return {data:{...existing,balance_after:'NaN'}}}
  return {data:{...existing,replayed:p.applied>0}};
 };
})();
