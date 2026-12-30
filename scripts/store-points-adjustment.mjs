// Build-time replacement of one legacy view. Session guards remain owned by the store compiler.
// The function is serialized into that view's lexical scope; no runtime eval is used.
export async function pointsAdjustmentView(host,call,store){
 const text={title:'تعديل النقاط',search:'بحث',customer:'العميل',points:'النقاط (+ أو -)',reason:'السبب',submit:'تأكيد تعديل النقاط',check:'التحقق من الطلب السابق',retry:'استكمال نفس الطلب',close:'إغلاق الطلب غير المنفذ',history:'سجل النقاط',refresh:'تحديث السجل',pending:'فيه طلب سابق بانتظار التأكيد. تحقق منه قبل تعديل جديد.',uncertain:'تعذر تأكيد النتيجة. الطلب محفوظ؛ اضغط التحقق أو استكمال نفس الطلب.',storage:'تعذر التحقق من حفظ حالة الطلب. راجع السجل قبل أي تعديل جديد.',invalid:'اختر عميلًا، وعدد نقاط صحيحًا غير صفر، وسببًا واضحًا.',notFound:'الطلب لم يتنفذ حتى الآن. استكمله أو أغلقه لمنع تنفيذه متأخرًا.',closed:'تم إغلاق الطلب غير المنفذ. لم يتغير رصيد العميل.',applied:'تم تأكيد التعديل بدون تكرار.',after:'الرصيد بعد العملية وقت تنفيذها: ',now:'الرصيد الحالي عند التحقق: ',historyError:'تعذر تحميل سجل النقاط.',noResults:'لا توجد نتائج نشطة.'};
 const actor=user?.id,key='velora-points-request:'+actor+':'+store.id;
 const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 const balance=v=>typeof v==='string'&&/^(0|[1-9]\d{0,18})$/.test(v)&&BigInt(v)<=9223372036854775807n;
 const number=v=>BigInt(v).toLocaleString('ar-EG');
 let marker=null,payload=null,busy=false,storageFault=false,searchEpoch=0,historyEpoch=0;
 try{const raw=sessionStorage.getItem(key);if(raw){const value=JSON.parse(raw);if(value?.version!==1||!uuid(value.request_id))throw Error();marker={version:1,request_id:value.request_id}}}catch(_){storageFault=true}
 const search=input('search',{placeholder:'ابحث بالاسم أو الهاتف',maxLength:100}),options=select([]),points=input('number',{required:true,step:1,min:-1000000,max:1000000}),reason=input('text',{required:true,minLength:3,maxLength:250});
 const summary=node('div',{className:'notice',role:'status',id:'pointsAdjustmentStatus'}),pendingBox=node('div'),history=node('div');
 const find=button(text.search,async()=>{if(marker||busy||storageFault)return;const ticket=++searchEpoch;try{const d=await call('search-customers',{search:search.value.trim()});if(ticket!==searchEpoch||marker)return;options.replaceChildren(...(d.customers||[]).filter(c=>c.status==='active'&&uuid(c.id)).map(c=>node('option',{value:c.id,text:c.full_name+' - '+c.phone})));summary.textContent=options.options.length?text.customer:text.noResults}catch(e){if(!e.stale)summary.textContent=text.historyError}});
 host.replaceChildren(node('h3',{text:text.title}),notice('كل تعديل له معرف مستقل. إعادة نفس الطلب لا تضاعف الإضافة أو الخصم.'),node('div',{className:'toolbar'},search,find),summary);
 const f=form(host,[field(text.customer,options),field(text.points,points),field(text.reason,reason)],text.submit,async()=>{
  if(marker||busy||storageFault)return;
  const n=Number(points.value),r=reason.value.trim();if(!uuid(options.value)||!Number.isSafeInteger(n)||n===0||Math.abs(n)>1000000||r.length<3||r.length>250)throw Error(text.invalid);
  if(!confirm(text.submit+'? '+options.selectedOptions[0].textContent+' / '+n))return;
  const next={version:1,request_id:crypto.randomUUID()};
  try{sessionStorage.setItem(key,JSON.stringify(next));if(sessionStorage.getItem(key)!==JSON.stringify(next))throw Error();marker=next}catch(_){storageFault=true;summary.textContent=text.storage;sync();return}
  payload={customer_id:options.value,points:n,reason:r};searchEpoch++;sync();await send('submit');
 });
 const check=button(text.check,()=>send('status')),retry=button(text.retry,()=>send('submit')),close=button(text.close,async()=>{if(confirm('إغلاق الطلب غير المنفذ فقط؟ لن يتم عكس تعديل تم تنفيذه.'))await send('close')});
 pendingBox.append(notice(text.pending),node('div',{className:'toolbar'},check,retry,close));host.append(pendingBox,node('h3',{text:text.history}),button(text.refresh,()=>loadHistory()),history);
 function sync(){for(const e of [search,find,options,points,reason])e.disabled=!!marker||busy||storageFault;f.querySelector('button[type=submit]').hidden=!!marker||storageFault;pendingBox.hidden=!marker;for(const e of [check,retry,close])e.disabled=busy;retry.hidden=!payload;}
 function clear(id){if(marker?.request_id!==id)throw Error();sessionStorage.removeItem(key);if(sessionStorage.getItem(key)!==null)throw Error();marker=null;payload=null;points.value='';reason.value='';options.replaceChildren();}
 async function send(action){
  if(busy||!marker||(action==='submit'&&!payload))return;const id=marker.request_id;busy=true;sync();summary.textContent=text.pending;
  try{
   const d=await call('manage-points-adjustment',{request_id:id,action,...(action==='submit'?payload:{})});
   if(marker?.request_id!==id||d?.success!==true||d.request_id!==id||!['applied','closed','not_found'].includes(d.state))throw Error();
   if(d.state==='not_found'){summary.textContent=text.notFound;return}
   if(d.state==='applied'&&(!uuid(d.customer_id)||!Number.isSafeInteger(d.points)||!balance(d.balance_after)||(d.current_balance!==null&&!balance(d.current_balance))))throw Error();
   clear(id);summary.textContent=d.state==='closed'?text.closed:text.applied+' '+text.after+number(d.balance_after)+(d.current_balance!==null?' / '+text.now+number(d.current_balance):'');
   await loadHistory();
  }catch(e){if(!e.stale)summary.textContent=text.uncertain;}finally{busy=false;sync()}
 }
 async function loadHistory(page=1){const rev=++historyEpoch;try{const d=await call('list-points-history',{page,limit:20});if(rev!==historyEpoch)return;history.replaceChildren(table(['التاريخ',text.customer,'التغيير',text.reason],(d.points_history||[]).map(r=>[date(r.created_at),r.customer_id,fmt(r.points_change),r.reason])));pagination(history,d.pagination,loadHistory)}catch(e){if(!e.stale&&rev===historyEpoch)history.replaceChildren(notice(text.historyError))}}
 sync();summary.textContent=storageFault?text.storage:marker?text.pending:'';await loadHistory();
}
export function hardenPointsAdjustment(source){
 const start=' async points(host,call){',end=' async rewards(';
 const a=source.indexOf(start),b=source.indexOf(end,a+start.length);
 if(a<0||b<0||source.indexOf(start,a+1)>=0||source.indexOf(end,b+1)>=0||!source.slice(a,b).includes('call("adjust-customer-points"'))throw Error('Points view source boundary changed');
 const replacement=' '+pointsAdjustmentView.toString().replace('async function pointsAdjustmentView','async points')+',\n';
 const result=source.slice(0,a)+replacement+source.slice(b);
 for(const script of result.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))if(script[1].trim())new Function(script[1]);
 return result;
}
