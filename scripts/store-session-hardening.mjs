// Compile a bounded session shell around the retained legacy store views.
// Exact anchors fail the build on source drift; this is not a browser monkey patch.
export function hardenStoreDashboard(source) {
 if (source.includes('VELORA_STORE_SESSION_V1')) throw Error('Store dashboard already compiled');
 const replace=(from,to)=>{if(source.split(from).length!==2)throw Error('Store session anchor changed: '+from.slice(0,70));source=source.replace(from,to)};
 const between=(first,last,text)=>{const a=source.indexOf(first),b=source.indexOf(last,a+first.length);if(a<0||b<0||source.indexOf(first,a+1)>=0||source.indexOf(last,b+1)>=0)throw Error('Store session boundaries changed');source=source.slice(0,a)+text+'\n'+source.slice(b)};
 replace('const sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);',String.raw`// VELORA_STORE_SESSION_V1
const sb=window.supabase?.createClient?.(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY)||null;
let authEpoch=0,activeWrite=null;
function staleStoreView(){const error=Error('Context no longer active');error.stale=true;return error}
function validStoreView(ticket,storeId,userId){return !!user&&epoch===ticket&&current?.id===storeId&&user.id===userId}
function releaseStoreWrite(owner=activeWrite){if(!owner||activeWrite!==owner)return;activeWrite=null;owner.controls.forEach(([e,disabled])=>{if(e.isConnected)e.disabled=disabled})}
function beginStoreWrite(){
 if(activeWrite)throw Error('\u0627\u0646\u062a\u0638\u0631 \u062a\u0623\u0643\u064a\u062f \u0627\u0644\u0639\u0645\u0644\u064a\u0629 \u0627\u0644\u062d\u0627\u0644\u064a\u0629.');
 const controls=[...document.querySelectorAll('#nav button,#storeChooser')].map(e=>[e,e.disabled]);controls.forEach(([e])=>e.disabled=true);const owner={controls};activeWrite=owner;return owner;
}
function isStoreWrite(name,body){
 if(/^(get-|list-|search-)/.test(name)||['store-analytics','store-launch-readiness'].includes(name))return false;
 const reads={'stamp-loyalty':['state','history'],'store-branches':['report'],'card-branding':['get'],'membership-tiers':['settings','customer'],'cashback-loyalty':['state','history'],'referral-loyalty':['settings','history']};
 return !reads[name]?.includes(body.action);
}`);
 between('function button(t,fn,secondary=true){','function field(',String.raw`function button(t,fn,secondary=true){
 const ticket=epoch,storeId=current?.id,userId=user?.id;
 const b=node('button',{type:'button',className:secondary?'btn secondary':'btn',text:t});let busy=false;
 b.addEventListener('click',async()=>{if(busy||b.disabled||!b.isConnected||!validStoreView(ticket,storeId,userId))return;busy=true;b.disabled=true;
  try{await fn()}catch(e){if(!e.stale&&b.isConnected&&validStoreView(ticket,storeId,userId))alert(e.message||'\u062a\u0639\u0630\u0631 \u062a\u0623\u0643\u064a\u062f \u0627\u0644\u0639\u0645\u0644\u064a\u0629.');}finally{busy=false;b.disabled=false;}
 });return b;
}`);
 between('function form(host,fields,label,submit){','async function api(',String.raw`function form(host,fields,label,submit){
 const ticket=epoch,storeId=current?.id,userId=user?.id;
 const error=node('div',{className:'error',role:'alert'}),b=node('button',{type:'submit',className:'btn',text:label});
 const group=node('fieldset',{},fields);group.style.cssText='border:0;padding:0;margin:0;min-width:0';
 const f=node('form',{},group,b,error);host.append(f);let busy=false;
 f.addEventListener('submit',async e=>{e.preventDefault();if(busy||activeWrite||!f.isConnected||!validStoreView(ticket,storeId,userId))return;
  if(!f.reportValidity())return;busy=true;group.disabled=true;b.disabled=true;error.textContent='';
  try{await submit(f,error)}catch(err){if(!err.stale&&f.isConnected&&validStoreView(ticket,storeId,userId))error.textContent=err.message||'\u062a\u0639\u0630\u0631 \u062a\u0623\u0643\u064a\u062f \u0627\u0644\u0639\u0645\u0644\u064a\u0629.';}
  finally{busy=false;group.disabled=false;b.disabled=false;}
 });return f;
}`);
 between('async function api(name,storeId,body={}){','async function loadContext(',String.raw`async function api(name,storeId,body={},alive=()=>true){
 const userId=user?.id;
 if(!sb||!storeId||!userId||current?.id!==storeId||!alive())throw staleStoreView();
 const write=isStoreWrite(name,body)?beginStoreWrite():null;
 try{
  const {data,error}=await sb.functions.invoke(name,{body:{...body,store_id:storeId}});
  if(!alive()||user?.id!==userId||current?.id!==storeId)throw staleStoreView();
  if(error){let message=error.message,code;try{const p=await error.context?.json?.();code=p?.code;message=p?.error||p?.message||message}catch(_){}throw Object.assign(Error(message||'\u062a\u0639\u0630\u0631 \u062a\u0623\u0643\u064a\u062f \u0627\u0644\u0637\u0644\u0628.'),{code});}
  if(!data||data.success===false||data.error)throw Error(data?.error||data?.message||'\u062a\u0639\u0630\u0631 \u062a\u0623\u0643\u064a\u062f \u0627\u0644\u0637\u0644\u0628.');
  return data;
 }finally{if(write)releaseStoreWrite(write);}
}`);
 between('async function loadContext(u){','$("storeTheme").onclick=',String.raw`async function loadContext(u,ticket){
 const {data:members,error}=await sb.from('store_members').select('store_id,role,status').eq('user_id',u.id).eq('status','active').in('role',['owner','admin']);
 if(ticket!==authEpoch)throw staleStoreView();
 if(error||!members?.length)throw Error('\u0644\u0627 \u062a\u0648\u062c\u062f \u0639\u0636\u0648\u064a\u0629 \u0625\u062f\u0627\u0631\u0629 \u0646\u0634\u0637\u0629 \u0645\u062a\u0627\u062d\u0629.');
 const {data:rows,error:se}=await sb.from('stores').select('id,name,slug,status').in('id',members.map(m=>m.store_id)).eq('status','active').order('name');
 if(ticket!==authEpoch)throw staleStoreView();
 if(se||!rows?.length)throw Error('\u0644\u0627 \u062a\u0648\u062c\u062f \u0645\u062a\u0627\u062c\u0631 \u0646\u0634\u0637\u0629 \u0645\u062a\u0627\u062d\u0629.');
 return rows.map(s=>({...s,role:members.find(m=>m.store_id===s.id)?.role})).filter(s=>['owner','admin'].includes(s.role));
}
function updateContext(){if(!user||!current)return;$('storeName').textContent=current.name;$('userRole').textContent=roleText(current.role)+' \u00b7 '+(user.email||'');$('storeChooser').value=current.id;}
function showLogin(message=''){
 authEpoch++;epoch++;releaseStoreWrite();settingsPane='program';user=null;current=null;stores=[];
 $('sectionContent').replaceChildren();$('homeContent').replaceChildren();$('storeChooser').replaceChildren();$('storeName').textContent='';$('userRole').textContent='';$('pageTitle').textContent='';$('pageSubtitle').textContent='';$('password').value='';
 $('appView').classList.add('hidden');$('loginView').classList.remove('hidden');$('logoutBtn').classList.add('hidden');$('loginError').textContent=message;
}
async function login(u,ticket=++authEpoch){
 if(!u?.id||ticket!==authEpoch)throw staleStoreView();
 const next=await loadContext(u,ticket);if(ticket!==authEpoch)throw staleStoreView();if(!next.length)throw Error('No active manager membership');
 user=u;stores=next;current=stores[0];settingsPane='program';
 const chooser=$('storeChooser');chooser.replaceChildren(...stores.map(s=>node('option',{value:s.id,text:s.name})));chooser.classList.toggle('hidden',stores.length===1);updateContext();
 $('loginView').classList.add('hidden');$('appView').classList.remove('hidden');$('logoutBtn').classList.remove('hidden');await render('home');
}
$('loginForm').addEventListener('submit',async e=>{
 e.preventDefault();if(!sb||$('loginBtn').disabled)return;const ticket=++authEpoch;$('loginBtn').disabled=true;$('loginError').textContent='';
 try{const {data,error}=await sb.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});if(ticket!==authEpoch)return;if(error||!data?.user)throw Error('\u062a\u0639\u0630\u0631 \u062a\u0633\u062c\u064a\u0644 \u0627\u0644\u062f\u062e\u0648\u0644.');await login(data.user,ticket);}
 catch(err){if(ticket===authEpoch&&!err.stale)showLogin(err.message);}
 finally{$('loginBtn').disabled=false;$('password').value='';}
});
`);
 replace('$("logoutBtn").onclick=async()=>{await sb.auth.signOut();showLogin()};',String.raw`$('logoutBtn').onclick=async()=>{
 showLogin();const ticket=authEpoch;$('loginBtn').disabled=true;
 try{const r=await sb.auth.signOut({scope:'local'});if(r?.error)throw r.error;}
 catch(_){if(!user)$('loginError').textContent='\u062a\u0645 \u0625\u062e\u0641\u0627\u0621 \u0627\u0644\u0628\u064a\u0627\u0646\u0627\u062a\u060c \u0644\u0643\u0646 \u062a\u0639\u0630\u0631 \u062a\u0623\u0643\u064a\u062f \u0625\u0646\u0647\u0627\u0621 \u0627\u0644\u062c\u0644\u0633\u0629 \u0639\u0644\u0649 \u0627\u0644\u062e\u0627\u062f\u0645.';}
 finally{if(!user)$('loginBtn').disabled=false;}
};`);
 replace('$("storeChooser").onchange=()=>{const next=', '$("storeChooser").onchange=()=>{if(activeWrite){$("storeChooser").value=current?.id||"";return;}const next=');
 if(!source.includes('async function render(key,memberFilter=null){'))throw Error('Store session render boundaries changed');
 between('async function render(','function pagination(',String.raw`async function render(key,memberFilter=null){
 if(!user||!current||!views[key]||activeWrite)return;
 view=key;const ticket=++epoch,store={...current},userId=user.id;
 document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('active',b.dataset.section===key));
 $('pageTitle').textContent=names[key]||key;$('pageSubtitle').textContent=store.name+' \u00b7 '+roleText(store.role);
 const isHome=key==='home';$('homeContent').classList.toggle('hidden',!isHome);$('sectionContent').classList.toggle('hidden',isHome);
 $('homeContent').replaceChildren();$('sectionContent').replaceChildren();
 const target=$(isHome?'homeContent':'sectionContent'),host=node('div',{},notice('\u062c\u0627\u0631\u064d \u062a\u062d\u0645\u064a\u0644 \u0627\u0644\u0628\u064a\u0627\u0646\u0627\u062a...'));
 target.replaceChildren(host);target.setAttribute('aria-busy','true');
 const alive=()=>host.isConnected&&validStoreView(ticket,store.id,userId);
 const reload=()=>alive()?render(key,memberFilter):Promise.resolve();
 const call=(name,body={})=>api(name,store.id,body,alive);
 try{await views[key](host,call,store,reload,memberFilter)}catch(err){if(alive()&&!err.stale)host.replaceChildren(notice(err.message||'\u062a\u0639\u0630\u0631 \u062a\u062d\u0645\u064a\u0644 \u0627\u0644\u0628\u064a\u0627\u0646\u0627\u062a.'),button('\u0625\u0639\u0627\u062f\u0629 \u0627\u0644\u0645\u062d\u0627\u0648\u0644\u0629',reload));}
 finally{if(alive())target.setAttribute('aria-busy','false');}
}`);
 const boot='(async()=>{const {data:{session}}=await sb.auth.getSession();if(session?.user){try{await login(session.user)}catch(e){await sb.auth.signOut();showLogin();$("loginError").textContent=e.message}}})();';
 replace(boot,String.raw`async function bootStoreSession(){
 if(!sb){showLogin('\u062a\u0639\u0630\u0631 \u062a\u062d\u0645\u064a\u0644 \u0627\u062a\u0635\u0627\u0644 \u0627\u0644\u0645\u062a\u062c\u0631. \u0623\u0639\u062f \u062a\u062d\u0645\u064a\u0644 \u0627\u0644\u0635\u0641\u062d\u0629.');$('loginBtn').disabled=true;return;}
 const ticket=++authEpoch;
 try{const r=await sb.auth.getSession();if(ticket!==authEpoch)return;if(r.error)throw r.error;const saved=r.data?.session?.user;if(!saved)return;
  const verified=await sb.auth.getUser();if(ticket!==authEpoch)return;if(verified.error||verified.data?.user?.id!==saved.id)throw Error('Unverified session');await login(verified.data.user,ticket);
 }catch(err){if(ticket===authEpoch&&!err.stale)showLogin('\u062a\u0639\u0630\u0631 \u0627\u0644\u062a\u062d\u0642\u0642 \u0645\u0646 \u0627\u0644\u062c\u0644\u0633\u0629. \u0633\u062c\u0651\u0644 \u0627\u0644\u062f\u062e\u0648\u0644 \u0645\u062c\u062f\u062f\u064b\u0627.');}
}
sb?.auth.onAuthStateChange?.((event,session)=>{if(event==='SIGNED_OUT'||(user&&session?.user?.id&&session.user.id!==user.id))showLogin('\u0627\u0646\u062a\u0647\u062a \u0623\u0648 \u062a\u063a\u064a\u0651\u0631\u062a \u0627\u0644\u062c\u0644\u0633\u0629. \u0633\u062c\u0651\u0644 \u0627\u0644\u062f\u062e\u0648\u0644 \u0644\u0644\u0645\u062a\u0627\u0628\u0639\u0629.');});
window.addEventListener('pagehide',()=>showLogin());
window.addEventListener('pageshow',event=>{if(event.persisted){showLogin();void bootStoreSession();}});
void bootStoreSession();`);
 for (const block of source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) if(block[1].trim())new Function(block[1]);
 return source;
}
