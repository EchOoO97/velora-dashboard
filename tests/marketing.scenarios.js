(async()=>{
 const checks=[],errors=[];window.addEventListener('error',e=>errors.push(String(e.message)));
 const $=id=>document.getElementById(id);
 const assert=(ok,label)=>{if(!ok)throw Error(label);checks.push(label)};
 const get=()=>({name:$('previewName').textContent,mode:$('previewCard').dataset.mode,reward:$('previewReward').textContent});
 try{
 assert(document.querySelector('h1')?.textContent.includes('زيارة'),'marketing headline');
 assert(!!$('designForm')&&!!$('previewCard'),'designer and card live');
 assert(get().mode==='points'&&$('balanceValue').textContent==='250','default points preset');
 assert(!$('previewStamps').hidden===false,'stamps initially hidden');
 document.querySelector('[data-preset="barber"]').click();
 assert(get().mode==='stamps','barber preset selects stamps');
 assert(get().name.includes('سليم'),'barber brand populated');
 assert(get().reward.includes('حلاقة'),'barber reward populated');
 assert($('balanceValue').textContent==='4/6','stamp counter');
 assert(!$('previewStamps').hidden,'stamp circles displayed');
 document.querySelector('[data-preset="restaurant"]').click();
 assert(get().mode==='points','restaurant preset switches to points');
 assert(get().name.includes('5 Roosters'),'restaurant name populated');
 $('brandName').value='<img src=x onerror=alert(1)>';
 $('brandName').dispatchEvent(new Event('input',{bubbles:true}));
 assert(get().name.includes('<img')&&!$('previewCard').querySelector('img'),'designer uses safe text not HTML parsing');
 assert(!$('previewStamps').hidden===false,'points hides stamps again');
 $('bgColor').value='#336699';$('bgColor').dispatchEvent(new Event('input',{bubbles:true}));
 assert($('previewCard').style.getPropertyValue('--card')==='#336699','brand color reflected');
 $('accentColor').value='#aabbcc';$('accentColor').dispatchEvent(new Event('change',{bubbles:true}));
 assert($('previewCard').style.getPropertyValue('--cardAccent')==='#aabbcc','accent color reflected');
 assert(!document.querySelector('form[action]'),'no fake checkout/contact form');
 assert(!document.querySelector('a[href^="http"]'),'no external outbound marketing links');
 assert(!document.querySelector('input[type="tel"]'),'does not collect customer phone');
 assert($('previewCard').textContent.includes('QR تجريبي غير قابل للمسح'),'demo QR clearly non-functional');
 assert(document.documentElement.scrollWidth<=innerWidth+1,'no horizontal viewport overflow');
 if(innerWidth===390){
  $('menuToggle').click();
  assert($('menuToggle').getAttribute('aria-expanded')==='true'&&$('nav').classList.contains('open'),'mobile menu opens accessibly');
  $('nav').querySelector('a[href="#designer"]').click();
  assert($('menuToggle').getAttribute('aria-expanded')==='false','mobile menu closes after navigation');
 }else{
  assert(getComputedStyle($('menuToggle')).display==='none','desktop navigation shown');
 }
 assert(errors.length===0,'no script errors');
 const out=document.createElement('pre');out.id='qa-result';out.textContent=JSON.stringify({success:true,checks,viewport:innerWidth});document.body.append(out);
 }catch(e){const out=document.createElement('pre');out.id='qa-result';out.textContent=JSON.stringify({success:false,error:e.message,checks,errors});document.body.append(out)}
})();