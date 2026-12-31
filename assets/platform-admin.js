/* Velora platform administration. Browser publishable key only; authorization remains in RLS/RPCs. */
(() => {
'use strict';
const $=id=>document.getElementById(id);
const titles={dashboard:'ملخص المنصة',stores:'المتاجر',subscriptions:'الاتفاقات الخاصة',customers:'العملاء',programs:'برامج الولاء',wallet:'الكروت',transactions:'المعاملات',rewards:'المكافآت'};
const icons={dashboard:'▦',stores:'⌂',subscriptions:'▤',customers:'♧',programs:'✧',wallet:'▣',transactions:'⇄',rewards:'♜'};
const labels={active:'نشط',pending:'قيد التجهيز',suspended:'موقوف',trial:'تجريبي',expired:'منتهي',cancelled:'ملغى',blocked:'محظور',disabled:'معطل',completed:'مكتملة',inactive:'متوقف',scheduled:'لم يبدأ بعد',expiring:'قريب التجديد',unknown:'تاريخ البداية غير مسجل'};
const state={user:null,epoch:0,page:'dashboard',args:{}};
let sb;
const fmt=v=>v==null?'—':Number(v).toLocaleString('ar-EG');
const date=v=>v&&Number.isFinite(Date.parse(v))?new Date(v).toLocaleString('ar-EG',{timeZone:'Africa/Cairo'}):'—';
const localDay=v=>{const d=new Date(v);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const money=(v,c)=>v==null?'غير مسجل':Number(v).toLocaleString('ar-EG',{minimumFractionDigits:2,maximumFractionDigits:2})+' '+(c||'');
const escapeLike=v=>v.replace(/[\\%_]/g,c=>'\\'+c);
function el(tag,props={},...children){
 const e=document.createElement(tag);
 for(const [key,value] of Object.entries(props)){
  if(value==null)continue;
  if(key==='text')e.textContent=String(value);
  else if(key.startsWith('aria-')||key==='role')e.setAttribute(key,String(value));
  else e[key]=value;
 }
 for(const c of children.flat(Infinity))if(c!=null)e.append(c instanceof Node?c:document.createTextNode(String(c)));
 return e;
}
const notice=t=>el('p',{className:'notice',text:t});
const loadError=()=>el('p',{className:'notice',role:'alert',text:'تعذر تحميل البيانات. تحقق من الاتصال وأعد المحاولة.'});
const field=(text,input)=>el('label',{},el('span',{text}),input);
const input=(type,props={})=>el('input',{type,...props});
const select=(options,value)=>el('select',{},options.map(([v,t])=>el('option',{value:v,text:t,selected:v===value})));
const card=(title,...children)=>el('section',{className:'panel section'},el('h3',{text:title}),...children);
function message(text){$('pageNotice').textContent=text||'';$('pageNotice').hidden=!text;}
function button(text,fn,kind='secondary'){
 const b=el('button',{type:'button',className:kind,text});
 b.addEventListener('click',async()=>{if(b.disabled)return;b.disabled=true;try{await fn()}catch(err){if(b.isConnected)message(err.message||'تعذر تنفيذ العملية.')}finally{b.disabled=false}});
 return b;
}
function badge(status,text){const e=el('span',{className:'badge',text:text||labels[status]||status||'—'});e.dataset.state=status||'';return e;}
function table(headers,rows,empty='لا توجد بيانات مطابقة.'){
 if(!rows.length)return el('div',{className:'empty'},el('strong',{text:empty}),el('span',{text:'غيّر الفلاتر أو أضف بيانات جديدة عند الحاجة.'}));
 return el('div',{className:'table-wrap',tabIndex:0,'aria-label':'جدول قابل للتمرير'},el('table',{},el('thead',{},el('tr',{},headers.map(t=>el('th',{text:t,scope:'col'})))),el('tbody',{},rows.map(row=>el('tr',{},row.map(c=>el('td',{},c)))))));
}
function form(host,fields,action,submit,alive=()=>true){
 const error=el('p',{className:'error',role:'alert'}),go=el('button',{type:'submit',text:action});
 const body=el('div',{className:'form-grid'},fields),f=el('form',{className:'form'},body,go,error);let busy=false;
 f.addEventListener('submit',async event=>{
  event.preventDefault();if(busy||!alive())return;busy=true;error.textContent='';
  const controls=[...f.querySelectorAll('input,select,button')],previous=controls.map(c=>c.disabled);controls.forEach(c=>c.disabled=true);
  try{await submit()}catch(err){if(f.isConnected)error.textContent=err.message||'تعذر حفظ البيانات.'}
  finally{busy=false;controls.forEach((c,i)=>c.disabled=previous[i]);}
 });
 host.append(f);return f;
}
function disclosure(title,...children){return el('details',{className:'panel section disclosure'},el('summary',{text:title}),children);}
async function data(query){const r=await query;if(r.error)throw Error(r.error.message||'تعذر تحميل البيانات.');return r.data;}
async function rpc(name,args){const r=await data(sb.rpc(name,args));if(!r?.success)throw Error('لم يتم تأكيد العملية.');return r;}
async function count(name,storeId,status){let q=sb.from(name).select('id',{count:'exact',head:true}).eq('store_id',storeId);if(status)q=q.eq(...status);const r=await q;if(r.error)throw Error(r.error.message);return r.count??0;}
async function scopedCount(storeId,table,filter){
 const result=await filter(sb.from(table).select('id',{count:'exact',head:true}).eq('store_id',storeId));
 if(result.error||!Number.isSafeInteger(result.count)||result.count<0)throw Error();
 return result.count;
}
function supportPanel(store,alive){
 const region=el('div',{id:'supportResults','aria-live':'polite'});
 const scan=button('فحص النشاط',inspect);
 scan.setAttribute('aria-controls',region.id);
 async function inspect(){
  if(!alive())return;
  region.replaceChildren(el('p',{role:'status',text:'جارٍ التحقق من الوصول والفواتير...'}));
  region.setAttribute('aria-busy','true');
  const roleCount=role=>scopedCount(store.id,'store_members',q=>q.eq('status','active').eq('role',role));
  const readings=await Promise.allSettled([
   data(sb.from('stores').select('status').eq('id',store.id).single()),
   roleCount('owner'),roleCount('admin'),roleCount('cashier'),
   scopedCount(store.id,'transactions',q=>q.eq('status','pending'))
  ]);
  if(!alive())return;
  const [merchant,owners,admins,cashiers,pending]=readings.map(r=>r.status==='fulfilled'?r.value:null);
  const tips=[];
  if(merchant?.status&&merchant.status!=='active')tips.push('راجع حالة النشاط قبل تغيير صلاحيات الفريق.');
  if(owners===0)tips.push('لا يوجد مالك نشط. تحقّق من دعوة المالك وحالة عضويته قبل إعادة الدعوة.');
  if(cashiers===0)tips.push('لا يوجد كاشير نشط. راجع عضوية الموظف ودوره عند وجود مشكلة دخول للكاشير.');
  if(pending>0)tips.push('راجع الفواتير المعلقة مع مسؤول النشاط قبل تكرار تسجيل أي عملية.');
  const rows=[['حالة النشاط',labels[merchant?.status]],['المالكون النشطون',owners],['المديرون النشطون',admins],['الكاشير النشطون',cashiers],['فواتير معلّقة',pending]];
  if(rows.some(([,value])=>value==null))tips.unshift('بعض النتائج غير متاحة. أعد الفحص قبل اتخاذ قرار.');
  const output=rows.map(([key,value])=>[key,value==null?'غير متاح':typeof value==='number'?fmt(value):value]);
  const timestamp=date(new Date().toISOString());
  const summary=['VELORA · فحص الدعم الفني',timestamp+' · القاهرة',...output.map(pair=>pair.join(' — '))].join('\n');
  const copyState=el('p',{role:'status'});
  const copy=button('نسخ ملخص بدون أسماء',async()=>{
   if(!alive()||!copy.isConnected)return;
   try{
    await navigator.clipboard.writeText(summary);
    copyState.textContent='تم نسخ نتائج الفحص فقط.';
   }catch{
    if(!alive()||!copy.isConnected)return;
    const manual=el('textarea',{readOnly:true,rows:8,value:summary,'aria-label':'ملخص الفحص'});
    copyState.replaceChildren('انسخ الملخص المحدد يدويًا.',manual);manual.focus();manual.select();
   }
  });
  region.replaceChildren(el('p',{className:'muted',text:'آخر فحص بتوقيت القاهرة: '+timestamp}),
   el('dl',{className:'key-values'},output.map(([key,value])=>el('div',{},el('dt',{text:key}),el('dd',{text:value})))),
   ...tips.map(notice),
   ...(pending>0?[button('عرض الفواتير المعلقة',()=>render('transactions',{scope:store,status:'pending'}))]:[]),
   copy,copyState);
  region.setAttribute('aria-busy','false');
  scan.textContent='إعادة فحص النشاط';
 }
 return card('الدعم الفني',el('p',{className:'muted',text:'فحص للقراءة فقط. الأعداد تخص هذا النشاط ولا تؤكد نجاح تسجيل الدخول أو الدفع.'}),scan,region);
}
function usagePanel(storeId,alive){
 const region=el('div',{id:'usageMetrics','aria-live':'polite'});
 const refresh=button('عرض الاستخدام',load);
 refresh.setAttribute('aria-controls',region.id);
 async function load(){
  if(!alive())return;
  const end=Date.now(),start=new Date(end-30*86400000).toISOString(),until=new Date(end).toISOString();
  const definitions=[
   ['الفروع النشطة','store_branches',q=>q.eq('is_active',true)],
   ['أعضاء الفريق النشطون بما فيهم المالك','store_members',q=>q.eq('status','active')],
   ['الكاشير ضمن الفريق النشط','store_members',q=>q.eq('status','active').eq('role','cashier')],
   ['فواتير مكتملة في آخر ٣٠ يومًا','transactions',q=>q.eq('status','completed').gt('created_at',start).lte('created_at',until)]
  ];
  region.setAttribute('aria-busy','true');
  region.replaceChildren(el('p',{role:'status',text:'جارٍ تحميل الاستخدام...'}));
  const readings=await Promise.allSettled(definitions.map(([,table,filter])=>scopedCount(storeId,table,filter)));
  if(!alive())return;
  const partial=readings.some(r=>r.status==='rejected');
  const values=el('dl',{className:'key-values'},definitions.map(([label],i)=>
   el('div',{},el('dt',{text:label}),el('dd',{text:readings[i].status==='fulfilled'?fmt(readings[i].value):'غير متاح'}))));
  region.replaceChildren(values,el('p',{className:'muted',text:'وقت القياس بتوقيت القاهرة: '+date(until)}));
  if(partial)region.append(notice('تعذر تحميل بعض الأرقام. أعد المحاولة لتحديث الاستخدام.'));
  refresh.textContent=partial?'إعادة تحميل الاستخدام':'تحديث الاستخدام';
  region.setAttribute('aria-busy','false');
 }
 return card('استخدام النشاط',refresh,region);
}
function effectiveAgreement(row,now=Date.now()){
 if(!['active','trial'].includes(row.status))return row.status;
 if(row.ends_at&&Date.parse(row.ends_at)<=now)return 'expired';
 if(!row.starts_at||!Number.isFinite(Date.parse(row.starts_at)))return 'unknown';
 if(Date.parse(row.starts_at)>now)return 'scheduled';
 if(row.ends_at&&Date.parse(row.ends_at)<=now+30*86400000)return 'expiring';
 return row.status;
}
function kpi(label,value,hint){return el('article',{className:'panel stat'},el('span',{className:'stat-label',text:label}),el('strong',{text:fmt(value)}),el('small',{text:hint||'من السجلات الفعلية'}));}
function scopeBar(host,scope,key){if(scope)host.append(el('div',{className:'scope'},el('strong',{text:'النشاط المحدد: '+scope.name}),el('div',{className:'toolbar'},button('ملف النشاط',()=>render('store',{id:scope.id})),button('كل الأنشطة',()=>render(key)))));}
async function paged(host,opts,alive=()=>true){
 let sequence=0;
 async function load(page=1){
  const revision=++sequence;host.setAttribute('aria-busy','true');
  const oldButtons=[...host.querySelectorAll('button')];oldButtons.forEach(b=>b.disabled=true);
  try{
   let q=sb.from(opts.table).select(opts.columns,{count:'exact'});
   if(opts.order)q=q.order(opts.order,{ascending:opts.ascending===true,nullsFirst:false});
   q=q.order('id',{ascending:true}).range((page-1)*30,page*30-1);
   if(opts.filter)q=opts.filter(q);
   const r=await q;if(r.error)throw Error(r.error.message);
   if(revision!==sequence||!alive())return;
   const total=r.count??0,pages=Math.max(1,Math.ceil(total/30));
   if(page>pages){await load(pages);return;}
   const prev=button('السابق',()=>load(page-1)),next=button('التالي',()=>load(page+1));prev.disabled=page<=1;next.disabled=page>=pages;
   host.replaceChildren(table(opts.headers,(r.data||[]).map(opts.row)),el('div',{className:'toolbar pagination'},prev,el('span',{text:'صفحة '+fmt(page)+' من '+fmt(pages)+' · '+fmt(total)+' سجل'}),next));
  }catch{if(revision===sequence&&alive())host.replaceChildren(loadError(),button('إعادة المحاولة',()=>load(page)));}
  finally{if(revision===sequence)host.setAttribute('aria-busy','false');}
 }
 await load();
}
function loginScreen(text=''){
 state.epoch++;state.user=null;state.page='dashboard';state.args={};$('content').replaceChildren();$('adminApp').hidden=true;$('logout').hidden=true;$('login').hidden=false;$('loginError').textContent=text;message('');
}
async function start(user){
 const attempt=++state.epoch;
 const profile=await data(sb.from('profiles').select('id,platform_role').eq('id',user.id).single());
 if(attempt!==state.epoch)return;
 if(profile?.platform_role!=='super_admin')throw Error('هذا الحساب ليس مديرًا للمنصة.');
 state.user=user;$('login').hidden=true;$('adminApp').hidden=false;$('logout').hidden=false;await render('dashboard');
}
function menu(open){document.querySelector('.sidebar').classList.toggle('open',open);$('menuToggle').setAttribute('aria-expanded',String(open));}
async function render(key,args={}){
 if(!state.user||!views[key])return;
 const ticket=++state.epoch;state.page=key;state.args=args;message('');menu(false);
 document.querySelectorAll('#nav button').forEach(b=>{const active=b.dataset.page===(key==='store'?'stores':key);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
 $('heading').textContent=titles[key]||'ملف النشاط';$('subtitle').textContent='VELORA / '+(key==='store'?'STORE PROFILE':key.toUpperCase());
 $('heading').focus();
 const host=el('div',{},el('p',{className:'notice',role:'status',text:'جارٍ تحميل البيانات...'}));$('content').replaceChildren(host);$('content').setAttribute('aria-busy','true');
 const alive=()=>!!state.user&&ticket===state.epoch&&host.isConnected;
 const refresh=()=>alive()?render(key,args):Promise.resolve();
 const ctx={args,alive,refresh};
 try{await views[key](host,ctx)}catch{if(alive())host.replaceChildren(loadError(),button('إعادة المحاولة',refresh));}
 finally{if(alive())$('content').setAttribute('aria-busy','false');}
}
const views={
 async dashboard(host,ctx){
  const d=await rpc('platform_operational_summary',{});if(!ctx.alive())return;
  const st=d.stores,ag=d.agreements,rows=d.daily||[];
  const navigate=(text,key,args)=>button(text,()=>render(key,args));
  function trend(key,title){
   const total=rows.reduce((n,r)=>n+Number(r[key]||0),0),max=Math.max(1,...rows.map(r=>Number(r[key])||0));
   const graph=total?el('div',{className:'chart',role:'img','aria-label':title+' · '+fmt(total)+' خلال الفترة'},rows.map(r=>{const bar=el('div',{className:'chart-bar',title:r.day+' · '+fmt(r[key])});bar.style.height=Number(r[key]||0)/max*100+'%';return el('div',{className:'chart-col'},bar);})):el('div',{className:'empty',text:'لا توجد حركة مسجلة خلال هذه الفترة.'});
   return el('section',{className:'trend'},el('h4',{text:title}),graph,el('div',{className:'axis'},el('span',{text:d.from}),el('span',{text:d.to})));
  }
  const statusRow=(text,value)=>el('div',{className:'status-row'},el('span',{text}),el('strong',{text:fmt(value)}));
  const ops=card('متابعة تشغيل الأنشطة',statusRow('نشطة',st.active),statusRow('قيد التجهيز',st.pending),statusRow('موقوفة',st.suspended),navigate('الأنشطة قيد التجهيز','stores',{status:'pending'}));
  const agreements=card('الاتفاقات الخاصة',statusRow('سارية حسب التاريخ',ag.current),statusRow('تنتهي خلال 30 يوم',ag.expiring),statusRow('أنشطة بدون اتفاق',ag.missing),navigate('إدارة الاتفاقات','subscriptions'),notice('تنبيهات للمتابعة فقط؛ لا تحصيل ولا إيقاف تلقائي.'));
  const charts=card('نشاط المنصة · آخر 30 يوم',trend('invoices','الفواتير المكتملة'),trend('members','انضمام العملاء'),el('details',{className:'chart-data'},el('summary',{text:'عرض الأرقام اليومية'}),table(['اليوم','الفواتير','العملاء الجدد'],rows.map(r=>[r.day,fmt(r.invoices),fmt(r.members)]))));
  const openStore=r=>button('ملف النشاط',()=>render('store',{slug:r.slug}));
  // Counts come from the authenticated summary; these are reminders, not auto-billing.
  const priorityItems=[
   {label:'أنشطة قيد التجهيز',count:st.pending,action:'مراجعة المتاجر',page:'stores',args:{status:'pending'}},
   {label:'اتفاقات تنتهي خلال 30 يوم',count:ag.expiring,action:'عرض الاتفاقات',page:'subscriptions',args:{window:'30'}},
   {label:'أنشطة بدون اتفاق',count:ag.missing,action:'تنظيم الاتفاقات',page:'subscriptions',args:{window:'missing'}}
  ];
  const priorities=el('section',{className:'panel section priority-panel','aria-label':'أولويات المتابعة'},
   el('div',{className:'priority-top'},
    el('div',{},el('p',{className:'eyebrow',text:'VELORA / NEXT ACTIONS'}),el('h3',{text:'أولويات المتابعة'})),
    el('span',{className:'badge',text:'من سجلات المنصة'})),
   el('div',{className:'priority-grid'},priorityItems.map(item=>
    el('article',{className:'priority-item','data-zero':String(!Number(item.count||0))},
     el('div',{},el('strong',{text:fmt(item.count)}),el('small',{text:item.label})),
     navigate(item.action,item.page,item.args)))));

  host.replaceChildren(el('section',{className:'hero'},el('div',{},el('div',{className:'hero-eyeline'},el('p',{className:'eyebrow',text:'VELORA · CONTROL CENTER'}),el('span',{className:'hero-verified',text:'مُلخص تشغيلي · توقيت القاهرة'})),el('h2',{text:'كل أنشطتك من مكان واحد'}),el('p',{text:'متابعة التشغيل والعملاء والاتفاقات الخاصة، بأرقام فعلية.'})),el('div',{className:'toolbar'},navigate('إدارة المتاجر','stores'),navigate('الاتفاقات الخاصة','subscriptions'))),el('div',{className:'stats'},kpi('إجمالي المتاجر',st.total,fmt(st.active)+' نشاط يعمل الآن'),kpi('العملاء المسجلون',d.customers,fmt(d.new_customers_30d)+' جديد آخر 30 يوم'),kpi('الكروت النشطة',d.active_cards,'كل الأنشطة'),kpi('الفواتير المكتملة',d.invoices_30d,'آخر 30 يوم')),priorities,el('div',{className:'columns section'},charts,el('div',{className:'stack'},ops,agreements)),card('اتفاقات قادمة للتجديد',table(['النشاط','المعرف','تاريخ النهاية','التفاصيل'],(d.upcoming||[]).map(r=>[r.name,r.slug,date(r.ends_at),openStore(r)]),'لا توجد اتفاقات تنتهي خلال 30 يوم.')),card('آخر الأنشطة المضافة',table(['النشاط','المعرف','الحالة','تاريخ الإضافة','التفاصيل'],(d.recent_stores||[]).map(r=>[r.name,r.slug,badge(r.status),date(r.created_at),openStore(r)]))),notice('آخر قراءة: '+date(d.as_of)+' · توقيت القاهرة. الفواتير مسجلة داخل Velora فقط، وليست إيراد المنصة.'));
 },
 async stores(host,ctx){
  const results=el('div'),search=input('search',{maxLength:100,placeholder:'اكتب اسم النشاط'}),status=select([['','كل الحالات'],['active','نشط'],['pending','قيد التجهيز'],['suspended','موقوف']],ctx.args.status||'');
  const onboard=disclosure('إضافة نشاط جديد'),invite=disclosure('دعوة مالك متجر');
  const list=card('دليل الأنشطة');let generation=0;
  async function load(){
   const version=++generation,term=search.value.trim(),selected=status.value,region=el('div');results.replaceChildren(region);
   await paged(region,{table:'stores',columns:'id,name,slug,status,created_at',order:'created_at',headers:['النشاط','المعرف','الحالة','تاريخ الإضافة','الإجراءات'],row:r=>[r.name,r.slug,badge(r.status),date(r.created_at),el('div',{className:'toolbar'},button('عرض النشاط',()=>render('store',{id:r.id})),button('الاتفاق',()=>render('subscriptions',{scope:r})))],filter:q=>{if(selected)q=q.eq('status',selected);if(term)q=q.ilike('name','%'+escapeLike(term)+'%');return q}},()=>ctx.alive()&&version===generation);
  }
  const filters=el('form',{className:'filters'},field('البحث بالاسم',search),field('حالة النشاط',status),el('button',{type:'submit',text:'بحث'}),button('إعادة ضبط',async()=>{search.value='';status.value='';await load()}));filters.addEventListener('submit',e=>{e.preventDefault();void load()});
  list.append(filters,results);
  const open=panel=>{panel.open=true;panel.scrollIntoView({block:'start',behavior:'smooth'})};
  host.replaceChildren(el('div',{className:'toolbar section'},button('إضافة نشاط',()=>open(onboard),'primary'),button('دعوة مالك',()=>open(invite))),list,onboard,invite);
  const name=input('text',{required:true,minLength:2,maxLength:120}),slug=input('text',{required:true,pattern:'[a-z0-9][a-z0-9-]{1,79}',placeholder:'my-store',maxLength:80}),email=input('email',{required:true,maxLength:254}),currency=input('text',{required:true,value:'EGP',pattern:'[A-Za-z]{3}',maxLength:3}),rate=input('number',{required:true,min:0.0001,max:10000,step:'any',value:'1'});
  onboard.append(notice('يبدأ النشاط قيد التجهيز. استخدم بريد مالك مسجل، ثم فعّل النشاط يدويًا من ملفه.'));
  form(onboard,[field('اسم النشاط',name),field('المعرف الفريد',slug),field('البريد المسجل للمالك',email),field('العملة (رمز ISO)',currency),field('النقاط لكل وحدة عملة',rate)],'إنشاء النشاط',async()=>{
   const values={name:name.value.trim(),slug:slug.value.trim(),email:email.value.trim().toLowerCase(),currency:currency.value.trim().toUpperCase(),rate:Number(rate.value)};
   const owners=await data(sb.from('profiles').select('id').eq('email',values.email).eq('platform_role','user').limit(2));
   if(!ctx.alive())return;if(owners?.length!==1)throw Error('لم يتم العثور على حساب مالك واحد بهذا البريد.');
   if(!confirm('إنشاء النشاط '+values.name+' بحالة قيد التجهيز؟'))return;
   await rpc('platform_create_store',{p_name:values.name,p_slug:values.slug,p_owner_id:owners[0].id,p_currency:values.currency,p_points_rate:values.rate});await ctx.refresh();
  },ctx.alive);
  const ownerName=input('text',{required:true,minLength:2,maxLength:120}),ownerEmail=input('email',{required:true,maxLength:254}),inviteNotice=notice('الدعوة تمنح رابط تفعيل للحساب، ولا تمنح إدارة متجر وحدها. لا تُرسل إلا بعد تأكيدك.');invite.append(inviteNotice);
  form(invite,[field('اسم المالك',ownerName),field('بريد المالك',ownerEmail)],'إرسال دعوة',async()=>{
   const body={full_name:ownerName.value.trim(),email:ownerEmail.value.trim().toLowerCase()};
   if(location.origin!=='https://velora-dashboard-nine.vercel.app')throw Error('إرسال الدعوات متاح على النطاق الرسمي فقط بعد نشر صفحة التفعيل.');
   if(!confirm('إرسال دعوة حقيقية إلى '+body.email+'؟'))return;
   const r=await sb.functions.invoke('platform-invite-owner',{body});if(r.error){let text=r.error.message;try{text=(await r.error.context.json()).error||text}catch(_){}throw Error(text)}
   if(!r.data?.success)throw Error('لم يتم تأكيد إرسال الدعوة.');if(!ctx.alive())return;
   inviteNotice.textContent='قبل الخادم طلب إرسال الدعوة. تأكد من وصول الرسالة قبل تسليم الحساب.';ownerName.value='';ownerEmail.value='';
  },ctx.alive);
  await load();
 },
 async store(host,ctx){
  let query=sb.from('stores').select('id,name,slug,status,created_at');query=ctx.args.id?query.eq('id',ctx.args.id):query.eq('slug',ctx.args.slug);
  const store=await data(query.maybeSingle());if(!ctx.alive())return;if(!store)throw Error('النشاط غير موجود أو غير متاح.');
  $('heading').textContent=store.name;
  host.replaceChildren(el('div',{className:'detail-heading section'},el('div',{className:'toolbar'},badge(store.status),el('span',{className:'muted',text:store.slug})),button('رجوع للمتاجر',()=>render('stores'))));
  const controls=el('div',{className:'toolbar'});
  for(const [target,label] of [['active','تفعيل النشاط'],['suspended','إيقاف النشاط']]){
   const b=button(label,async()=>{
    if(!ctx.alive()||store.status===target)return;
    if(!confirm((target==='active'?'تفعيل ':'إيقاف وصول ')+store.name+'؟ لا يتم حذف بياناته.'))return;
    const changed=await data(sb.from('stores').update({status:target}).eq('id',store.id).eq('status',store.status).select('id').maybeSingle());
    if(!changed)throw Error('تغيرت حالة النشاط. حدّث الملف قبل المحاولة مجددًا.');await ctx.refresh();
   },target==='active'?'primary':'danger');b.disabled=store.status===target;controls.append(b);
  }
  host.append(card('ملف النشاط',el('dl',{className:'key-values'},el('div',{},el('dt',{text:'اسم النشاط'}),el('dd',{text:store.name})),el('div',{},el('dt',{text:'المعرف'}),el('dd',{text:store.slug})),el('div',{},el('dt',{text:'تاريخ الإضافة · القاهرة'}),el('dd',{text:date(store.created_at)})),el('div',{},el('dt',{text:'الحالة'}),el('dd',{},badge(store.status)))),controls));
  const counters=el('div'),agreement=card('الاتفاق الخاص'),program=card('برنامج النقاط المسجل');host.append(counters,el('div',{className:'columns section'},agreement,program));
  const actions=card('الوصول إلى سجلات النشاط',el('div',{className:'toolbar'},...['customers','wallet','transactions','rewards','programs'].map(key=>button(titles[key],()=>render(key,{scope:store})))));host.append(actions,usagePanel(store.id,ctx.alive),supportPanel(store,ctx.alive));
  if(store.status==='active'){
   const reg=new URL('register.html',document.baseURI);reg.searchParams.set('store',store.slug);
   const poster=new URL('registration-qr.html',document.baseURI);poster.searchParams.set('store',store.slug);poster.searchParams.set('name',store.name);
   host.append(card('تسجيل العملاء',notice('الرابط يفتح على نفس بيئة هذه اللوحة. لا توزّع رابط النسخة التجريبية على العملاء قبل الإطلاق.'),el('div',{className:'toolbar'},el('a',{href:reg.href,target:'_blank',rel:'noopener noreferrer',className:'button secondary',text:'صفحة التسجيل'}),button('نسخ رابط التسجيل',async()=>{await navigator.clipboard.writeText(reg.href);if(ctx.alive())message('تم نسخ رابط تسجيل النشاط.')}),el('a',{href:poster.href,target:'_blank',rel:'noopener noreferrer',className:'button secondary',text:'QR التسجيل'}))));
  }
  await Promise.all([
   (async()=>{try{const values=await Promise.all([count('customers',store.id),count('wallet_cards',store.id,['status','active']),count('transactions',store.id,['status','completed']),count('rewards',store.id,['is_active',true])]);if(ctx.alive())counters.replaceChildren(el('div',{className:'stats'},...['العملاء','الكروت النشطة','فواتير مكتملة','مكافآت نشطة'].map((t,i)=>kpi(t,values[i]))));}catch(_){if(ctx.alive())counters.replaceChildren(notice('تعذر تحميل إحصائيات النشاط.'))}})(),
   (async()=>{try{const r=await data(sb.from('subscriptions').select('id,store_id,status,starts_at,ends_at,agreed_price,agreed_currency,billing_period').eq('store_id',store.id).maybeSingle());if(!ctx.alive())return;agreement.append(r?el('div',{},badge(effectiveAgreement(r)),el('h2',{text:money(r.agreed_price,r.agreed_currency)}),el('p',{className:'muted',text:'النهاية: '+date(r.ends_at)})):notice('لا يوجد اتفاق مسجل لهذا النشاط.'),button(r?'عرض وتعديل الاتفاق':'تسجيل الاتفاق',()=>render('subscriptions',{scope:store,edit:true})));}catch(_){if(ctx.alive())agreement.append(notice('تعذر تحميل الاتفاق.'),button('فتح الاتفاقات',()=>render('subscriptions',{scope:store})))}})(),
   (async()=>{try{const r=await data(sb.from('loyalty_programs').select('name,currency,points_per_currency,is_active').eq('store_id',store.id).order('is_active',{ascending:false}).order('created_at',{ascending:false}).limit(1).maybeSingle());if(!ctx.alive())return;program.append(r?el('div',{},el('strong',{text:r.name}),el('p',{text:fmt(r.points_per_currency)+' نقطة لكل وحدة '+r.currency}),badge(r.is_active?'active':'inactive')):notice('لا يوجد برنامج نقاط مسجل.'),notice('الأختام والإضافات وتصميم الكارت تُدار من لوحة صاحب النشاط. إيقاف النقاط لا يعني إيقاف برنامج الأختام.'));}catch(_){if(ctx.alive())program.append(notice('تعذر تحميل برنامج النقاط.'))}})()
  ]);
 },
 async subscriptions(host,ctx){
  const scope=ctx.args.scope||null,results=el('div',{id:'agreementResults'}),editor=card('اتفاق خاص مع نشاط'),heading=el('h3',{text:'تسجيل اتفاق'});
  host.replaceChildren();scopeBar(host,scope,'subscriptions');
  const windowFilter=select([['','كل الاتفاقات'],['7','تنتهي خلال ٧ أيام'],['30','تنتهي خلال ٣٠ يومًا'],['overdue','انتهى تاريخها وتحتاج مراجعة'],['open','سارية بلا تاريخ نهاية'],['future','تبدأ لاحقًا'],['expired','مسجلة كمنتهية'],['cancelled','ملغاة'],['missing','أنشطة بدون اتفاق']],ctx.args.window||'');
  const cycleFilter=select([['','كل الدوريات'],['monthly','شهري'],['yearly','سنوي'],['custom','بدون دورية محددة']],'');
  windowFilter.id='agreementWindow';cycleFilter.id='agreementCycle';
  const filterInfo=el('p',{className:'muted',role:'status'});
  const filters=el('div',{className:'toolbar agreement-filters'},
   field('متابعة الاتفاق',windowFilter),field('دورية الاتفاق',cycleFilter),
   button('مسح الفلاتر',()=>{windowFilter.value='';cycleFilter.value='';return listAgreements()}));
  for(const control of [windowFilter,cycleFilter])control.addEventListener('change',()=>void listAgreements());
  host.append(card('اتفاقات الأنشطة',notice('لكل نشاط اتفاق مستقل. لا باقات ثابتة، ولا أسعار معلنة أو تحصيل تلقائي.'),button(scope?'تسجيل أو تعديل اتفاق النشاط':'تسجيل اتفاق جديد',()=>openAgreement(null,scope),'primary'),filters,filterInfo,results),editor);
  editor.hidden=true;editor.append(heading);
  const slug=input('text',{required:true,placeholder:'my-store'}),price=input('number',{min:0,max:1e8,step:0.01,placeholder:'اختياري'}),currency=input('text',{maxLength:3,pattern:'[A-Za-z]{3}',value:'EGP'}),period=select([['','حسب الاتفاق'],['monthly','شهري'],['yearly','سنوي']],''),status=select([['trial','تجريبي'],['active','نشط'],['expired','منتهي'],['cancelled','ملغى']],'active'),start=input('date',{required:true}),end=input('date');
  let original=null,selectedStore=null,opening=0;
  async function openAgreement(row=null,target=null){
   const seq=++opening;
   if(!row&&target){row=await data(sb.from('subscriptions').select('id,store_id,status,starts_at,ends_at,agreed_price,agreed_currency,billing_period').eq('store_id',target.id).maybeSingle());if(row)row={...row,stores:{name:target.name,slug:target.slug}};}
   if(seq!==opening||!ctx.alive())return;
   original=row;selectedStore=row?.store_id||target?.id||null;slug.value=row?.stores?.slug||target?.slug||'';slug.disabled=!!selectedStore;
   heading.textContent=row?'تعديل اتفاق '+(row.stores?.name||'النشاط'):'تسجيل اتفاق جديد';price.value=row?.agreed_price??'';currency.value=row?.agreed_currency||'EGP';period.value=row?.billing_period||'';status.value=row?.status||'active';start.value=row?.starts_at?localDay(row.starts_at):localDay(Date.now());end.value=row?.ends_at?localDay(row.ends_at):'';
   editor.hidden=false;editor.scrollIntoView({behavior:'smooth',block:'start'});
  }
  form(editor,[field('معرف النشاط',slug),field('المبلغ المتفق عليه (اختياري)',price),field('العملة',currency),field('دورة السداد',period),field('الحالة',status),field('تاريخ البداية',start),field('تاريخ النهاية (اختياري)',end)],'حفظ الاتفاق',async()=>{
   const values={storeId:selectedStore,slug:slug.value.trim(),price:price.value.trim(),currency:currency.value.trim().toUpperCase(),period:period.value||null,status:status.value,start:start.value,end:end.value,original};
   const a=values.original?.starts_at&&values.start===localDay(values.original.starts_at)?new Date(values.original.starts_at):new Date(values.start+'T00:00:00');
   const b=values.end?(values.original?.ends_at&&values.end===localDay(values.original.ends_at)?new Date(values.original.ends_at):new Date(values.end+'T00:00:00')):null;
   if(!Number.isFinite(+a)||(b&&(!Number.isFinite(+b)||b<=a)))throw Error('تاريخ النهاية يجب أن يكون بعد البداية.');
   const amount=values.price===''?null:Number(values.price);
   if(amount!==null&&(!Number.isFinite(amount)||amount<0||amount>1e8||!/^\d+(?:\.\d{1,2})?$/.test(values.price)||!/^[A-Z]{3}$/.test(values.currency)))throw Error('راجع المبلغ والعملة؛ المبلغ بحد أقصى منزلتين عشريتين.');
   const store=values.storeId?{id:values.storeId}:await data(sb.from('stores').select('id').eq('slug',values.slug).maybeSingle());
   if(!ctx.alive())return;if(!store)throw Error('النشاط غير موجود.');if(!confirm('حفظ الاتفاق الخاص بهذا النشاط؟'))return;
   await rpc('platform_set_store_agreement',{p_store_id:store.id,p_status:values.status,p_starts_at:a.toISOString(),p_ends_at:b?b.toISOString():null,p_agreed_price:amount,p_currency:amount===null?null:values.currency,p_billing_period:amount===null?null:values.period});await ctx.refresh();
  },ctx.alive);
  editor.append(button('إغلاق التعديل',()=>{opening++;editor.hidden=true;selectedStore=null;original=null}),notice('حقول التواريخ حسب توقيت جهازك. تعديل السعر وحده يحافظ على التوقيت الأصلي للاتفاق. يمكن ترك المبلغ أو النهاية فارغين.'));
  async function listAgreements(){
   const windowKey=windowFilter.value,cycle=cycleFilter.value;
   const now=Date.now(),stamp=new Date(now).toISOString();
   const region=el('div',{},el('p',{role:'status',text:'جارٍ تحميل الاتفاقات...'}));
   results.replaceChildren(region);
   cycleFilter.disabled=windowKey==='missing';
   if(windowKey==='missing'){
    cycleFilter.value='';
    filterInfo.textContent='أنشطة ليس لها أي سجل اتفاق. الاتفاقات المنتهية أو الملغاة لا تظهر هنا.';
    await paged(region,{
     table:'stores',columns:'id,name,slug,status,created_at,subscriptions()',order:'created_at',
     headers:['النشاط','المعرّف','الحالة','الإجراء'],
     row:store=>[store.name,store.slug,badge(store.status),button('تسجيل اتفاق للنشاط',()=>openAgreement(null,store))],
     filter:q=>{
      const missing=q.is('subscriptions',null);
      return scope?missing.eq('id',scope.id):missing;
     }
    },()=>ctx.alive()&&region.isConnected);
    return;
   }
   filterInfo.textContent=windowKey==='overdue'?'اتفاقات نشطة أو تجريبية تجاوزت تاريخ النهاية. لم تتغير حالة أي نشاط.':
    ['7','30'].includes(windowKey)?'الاتفاقات النشطة والتجريبية السارية حاليًا، مرتبة حسب أقرب نهاية.':'';
   const filter=query=>{
    let q=scope?query.eq('store_id',scope.id):query;
    if(cycle)q=cycle==='custom'?q.is('billing_period',null):q.eq('billing_period',cycle);
    if(!windowKey)return q;
    if(['expired','cancelled'].includes(windowKey))return q.eq('status',windowKey);
    q=q.in('status',['active','trial']);
    if(windowKey==='overdue')return q.lte('ends_at',stamp);
    if(windowKey==='future')return q.gt('starts_at',stamp);
    q=q.lte('starts_at',stamp);
    if(windowKey==='open')return q.is('ends_at',null);
    return q.gt('ends_at',stamp).lte('ends_at',new Date(now+Number(windowKey)*86400000).toISOString());
   };
   const order=windowKey==='future'?'starts_at':'ends_at';
   await paged(region,{table:'subscriptions',columns:'id,store_id,status,starts_at,ends_at,agreed_price,agreed_currency,billing_period,stores(name,slug)',headers:['النشاط','المبلغ المتفق عليه','الحالة','البداية · القاهرة','النهاية · القاهرة','الإجراء'],row:r=>[r.stores?.name||r.store_id,money(r.agreed_price,r.agreed_currency)+(r.billing_period==='monthly'?' / شهر':r.billing_period==='yearly'?' / سنة':''),badge(effectiveAgreement(r)),date(r.starts_at),date(r.ends_at),button('تعديل الاتفاق',()=>openAgreement(r))],order,ascending:windowKey!=='overdue',filter},()=>ctx.alive()&&region.isConnected);
  }
  await listAgreements();
  if(ctx.args.edit&&scope&&ctx.alive())await openAgreement(null,scope);
 },
 async customers(host,ctx){await catalog(host,ctx,'customers','العملاء عبر الأنشطة','id,full_name,points_balance,status,stores(name)',['الاسم','النشاط','رصيد النقاط','الحالة'],r=>[r.full_name,r.stores?.name||'—',fmt(r.points_balance),badge(r.status)]);},
 async programs(host,ctx){await catalog(host,ctx,'loyalty_programs','برامج النقاط المسجلة','id,name,currency,points_per_currency,is_active,stores(name)',['الاسم','النشاط','العملة','معدل النقاط','الحالة'],r=>[r.name,r.stores?.name||'—',r.currency,fmt(r.points_per_currency),badge(r.is_active?'active':'inactive')],'برامج الأختام والإضافات تُدار من لوحة النشاط؛ هذه القائمة تعرض إعدادات النقاط.','programs');},
 async wallet(host,ctx){await catalog(host,ctx,'wallet_cards','الكروت الرقمية','id,serial_number,wallet_type,status,stores(name)',['رقم الكارت','النشاط','النوع','الحالة'],r=>[r.serial_number,r.stores?.name||'—',r.wallet_type,badge(r.status)],'لا تعرض هذه الصفحة روابط الكروت أو رموز الوصول الخاصة بالعملاء.','wallet');},
 async transactions(host,ctx){
  const scope=ctx.args.scope||null,results=el('div');
  const stateFilter=select([['','كل الحالات'],['pending','معلّقة'],['completed','مكتملة'],['cancelled','ملغاة']],ctx.args.status||'');
  stateFilter.id='invoiceStatus';
  host.replaceChildren();scopeBar(host,scope,'transactions');
  host.append(card('سجل المعاملات',notice('القيمة بعملة النشاط كما سُجلت. رموز التحقق مختصرة.'),
   field('حالة الفاتورة',stateFilter),results));
  async function load(){
   const status=stateFilter.value;
   const region=el('div',{},el('p',{role:'status',text:'جارٍ تحميل الفواتير...'}));
   results.replaceChildren(region);
   await paged(region,{
    table:'transactions',columns:'id,reference_number,amount,points_earned,status,created_at,stores(name)',
    headers:['الفاتورة','النشاط','القيمة','النقاط','الحالة','التاريخ · القاهرة'],order:'created_at',
    row:r=>[/^VL-/i.test(r.reference_number)?'VL-…'+r.reference_number.slice(-6):r.reference_number,r.stores?.name||'—',fmt(r.amount),fmt(r.points_earned),badge(r.status),date(r.created_at)],
    filter:q=>{
     if(scope)q=q.eq('store_id',scope.id);
     return status?q.eq('status',status):q;
    }
   },()=>ctx.alive()&&region.isConnected);
  }
  stateFilter.addEventListener('change',()=>void load());
  await load();
 },
 async rewards(host,ctx){await catalog(host,ctx,'rewards','المكافآت','id,name,points_required,is_active,stores(name)',['المكافأة','النشاط','النقاط المطلوبة','الحالة'],r=>[r.name,r.stores?.name||'—',fmt(r.points_required),badge(r.is_active?'active':'inactive')]);}
};
async function catalog(host,ctx,tableName,title,columns,headers,row,hint='',key=tableName){
 const scope=ctx.args.scope||null,list=el('div');host.replaceChildren();scopeBar(host,scope,key);host.append(card(title,...(hint?[notice(hint)]:[]),list));
 await paged(list,{table:tableName,columns,headers,row,order:tableName==='transactions'?'created_at':null,filter:q=>scope?q.eq('store_id',scope.id):q},ctx.alive);
}
function setTheme(dark){document.documentElement.dataset.theme=dark?'dark':'light';$('themeBtn').textContent=dark?'المظهر الفاتح':'المظهر الداكن';$('themeBtn').setAttribute('aria-pressed',String(dark));try{localStorage.setItem('velora-platform-theme',dark?'dark':'light')}catch(_){}}
try{setTheme(localStorage.getItem('velora-platform-theme')==='dark')}catch(_){setTheme(false)}
$('themeBtn').addEventListener('click',()=>setTheme(document.documentElement.dataset.theme!=='dark'));
$('menuToggle').addEventListener('click',()=>menu($('menuToggle').getAttribute('aria-expanded')!=='true'));
document.querySelector('.sidebar').addEventListener('keydown',event=>{
 if(event.key!=='Escape'||$('menuToggle').getAttribute('aria-expanded')!=='true')return;
 event.preventDefault();menu(false);$('menuToggle').focus();
});
for(const [key,title] of Object.entries(titles)){const b=button(title,()=>render(key));b.replaceChildren(el('span',{className:'ico','aria-hidden':'true',text:icons[key]}),el('span',{text:title}));b.dataset.page=key;$('nav').append(b);}
$('refreshPage').addEventListener('click',()=>{void render(state.page,state.args)});
$('logout').addEventListener('click',async()=>{loginScreen();try{const r=await sb.auth.signOut();if(r?.error)throw r.error}catch(_){$('loginError').textContent='تعذر إنهاء الجلسة على الخادم. أعد المحاولة عند عودة الاتصال.'}});
$('loginForm').addEventListener('submit',async e=>{
 e.preventDefault();if($('loginBtn').disabled||!sb)return;$('loginBtn').disabled=true;$('loginError').textContent='';
 try{const r=await sb.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});if(r.error||!r.data?.user)throw Error('البريد أو كلمة المرور غير صحيحين.');await start(r.data.user)}
 catch(err){try{await sb.auth.signOut()}catch(_){}loginScreen(err.message)}
 finally{$('loginBtn').disabled=false;$('password').value=''}
});
async function init(){
 if(!window.supabase?.createClient){$('loginBtn').disabled=true;$('loginError').textContent='تعذر تحميل اتصال المنصة. تحقق من الإنترنت وأعد تحميل الصفحة.';return;}
 sb=window.supabase.createClient('https://tmxdujzbhbygywxccoye.supabase.co','sb_publishable_D91tjBXNzor_RRbIwjr1Sg_0fwGfwg6');
 sb.auth.onAuthStateChange?.(event=>{if(event==='SIGNED_OUT')loginScreen('انتهت الجلسة. سجّل الدخول للمتابعة.');});
 const initialEpoch=state.epoch;
 try{const r=await sb.auth.getSession();if(initialEpoch!==state.epoch)return;if(r.error)throw r.error;if(r.data?.session?.user)await start(r.data.session.user)}catch(_){loginScreen('تعذر التحقق من الجلسة. سجّل الدخول مجددًا.');}
}
void init();
})();
