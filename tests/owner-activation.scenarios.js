/* Real DOM/event assertions against test-only Auth; one isolated page per scenario. */
(async()=>{
'use strict';
const q=window.__ownerQA,$=id=>document.getElementById(id),assert=(v,m)=>{if(!v)throw Error(m)};
const wait=async fn=>{for(let i=0;i<180;i++){if(fn())return;await new Promise(r=>setTimeout(r,10))}throw Error('Timeout in '+q.name)};
const stage=()=>$('status').dataset.state;
const submit=(pass='QA-very-strong-password',confirm=pass)=>{$('password').value=pass;$('confirm').value=confirm;$('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))};
const calls=name=>q.calls.filter(x=>x.method===name);
try{
 const invalid=['missing','duplicate','query-token','wrong-type','unsafe-token','provider-error','history-failure'];
 if(invalid.includes(q.name)){
  await wait(()=>stage()==='invalid');assert(q.loads.length===0&&q.calls.length===0,'invalid links must not load SDK or call Auth');assert($('form').hidden,'invalid form hidden');
 }else if(['sdk-failure','sdk-timeout','session-error','user-error'].includes(q.name)){
  await wait(()=>stage()==='unavailable');assert($('form').hidden&&calls('updateUser').length===0,'unverified identity cannot save');
 }else if(q.name==='late-verify'){
  await wait(()=>q.release);dispatchEvent(new Event('pagehide'));q.release();await new Promise(r=>setTimeout(r,20));assert(stage()==='closed'&&$('form').hidden&&$('account').textContent==='','late verified user hidden');
 }else{
  await wait(()=>stage()==='ready');
  assert(location.hash===''&&location.search==='','invite removed before any auth');
  assert(q.loads.length===1&&q.loads[0].location.endsWith('/owner-activate.html'),'SDK sees no credential');
  assert(q.loads[0].url.endsWith('@2.121.0'),'SDK is pinned');
  assert(q.options.auth.persistSession===false&&q.options.auth.autoRefreshToken===false&&q.options.auth.detectSessionInUrl===false,'isolated client flags');
  assert(q.options.auth.storageKey==='velora-owner-activation','separate storage namespace');
  assert(!document.querySelector('img'),'untrusted user email must be text');
  assert(document.documentElement.scrollWidth<=innerWidth+1,'viewport overflow');
  if(q.name==='validation'){
   $('language').click();
   assert(document.documentElement.dir==='ltr'&&$('status').textContent.includes('strong password'),'English invitation');
   assert(document.documentElement.scrollWidth<=innerWidth+1,'English layout fits');
   submit('short');assert(stage()==='ready'&&q.saved===0,'short password rejected locally');
   assert($('status').textContent.includes('matching passwords'),'English validation');
   $('language').click();
   assert(document.documentElement.dir==='rtl'&&$('status').textContent.includes('متطابقة')&&q.loads.length===1,'language switch preserves validation and session');
   submit('long-enough-password','not-the-same');assert(q.saved===0,'mismatch rejected');
   $('password').value='long-enough-password';$('confirm').value='long-enough-password';$('reveal').click();assert($('password').type==='text'&&$('reveal').getAttribute('aria-pressed')==='true','accessible reveal');$('reveal').click();assert($('password').type==='password','hide password');
   history.replaceState(null,'','/owner-activate.html#access_token=new-private-credential');dispatchEvent(new HashChangeEvent('hashchange'));
   assert(stage()==='closed'&&location.hash===''&&location.search==='','new URL credentials scrubbed on navigation');submit();assert(q.saved===0,'new hash cannot reuse prior verified session');
  }else if(q.name==='restored-page'){
   $('password').value='private-before-leave';$('confirm').value='private-before-leave';dispatchEvent(new Event('pagehide'));dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));assert(stage()==='closed'&&$('password').value===''&&$('account').textContent==='','restored view scrubbed');submit();assert(q.saved===0,'restored form cannot save');
  }else if(q.name==='unsafe-email'){
   assert($('account').textContent.startsWith('<img')&&!document.querySelector('#account img'),'email rendered inert');
  }else{
   const exact='  QA-strong-password-123  ';submit(exact);
   if(q.name==='identity-change'){
    await wait(()=>stage()==='unavailable');assert(q.saved===0,'identity change aborts before password update');
   }else if(q.name==='weak-password'){
    await wait(()=>stage()==='ready');assert(q.saved===1&&$('password').value===''&&!$('submit').disabled,'definitive policy rejection allows manual retry');submit();await wait(()=>stage()==='success');assert(q.saved===2,'manual correction only');
   }else if(['uncertain','malformed-success','deadline'].includes(q.name)){
    await wait(()=>stage()==='uncertain');submit();await new Promise(r=>setTimeout(r,20));assert(q.saved===1&&$('form').hidden&&!$('login').hidden,'ambiguous result never replayed');assert(calls('signOut').length===0,'do not claim revocation after uncertainty');
   }else if(q.name==='double-submit'||q.name==='late-save'){
    await wait(()=>q.release);assert(['password','confirm','submit','reveal'].every(id=>$(id).disabled),'all controls frozen');submit();assert(q.saved===1,'second submit ignored');
    if(q.name==='late-save'){dispatchEvent(new Event('pagehide'));q.release();await new Promise(r=>setTimeout(r,20));assert(stage()==='closed'&&$('password').value===''&&$('account').textContent==='','late success cannot restore private UI');}
    else{q.release();await wait(()=>stage()==='success');assert(q.saved===1,'single write confirmed');}
   }else{
    await wait(()=>stage()==='success');assert(q.saved===1,'one password save');assert(calls('updateUser')[0].values.password===exact,'password must not be trimmed');
    assert(calls('signOut').length===1&&calls('signOut')[0].opts.scope==='local','never globally sign out other sessions');
    assert($('password').value===''&&$('confirm').value===''&&$('account').textContent===''&&$('form').hidden,'success scrubs private details');
    assert(!$('login').hidden&&new URL($('login').getAttribute('href'),location.href).pathname==='/store-dashboard.html','fixed local login target');
    if(q.name==='cleanup-error')assert(stage()==='success','cleanup error cannot rewrite confirmed password save as failure');
    if(q.name==='request-policy')assert(q.network.length===2&&q.network.every(r=>r.cache==='no-store'&&r.credentials==='omit'&&r.referrerPolicy==='no-referrer'&&r.redirect==='error'&&r.signal instanceof AbortSignal),'ephemeral auth request settings');
   }
  }
 }
 assert(!document.body.textContent.includes('SENSITIVE_AUTH_DEBUG'),'raw provider error leaked');
 assert(localStorage.getItem('__unrelated_auth')==='retained'&&sessionStorage.getItem('__unrelated_tab')==='retained','unrelated sessions retained');
 assert(JSON.stringify(Object.entries(localStorage))===q.initialLocal,'no credentials written to persistent storage');
 assert(!q.errors.length,q.errors.join('; '));
 const checks=[q.name];const out=document.createElement('pre');out.id='qa-result';out.textContent=JSON.stringify({success:true,checks,viewport:innerWidth});document.body.append(out);
}catch(error){const out=document.createElement('pre');out.id='qa-result';out.textContent=JSON.stringify({success:false,case:q.name,error:error.message,checks:[],errors:q.errors});document.body.append(out);}
})();
