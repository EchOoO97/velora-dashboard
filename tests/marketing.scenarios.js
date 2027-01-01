(async()=>{
 const checks=[],errors=[];window.addEventListener('error',e=>errors.push(String(e.message)));
 const $=id=>document.getElementById(id);
 const assert=(ok,label)=>{if(!ok)throw Error(label);checks.push(label)};
 const get=()=>({name:$('previewName').textContent,mode:$('previewCard').dataset.mode,reward:$('previewReward').textContent});
 try{
 await document.fonts.ready;
 const faces=await document.fonts.load('750 36px Alexandria','كل زيارة');
 assert(faces.length>0&&faces.every(face=>face.status==='loaded')&&getComputedStyle(document.querySelector('h1')).fontFamily.includes('Alexandria'),'local Arabic variable font actually loaded');
 assert(document.querySelector('h1')?.textContent.includes('زيارة'),'marketing headline');
 assert(document.documentElement.scrollWidth<=innerWidth+1,'initial page fits viewport with Arabic font loaded');
 const headline=document.querySelector('h1').getBoundingClientRect();
 assert(headline.left>=-1&&headline.right<=innerWidth+1&&headline.height>0,'Arabic headline fits its viewport');
 $('brandName').focus();assert(document.activeElement===$('brandName'),'designer input supports keyboard focus');
 assert(getComputedStyle($('brandName')).fontFamily.includes('Alexandria'),'Arabic typography also used in designer fields');
 assert(!!$('designForm')&&!!$('previewCard'),'designer and card live');
 assert(get().mode==='points'&&$('balanceValue').textContent==='250','default points preset');
 assert($('stampOptions').hidden,'points does not show stamp settings');
 document.querySelector('[data-preset="cafe"]').click();
 $('stampGoal').value='8';$('stampGoal').dispatchEvent(new Event('input',{bubbles:true}));
 $('stampMark').value='★';$('stampMark').dispatchEvent(new Event('change',{bubbles:true}));
 assert(!$('stampOptions').hidden&&$('previewStamps').children.length===8&&$('previewStamps').firstElementChild.textContent==='★'&&$('balanceValue').textContent==='4/8','custom stamp goal and mark reflect in preview');
 document.querySelector('[data-palette="navy"]').click();
 assert($('bgColor').value==='#202657'&&document.querySelector('[data-palette="navy"]').getAttribute('aria-pressed')==='true','palette updates state and selection');
 document.querySelector('[data-preset="restaurant"]').click();
 assert(!$('previewStamps').hidden===false,'stamps initially hidden');
 $('coffeeAction').click();
 assert($('coffeeStamps').querySelectorAll('.collected').length===5,'first visit adds one stamp');
 $('coffeeAction').click();
 assert($('stampCount').textContent==='6 / 6'&&$('coffeeStatus').textContent.includes('جاهز'),'sample reward unlocked');
 $('coffeeAction').click();
 assert($('stampCount').textContent==='4 / 6'&&$('balanceValue').textContent==='250','reset example without changing designer');
 for(const [example,mode] of [['cafe','stamps'],['retail','hybrid'],['restaurant','points']]){
  document.querySelector('[data-example="'+example+'"]').click();
  assert(get().mode===mode,'open '+example+' in the designer');
 }
 const canvas=document.createElement('canvas');
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
 const choose=async(key,file)=>{
  const field=$(key+'File'),data=new DataTransfer();
  data.items.add(file);field.files=data.files;
  field.dispatchEvent(new Event('change',{bubbles:true}));
  for(let i=0;i<80&&$(key+'Art').hidden;i++)await new Promise(r=>setTimeout(r,10));
 };
 for(const key of ['logo','cover']){
  await choose(key,new File([blob],key+'.png',{type:'image/png'}));
  assert(!$(key+'Art').hidden,'decoded local '+key+' without network');
 }
 assert(!$('coverPosition').hidden,'cover position controls enabled after decode');
 $('coverX').value='0';$('coverX').dispatchEvent(new Event('input',{bubbles:true}));
 $('centerCover').click();assert($('coverX').value==='50'&&$('coverY').value==='50','center cover resets offsets');
 await choose('cover',new File(['broken'],'broken.png',{type:'image/png'}));
 for(let i=0;i<80&&!$('artMessage').textContent.includes('السابق');i++)await new Promise(r=>setTimeout(r,10));
 assert(!$('coverArt').hidden&&$('artMessage').textContent.includes('السابق'),'invalid replacement preserves previous image');
 const original=HTMLAnchorElement.prototype.click;
 let png;
 try{
  HTMLAnchorElement.prototype.click=function(){png=this.href};
  $('saveDesign').click();
  for(let i=0;i<100&&!png;i++)await new Promise(resolve=>setTimeout(resolve,20));
  assert(typeof png==='string'&&png.startsWith('data:image/png'),'export waits for loaded font and produces PNG');
 }finally{HTMLAnchorElement.prototype.click=original}
 const exported=new Image();exported.src=png;await exported.decode();
 assert(exported.width===1080&&exported.height===1200,'valid design PNG');
 $('clearLogo').click();
 assert($('logoArt').hidden&&!$('symbol').hidden,'remove local logo');
 document.querySelector('[data-preset="barber"]').click();
 assert($('coverArt').hidden,'presets discard unrelated artwork');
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
 document.querySelector('input[value="hybrid"]').click();
 const earned=()=>$('previewStamps').querySelectorAll('span:not(.empty)').length;
 assert(get().mode==='hybrid'&&!$('previewStamps').hidden&&earned()===4,'hybrid starts with both balances');
 $('trialSale').click();
 assert($('balanceValue').textContent==='300'&&earned()===4,'hybrid checkout does not stamp');
 $('trialStamp').click();
 assert(earned()===5&&$('trialRedeem').hidden,'insufficient stamp book');
 $('trialStamp').click();
 assert(earned()===6&&!$('trialRedeem').hidden&&$('trialStamp').hidden,'six stamps unlock redemption');
 $('trialRedeem').click();
 assert(earned()===0&&$('trialRedeem').hidden&&$('balanceValue').textContent==='300','stamp redemption preserves points');
 document.querySelector('input[value="stamps"]').click();
 $('trialSale').click();$('trialStamp').click();
 assert($('trialSale').hidden&&$('balanceValue').textContent==='1/6','stamps-only independent from sales');
 document.querySelector('input[value="hybrid"]').click();
 assert($('balanceValue').textContent==='300'&&earned()===1,'switching preserves balances');
 $('trialReset').click();
 assert($('balanceValue').textContent==='250'&&earned()===4&&get().name.includes('<img'),'reset affects only demo balances');
 Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('clipboard denied')}}});
 $('copyBrief').click();await new Promise(resolve=>setTimeout(resolve,10));
 assert($('copyFallback').value.includes('Hybrid / نقاط وأختام')&&!$('copyFallback').value.includes('250'),'manual brief includes mode without sample balance');
 const sales=$('contactChannel');
 const contactConfigured=!!sales.dataset.whatsapp||!!sales.dataset.email;
 if(contactConfigured){
  assert(!sales.hidden,'authorized contact CTA shown');
  assert(sales.getAttribute('href')==='#','no outbound address before visitor action');
  sales.addEventListener('click',event=>event.preventDefault(),{capture:true});
  sales.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));
  const target=sales.getAttribute('href');
  if(sales.dataset.whatsapp){
   assert(target.startsWith('https://wa.me/'+sales.dataset.whatsapp+'?text='),'WhatsApp target is fixed to authorized channel');
   const brief=decodeURIComponent(target.split('text=')[1]);
   assert(brief.includes('أرغب في عرض سعر خاص')&&brief.includes('اسم البراند: <img')&&brief.includes('لون الكارت: #336699'),'current edited design shared only on click');
  }else{
   assert(target.startsWith('mailto:'+sales.dataset.email+'?subject='),'email target only on click');
  }
  const url=new URL(target);
  assert((url.searchParams.get('text')||url.searchParams.get('body')).includes('Hybrid / نقاط وأختام'),'contact includes hybrid choice');
  assert(!$('contactChannelNotice').hidden,'visitor receives contact transfer disclosure');
 }else{
  assert(sales.hidden,'no contact CTA without configured official contact');
  assert($('contactChannelNotice').hidden,'do not promise contact without official channel');
 }
 assert(document.documentElement.scrollWidth<=innerWidth+1,'no horizontal viewport overflow');
 $('brandName').value='New brand';$('brandName').dispatchEvent(new Event('input',{bubbles:true}));
 assert(!$('copyFallback')&&sales.getAttribute('href')==='#','edits remove stale copy and outbound details');
 if(innerWidth<=960){
  $('menuToggle').click();
  assert($('menuToggle').getAttribute('aria-expanded')==='true'&&$('nav').classList.contains('open'),'mobile menu opens accessibly');
  $('nav').querySelector('a[href="#designer"]').click();
  assert($('menuToggle').getAttribute('aria-expanded')==='false','mobile menu closes after navigation');
 }else{
  assert(getComputedStyle($('menuToggle')).display==='none','desktop navigation shown');
 }
 $('language').click();
 assert(document.documentElement.dir==='ltr'&&$('heroTitle').textContent.includes('Make every visit')&&$('brandName').value==='New brand','English keeps design and switches direction');
 assert(document.documentElement.scrollWidth<=innerWidth+1,'English fits viewport');
 $('hex').value='#112233';$('hex').dispatchEvent(new Event('input',{bubbles:true}));
 assert($('rgbR').value==='17'&&$('bgColor').value==='#112233','HEX feeds RGB and preview');
 $('rgbB').value='255';$('rgbB').dispatchEvent(new Event('input',{bubbles:true}));
 assert($('hex').value==='#1122FF','RGB feeds HEX');
 $('currency').value='USD';$('currency').dispatchEvent(new Event('change'));
 assert($('billCurrency').value==='USD'&&$('billPrice').textContent.includes('12.00')&&$('pay').href==='https://buy.stripe.com/test_fixture','approved currency price and payment link');
 $('billCurrency').value='SAR';$('billCurrency').dispatchEvent(new Event('change'));
 assert($('currency').value==='SAR'&&$('pay').hidden&&!$('pay').hasAttribute('href')&&$('headlinePrice').textContent==='Custom quote','unset currency removes checkout');
 assert(!$('registration').checkValidity(),'merchant request requires contact');
 $('language').click();
 assert(document.documentElement.dir==='rtl'&&$('chosenName').textContent==='New brand'&&$('currency').value==='SAR','RTL returns with current selection');
 assert(errors.length===0,'no script errors');
 const out=document.createElement('pre');out.id='qa-result';out.textContent=JSON.stringify({success:true,checks,viewport:innerWidth});document.body.append(out);
 }catch(e){const out=document.createElement('pre');out.id='qa-result';out.textContent=JSON.stringify({success:false,error:e.message,checks,errors});document.body.append(out)}
})();