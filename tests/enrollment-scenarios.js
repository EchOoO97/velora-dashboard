/* Real browser interactions against isolated services; no Supabase writes. */
(async()=>{
'use strict';
const checks=[],qa=window.__enrollQA,q=id=>document.getElementById(id);let sequence=0;
const assert=(v,m)=>{if(!v)throw Error(m)};
const wait=async fn=>{for(let i=0;i<300;i++){if(fn())return;await new Promise(r=>setTimeout(r,10))}throw Error('Timed out: '+fn)};
const phase=()=>document.body.dataset.enrollmentState;
const defaultProfile=structuredClone(qa.profile);
const signupCalls=()=>qa.log.filter(x=>x.name==='register-customer');
function marker(){return sessionStorage.getItem('velora-enrollment-state:'+new URL(location.href).searchParams.get('store'))}
const noSecret=value=>!value.includes('QA Member')&&!value.includes('201000000001')&&!value.includes('qa@example.invalid')&&!value.includes('b'.repeat(32));
async function open(extra='',slug){
 qa.nextProfile=null;qa.nextSignup=null;qa.profile=structuredClone(defaultProfile);qa.log=[];qa.copied=[];qa.clipboardFail=false;qa.aborts=0;qa.holds=[];
 history.pushState(null,'','/register.html?store='+(slug||'qa-case-'+(++sequence))+extra);
 dispatchEvent(new PopStateEvent('popstate'));await wait(()=>phase()!=='loading');
 assert(!qa.errors.length,qa.errors.join('; '));
}
function fill(){q('fullName').value='QA Member';q('phone').value='+201000000001';q('email').value='qa@example.invalid';q('consent').checked=true}
function assertScrubbed(){
 assert(q('form').hidden&&!q('fullName').value&&!q('phone').value&&!q('email').value&&!q('consent').checked,'review state retains form data');
 assert(!q('openCard').hasAttribute('href')&&!q('copyFallback').value&&q('result').hidden,'review state retains private card');
}
function submit(){q('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))}
try{
 await wait(()=>phase()==='ready');
 assert(!q('form').hidden&&q('modeSummary').textContent.includes('10'),'initial hybrid profile');assert(qa.log.every(x=>x.cache==='no-store'&&x.credentials==='omit'&&x.referrerPolicy==='no-referrer'),'private request settings');checks.push('validated profile unlocks branded signup with private request settings');
 assert(q('detailsStep').getAttribute('aria-current')==='step','initial enrollment stage');
 assert(q('submit').getBoundingClientRect().height>=48&&Math.abs(q('submit').getBoundingClientRect().width-q('form').getBoundingClientRect().width)<2,'primary CTA full width and touch-friendly');
 assert(getComputedStyle(q('submit')).cursor==='pointer','primary CTA affordance');
 q('submit').click();
 assert(document.activeElement===q('fullName')&&!q('fieldError').hidden&&q('fullName').getAttribute('aria-describedby')==='fieldError','required name focus');
 fill();q('phone').value='123';submit();
 assert(document.activeElement===q('phone')&&q('phone').getAttribute('aria-invalid')==='true'&&!q('fullName').hasAttribute('aria-invalid'),'phone error moved');
 q('phone').dispatchEvent(new Event('input',{bubbles:true}));
 assert(q('fieldError').hidden&&!q('phone').hasAttribute('aria-invalid')&&!signupCalls().length,'input correction');
 assert(q('form').noValidate,'localized validation must own the form');
 fill();q('email').value='bad-email';q('submit').click();
 assert(document.activeElement===q('email')&&!q('fieldError').hidden&&q('email').getAttribute('aria-describedby')==='fieldError'&&!signupCalls().length,'localized email validation');
 q('email').value='qa@example.invalid';q('email').dispatchEvent(new Event('input',{bubbles:true}));
 q('consent').checked=false;q('submit').click();
 assert(document.activeElement===q('consent')&&!q('fieldError').hidden&&!signupCalls().length,'localized consent validation');
 checks.push('inline required fields, email, consent, focus and correction');
 await open('&store=other');assert(phase()==='invalid'&&qa.log.length===0,'duplicate store');await open('&ref=a&ref=b');assert(phase()==='invalid'&&qa.log.length===0,'duplicate referral');checks.push('ambiguous store and referral parameters rejected without lookup');
 await open('','bad%20slug');assert(phase()==='invalid'&&qa.log.length===0,'malformed slug');checks.push('malformed store rejected before API');
 await open();fill();q('fullName').value='   ';submit();q('fullName').value='QA Member';q('phone').value='abc';submit();q('phone').value='+201000000001';q('consent').checked=false;submit();assert(signupCalls().length===0,'invalid form sent');checks.push('name phone and consent validated before registration');
 await open();
 for(const [field,value] of [['fullName','١٢٣٤'],['fullName','\u200b'],['fullName','QA\u202eMember'],['email','qa\u200b@example.invalid'],['email','qa@example..invalid'],['email','qa.@example.invalid']]){
  fill();q(field).value=value;submit();
  assert(signupCalls().length===0&&!marker()&&phase()==='ready','invalid identity reached registration');
 }
 fill();q('fullName').value='عميل تجريبي';submit();await wait(()=>phase()==='complete');
 assert(signupCalls()[0].body.full_name==='عميل تجريبي','Arabic member name accepted');
 checks.push('invisible identity fields blocked and Arabic name accepted');
 await open();fill();q('fullName').value='  QA Member  ';q('phone').value='+(20) 1000000001'.replace(/[0-9]/g,x=>String.fromCharCode(1632+Number(x)));q('email').value='';submit();await wait(()=>phase()==='complete');let payload=signupCalls()[0].body;assert(payload.phone==='+201000000001'&&payload.full_name==='QA Member'&&payload.email===null,'normalization');checks.push('Arabic digits normalized and optional email omitted as null');
 await open();fill();qa.nextSignup={hold:true};submit();submit();assert(phase()==='submitting'&&[...q('form').querySelectorAll('input,button')].every(x=>x.disabled),'form lock');assert(signupCalls().length===1,'duplicate request');qa.holds.shift()();await wait(()=>phase()==='complete');checks.push('double submission ignored and every field frozen in flight');
 assert(q('cardStep').getAttribute('aria-current')==='step'&&document.activeElement===q('openCard')&&q('form').hidden,'completed handoff focus');
 assert(document.documentElement.scrollWidth<=innerWidth+1,'result overflow');
 checks.push('card ready state, keyboard focus and layout');
 assert(new URL(q('openCard').href).pathname==='/card.html'&&new URL(q('openCard').href).search===''&&new URL(q('openCard').href).hash==='#token='+'b'.repeat(32),'handoff');assert(noSecret(marker()),'persisted secret');submit();assert(signupCalls().length===1,'successful form replay');checks.push('success hands off private fragment link without persistent personal data');
 q('copyCard').click();await wait(()=>qa.copied.length===1);assert(qa.copied[0]===q('openCard').href,'clipboard');qa.clipboardFail=true;q('copyCard').click();await wait(()=>!q('copyFallback').hidden);assert(q('copyFallback').value===q('openCard').href&&!q('status').textContent.includes('PRIVATE_'),'manual copy');checks.push('clipboard success and explicit manual-copy fallback');
 qa.clipboardFail=false;q('copyCard').click();await wait(()=>qa.copied.length===2&&!q('copyCard').disabled);
 assert(q('copyFallback').hidden&&!q('copyFallback').value&&q('copyCard').textContent.includes('تم النسخ'),'stale private manual copy');
 checks.push('clipboard retry clears manual private link');
 await open();fill();qa.nextSignup={status:400,body:{error:'PRIVATE_DB_DIAGNOSTIC'}};submit();await wait(()=>signupCalls().length===1&&phase()==='ready');assert(!marker()&&!q('status').textContent.includes('PRIVATE_'),'definite rejection');submit();await wait(()=>phase()==='complete');checks.push('definite validation rejection permits manual correction without raw errors');
 await open();fill();qa.nextSignup={status:404};submit();await wait(()=>phase()==='profile-error');assert(q('form').hidden&&!q('retryProfile').hidden&&!marker(),'unavailable store');
 assert(q('enrollmentBrand').hidden&&!q('storeName').textContent&&!q('fullName').value&&!q('phone').value&&!q('consent').checked&&document.activeElement===q('retryProfile'),'unavailable registration clears identity and focuses retry');
 q('retryProfile').click();await wait(()=>phase()==='ready');assert(document.activeElement===q('fullName'),'retry keyboard focus');checks.push('unavailable store locks signup until profile retry succeeds');
 await open();fill();qa.nextSignup={status:409};submit();await wait(()=>phase()==='blocked');assert(!q('registrationReview').hidden&&!q('openCard').hasAttribute('href'),'duplicate contact');assertScrubbed();submit();assert(signupCalls().length===1,'duplicate replay');checks.push('existing phone never returns a private card or automatically retries');
 await open();fill();qa.nextSignup={status:429,body:{retry_after:1}};submit();await wait(()=>phase()==='ready'&&q('submit').disabled);submit();assert(signupCalls().length===1,'cooldown bypass');await wait(()=>!q('submit').disabled);assert(signupCalls().length===1,'auto retry');checks.push('rate-limit countdown requires a fresh manual submission');
 await open();fill();qa.nextSignup={status:429,body:{retry_after:'<script>NaN</script>'}};submit();await wait(()=>signupCalls().length===1&&phase()==='ready');assert(q('submit').disabled&&!q('status').textContent.includes('NaN')&&!q('status').textContent.includes('<script>'),'retry metadata');checks.push('malformed retry metadata cannot inject text or unlock immediately');
 await open();fill();qa.nextSignup={network:true};submit();await wait(()=>phase()==='blocked');assert(marker()&&noSecret(marker()),'uncertain marker');const writes=signupCalls().length;dispatchEvent(new PopStateEvent('popstate'));await wait(()=>phase()==='blocked');assert(signupCalls().length===writes&&!q('openCard').hasAttribute('href'),'restored marker replay');checks.push('restored non-sensitive uncertainty marker blocks automatic replay');
 assert(document.activeElement===q('reviewHeading'),'review heading focus');
 q('resetRegistration').click();assert(q('registrationResetDialog').open&&document.activeElement===q('cancelRegistrationReset'),'safe initial focus');
 const modalBounds=q('registrationResetDialog').getBoundingClientRect();
 assert(modalBounds.left>=0&&modalBounds.right<=innerWidth+1&&modalBounds.top>=0&&modalBounds.bottom<=innerHeight+1,'confirmation fits viewport');
 q('cancelRegistrationReset').click();assert(phase()==='blocked'&&!q('registrationResetDialog').open&&document.activeElement===q('resetRegistration')&&marker(),'cancel preserves marker and restores focus');
 q('resetRegistration').click();q('confirmRegistrationReset').click();assert(phase()==='ready'&&!q('registrationResetDialog').open&&!q('consent').checked&&!marker()&&document.activeElement===q('fullName'),'explicit reset');
 checks.push('new registration after uncertainty requires acknowledgment and fresh consent');
 for(const result of [{status:500},{status:201,malformed:true},{status:201,body:{success:true,public_token:'bad'}}]){await open();fill();qa.nextSignup=result;submit();await wait(()=>phase()==='blocked');assert(!q('openCard').hasAttribute('href')&&signupCalls().length===1,'invalid success');assertScrubbed();}checks.push('server errors malformed responses and missing credentials remain uncertain');
 await open();fill();qa.nextSignup={hold:true};submit();await wait(()=>phase()==='blocked');assert(qa.aborts===1&&marker(),'deadline');checks.push('registration deadline aborts transport without claiming database rollback');
 const storage=Object.getOwnPropertyDescriptor(window,'sessionStorage');
 try{
  Object.defineProperty(window,'sessionStorage',{configurable:true,get(){throw new DOMException('Disabled','SecurityError')}});
  await open();fill();qa.nextSignup={network:true};submit();await wait(()=>phase()==='blocked');
  const store=new URL(location.href).searchParams.get('store');
  assertScrubbed();
  dispatchEvent(new PopStateEvent('popstate'));await wait(()=>phase()!=='loading');
  assert(phase()==='blocked'&&signupCalls().length===1,'denied storage lost uncertain outcome');
  await open();assert(phase()==='ready','unrelated store blocked');
  await open('',store);assert(phase()==='blocked','return to previous store lost review');
  q('resetRegistration').click();q('confirmRegistrationReset').click();
  assert(phase()==='ready'&&!q('consent').checked&&!signupCalls().length,'explicit review starts empty');
  fill();submit();await wait(()=>phase()==='complete');
  dispatchEvent(new PageTransitionEvent('pagehide'));
  dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));await wait(()=>phase()!=='loading');
  assert(phase()==='blocked'&&signupCalls().length===1,'completed registration lost during history restoration');
  assertScrubbed();
 }finally{Object.defineProperty(window,'sessionStorage',storage)}
 checks.push('denied storage keeps review scoped to the store and clears form details');
 await open();qa.nextProfile={status:503,body:{error:'PRIVATE_PROFILE_DIAGNOSTIC'}};dispatchEvent(new PopStateEvent('popstate'));await wait(()=>phase()==='profile-error');assert(q('form').hidden&&q('enrollmentBrand').hidden&&!q('status').textContent.includes('PRIVATE_'),'profile error');q('retryProfile').click();await wait(()=>phase()==='ready');checks.push('profile error clears branding and recovers with manual retry');
 await open('&ref=not-a-code');fill();submit();assert(signupCalls().length===0&&!q('skipReferral').hidden,'invalid invite');q('skipReferral').click();assert(!new URL(location.href).searchParams.has('ref'),'skip URL');submit();await wait(()=>phase()==='complete');assert(!('referral_code' in signupCalls()[0].body),'skipped invite sent');checks.push('invalid referral can be explicitly removed before signup');
 await open('&ref='+'A'.repeat(32));fill();submit();await wait(()=>phase()==='complete');assert(signupCalls()[0].body.referral_code==='a'.repeat(32),'valid referral');checks.push('valid referral forwarded without changing the public signup contract');
 await open();fill();const oldSlug=new URL(location.href).searchParams.get('store');qa.nextSignup={hold:true,ignoreAbort:true};submit();const release=qa.holds.shift();history.pushState(null,'','/register.html?store=qa-new-'+(++sequence));dispatchEvent(new PopStateEvent('popstate'));await wait(()=>phase()==='ready');release();await new Promise(r=>setTimeout(r,20));assert(phase()==='ready'&&!q('openCard').hasAttribute('href')&&sessionStorage.getItem('velora-enrollment-state:'+oldSlug),'late response');checks.push('late response from previous store cannot reveal a card in new context');
 await open();fill();submit();await wait(()=>phase()==='complete');dispatchEvent(new PageTransitionEvent('pagehide'));assert(!q('openCard').hasAttribute('href')&&q('result').hidden&&q('phone').value==='','pagehide');dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));await wait(()=>phase()==='blocked');assert(signupCalls().length===1&&!q('openCard').hasAttribute('href'),'restore replay');checks.push('restored page scrubs private links and does not create another membership');
 await open();qa.profile.store_name='<img src=x onerror=alert(1)>'.repeat(5);qa.profile.branding.program_title='X'.repeat(80);qa.profile.branding.reward_text='<script>PRIVATE</script>';qa.profile.logo_url='javascript:alert(1)';qa.profile.branding.layout='cover';qa.profile.branding.cover_url='https://user:password@example.invalid/image';dispatchEvent(new PopStateEvent('popstate'));await wait(()=>phase()==='ready');assert(!q('storeName').querySelector('img')&&!q('enrollmentLogo').hasAttribute('src')&&!q('enrollmentCover').hasAttribute('src'),'untrusted content');assert(document.documentElement.scrollWidth<=innerWidth+1,'horizontal overflow');checks.push('untrusted labels and image URLs remain inert and long labels fit viewport');
 await open();qa.nextProfile={hold:true};dispatchEvent(new PopStateEvent('popstate'));await wait(()=>phase()==='profile-error');assert(qa.aborts===1&&signupCalls().length===0,'profile timeout');q('retryProfile').click();await wait(()=>phase()==='ready');checks.push('profile deadline supports retry without registration side effects');
 assert(!qa.errors.length,qa.errors.join('; '));const out=document.createElement('pre');out.id='qa-result';out.textContent=JSON.stringify({success:true,viewport:innerWidth,checks});document.body.append(out);
}catch(error){const out=document.createElement('pre');out.id='qa-result';out.textContent=JSON.stringify({success:false,error:error.message,checks,errors:qa.errors});document.body.append(out);}
})();
