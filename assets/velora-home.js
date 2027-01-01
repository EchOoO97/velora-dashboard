(()=>{'use strict';
const byId=id=>document.getElementById(id);
const form=byId('designForm'),card=byId('previewCard'),menu=byId('menuToggle'),nav=byId('nav');
if(!form||!card||!menu||!nav)return;
const presets={
 cafe:{name:'BUNN',reward:'مشروب مجاني بعد ٦ أختام',mode:'stamps',bg:'#093f34',accent:'#f6c184',cover:'قهوة على حسابنا'},
 retail:{name:'دار',reward:'هدية بعد ٦ زيارات ومكافآت بالنقاط',mode:'hybrid',bg:'#42234a',accent:'#f5c99f',cover:'كل زيارة بتفرق'},
 restaurant:{name:'5 Roosters (نموذج توضيحي)',reward:'مكافآت حسب قواعد المطعم',mode:'points',bg:'#174b39',accent:'#e5bf7b',cover:'كل وجبة\nلها مكافأة'},
 barber:{name:'سليم الحلاق (نموذج توضيحي)',reward:'حلاقة مجانية بعد 6 زيارات مؤهلة',mode:'stamps',bg:'#10482f',accent:'#e0c487',cover:'الزيارة الجاية\nأقرب للمكافأة'}
};
const cleanName=text=>String(text||'').trim().slice(0,36)||'اسم البراند';
const cleanReward=text=>String(text||'').trim().slice(0,75)||'مكافأة من اختيارك';
const modes={
 points:{title:'Points / نقاط',hint:'مثال للتجربة: كل جنيه في الفاتورة بيضيف نقطة. إنت بتحدد معدّل الكسب لمتجرك.'},
 stamps:{title:'Stamps / أختام',hint:'جرّب تضيف ختم لكل زيارة مؤهلة. في المثال ده المكافأة بعد ٦ أختام.'},
 hybrid:{title:'Hybrid / نقاط وأختام',hint:'جرّب فاتورة بنقطة لكل جنيه، وبعدها ضيف ختم لو الزيارة مؤهلة. الرصيدين مستقلين.'}
};
const selectedMode=()=>Object.hasOwn(modes,form.elements.mode.value)?form.elements.mode.value:'points';
let points=250,stamps=4;
const goal=()=>Math.max(2,Math.min(12,Number(byId("stampGoal").value)||6));
const mark=()=>byId("stampMark").value==="brand"?(Array.from(cleanName(byId("brandName").value))[0]||"V"):byId("stampMark").value;
const palettes={emerald:["#123d35","#edc785"],espresso:["#38251f","#eda86c"],navy:["#202657","#b5bcff"],rose:["#fbe3ea","#9e285d"]};
function drawTrial(message=''){
 const mode=selectedMode(),hasPoints=mode!=='stamps',hasStamps=mode!=='points';
 const target=goal();
 stamps=Math.min(stamps,target);
 const progress=stamps.toLocaleString('ar-EG')+' من '+target.toLocaleString('ar-EG')+' أختام';
 byId('stampOptions').hidden=!hasStamps;
 byId('goalReadout').textContent=String(target);
 byId('balanceLabel').textContent=hasPoints?'POINTS':'STAMPS';
 byId('balanceValue').textContent=hasPoints?String(points):stamps+'/'+target;
 byId('progressLabel').textContent=hasStamps?'أختامك':'رصيدك';
 byId('progressValue').textContent=hasStamps?progress:points.toLocaleString('ar-EG')+' نقطة';
 const grid=byId('previewStamps');
 grid.hidden=!hasStamps;
 grid.replaceChildren(...Array.from({length:target},(_,i)=>{
  const circle=document.createElement('span');
  circle.textContent=i<stamps?mark():'○';
  circle.classList.toggle('empty',i>=stamps);
  return circle;
 }));
 grid.setAttribute('aria-label',progress+' (معاينة)');
 byId('trialRedeem').textContent='استبدال '+target.toLocaleString('ar-EG')+' أختام';
 byId('trialSale').hidden=!hasPoints;
 byId('trialStamp').hidden=!hasStamps||stamps===target;
 byId('trialRedeem').hidden=!hasStamps||stamps!==target;
 const balances=[];
 if(hasPoints)balances.push(points.toLocaleString('ar-EG')+' نقطة');
 if(hasStamps)balances.push(stamps===target?'المكافأة جاهزة للاستبدال':progress);
 byId('trialStatus').textContent=[message,...balances].filter(Boolean).join(' · ');
}
function resetTrial(){points=250;stamps=Math.min(4,goal()-1);drawTrial()}
byId('trialReset').onclick=resetTrial;
byId('trialSale').onclick=()=>{
 if(selectedMode()==='stamps')return;
 points+=50;drawTrial('اتضافت ٥٠ نقطة');
};
byId('trialStamp').onclick=()=>{
 if(selectedMode()==='points'||stamps>=goal())return;
 stamps++;drawTrial('اتضاف ختم');
 if(stamps===goal())byId('trialRedeem').focus({preventScroll:true});
};
byId('trialRedeem').onclick=()=>{
 if(selectedMode()==='points'||stamps!==goal())return;
 stamps=0;drawTrial('تم استبدال الأختام');byId('trialStamp').focus({preventScroll:true});
};
// Decode only local raster files. Neither their names nor their bytes enter the sales brief.
function artwork(key,fit){
 const field=byId(key+'File'),canvas=byId(key+'Art'),clear=byId(key==='logo'?'clearLogo':'clearCover');
 const message=byId('artMessage');
 let version=0,bitmap=null;
 function paint(){
  if(!bitmap)return;
  const {width:w,height:h}=canvas;
  const ratio=fit(w/bitmap.width,h/bitmap.height),width=bitmap.width*ratio,height=bitmap.height*ratio;
  const x=key==='cover'?Number(byId('coverX').value)/100:.5,y=key==='cover'?Number(byId('coverY').value)/100:.5;
  const ctx=canvas.getContext('2d');ctx.clearRect(0,0,w,h);
  ctx.drawImage(bitmap,(w-width)*x,(h-height)*y,width,height);
 }
 function reset(){
  version++;bitmap?.close();bitmap=null;
  field.value='';canvas.hidden=clear.hidden=true;
  canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
  if(key==='logo')byId('symbol').hidden=false;
  if(key==='cover'){byId('coverPosition').hidden=true;byId('coverX').value=byId('coverY').value='50';}
  message.textContent='';
 }
 clear.onclick=reset;
 if(key==='cover'){
  for(const id of ['coverX','coverY'])byId(id).addEventListener('input',paint);
  byId('centerCover').addEventListener('click',()=>{byId('coverX').value=byId('coverY').value='50';paint();});
 }
 field.addEventListener('change',async()=>{
  const file=field.files[0];if(!file)return;
  field.value='';
  const ticket=++version;
  let next;
  try{
   if(!['image/png','image/jpeg','image/webp'].includes(file.type)||!file.size||file.size>4*1024*1024)throw Error();
   message.textContent='جارٍ تجهيز الصورة…';
   next=await createImageBitmap(file);
   if(version!==ticket)return;
   if(!next.width||!next.height||next.width*next.height>40000000)throw Error();
   bitmap?.close();bitmap=next;next=null;
   if(key==='cover'){byId('coverX').value=byId('coverY').value='50';byId('coverPosition').hidden=false;}
   paint();canvas.hidden=clear.hidden=false;
   if(key==='logo')byId('symbol').hidden=true;
   message.textContent='الصورة ظهرت في المعاينة.';
  }catch{
   if(ticket===version)message.textContent='تعذّر فتح الصورة الجديدة. اختر PNG أو JPG أو WebP سليمة حتى ٤ ميجا؛ التصميم السابق محفوظ.';
  }finally{next?.close();}
 });
 return reset;
}
const resetLogo=artwork('logo',Math.min),resetCover=artwork('cover',Math.max);

function exportSample(){
 const png=document.createElement('canvas');
 png.width=1080;png.height=1200;
 const ctx=png.getContext('2d');
 const logo=byId('logoArt'),cover=byId('coverArt');
 const bg=byId('bgColor').value,accent=byId('accentColor').value;
 function rect(color,x,y,w,h){
  ctx.fillStyle=color;ctx.fillRect(x,y,w,h);
 }
 function label(value,x,y,size,width,color='#fff',align='right'){
  ctx.textAlign=align;ctx.direction='rtl';ctx.fillStyle=color;
  ctx.font='650 '+size+'px Alexandria, Tahoma, sans-serif';
  ctx.fillText(value,x,y,width);
 }
 rect(bg,0,0,1080,1200);
 rect('#ffffff',0,0,1080,218);
 if(!logo.hidden)ctx.drawImage(logo,876,34,150,150);
 else label('V.',947,141,75,140,'#103e31','center');
 label(cleanName(byId('brandName').value),844,106,55,790,'#103e31');
 label(modes[selectedMode()].title,844,168,32,790,'#345a4b');
 if(!cover.hidden)ctx.drawImage(cover,0,218,1080,324);
 rect('#0007',0,218,1080,324);
 byId('previewCover').textContent.split('\n').forEach((line,i)=>label(line,1000,370+i*86,65,910));
 rect('#0008',0,542,1080,540);
 rect(accent,0,542,1080,14);
 const mode=selectedMode();
 if(mode!=='stamps')label(points.toLocaleString('ar-EG')+' نقطة',1000,666,58,920);
 if(mode!=='points'){
  for(let i=0;i<goal();i++){
   const x=926-(i%6)*155,y=(mode==='stamps'?665:735)+Math.floor(i/6)*94;
   ctx.beginPath();ctx.arc(x,y,40,0,Math.PI*2);
   ctx.fillStyle=i<stamps?accent:'#ffffff25';ctx.fill();
   ctx.lineWidth=3;ctx.strokeStyle='#fff';ctx.stroke();
   label(i<stamps?mark():String(i+1),x,y+13,34,63,i<stamps?ink(accent):'#fff','center');
  }
 }
 label('المكافأة',1000,901,35,910);
 const reward=cleanReward(byId('rewardText').value);
 const cut=reward.length>40?(reward.lastIndexOf(' ',40)>15?reward.lastIndexOf(' ',40):40):reward.length;
 label(reward.slice(0,cut),1000,974,45,920);
 label(reward.slice(cut).trim(),1000,1040,45,920);
 rect('#fff',0,1080,1080,120);
 label('VELORA  ·  تصميم تجريبي غير صالح للاستخدام عند الكاشير',540,1155,35,970,'#103e31','center');
 const link=document.createElement('a');
 link.href=png.toDataURL('image/png');link.download='Velora-design.png';link.click();
}
byId('saveDesign').onclick=async()=>{
 try{await document.fonts.ready;exportSample();byId('saveStatus').textContent='الصورة للتصميم فقط، من غير رمز عضوية.'}
 catch{byId('saveStatus').textContent='تعذّر تنزيل الصورة على المتصفح ده.'}
};
function ink(hex){
 const [r,g,b]=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
 return .2126*r+.7152*g+.0722*b>.179?'#101612':'#ffffff';
}

function draw(){
 const mode=selectedMode(),name=cleanName(byId('brandName').value),reward=cleanReward(byId('rewardText').value);
 const bg=byId('bgColor').value,accent=byId('accentColor').value;
 card.style.setProperty('--card',/^#[0-9a-f]{6}$/i.test(bg)?bg:'#174b39');
 card.style.setProperty('--cardAccent',/^#[0-9a-f]{6}$/i.test(accent)?accent:'#e5bf7b');
 card.style.color=ink(bg);
 card.style.setProperty('--symbol-ink',ink(accent));
 card.dataset.mode=mode;
 byId('previewName').textContent=name;byId('previewReward').textContent=reward;
 const sample=Object.values(presets).find(item=>item.name===name&&item.mode===mode);
 byId('previewCover').textContent=sample?sample.cover:mode==='stamps'?'كل زيارة\nتقربك للمكافأة':'كل مرة\nتفرق.';
 byId('modeHint').textContent=mode==='stamps'?'جرّب ختم لكل زيارة مؤهلة، والمكافأة بعد '+goal().toLocaleString('ar-EG')+' أختام.':modes[mode].hint;
 for(const choice of form.querySelectorAll('[data-palette]'))choice.setAttribute('aria-pressed',String(palettes[choice.dataset.palette].join() === [bg,accent].join()));
 byId('contactChannel')?.setAttribute('href','#');
 byId('copyFallback')?.remove();
 byId('copyResult').textContent='انسخ الملخص وشاركه مع فريق Velora عند طلب العرض.';
 drawTrial();
}
function preset(kind){
 const data=presets[kind];if(!data)return;
 resetLogo();resetCover();
 byId('stampGoal').value='6';byId('stampMark').value='✓';
 byId('brandName').value=data.name;byId('rewardText').value=data.reward;
 byId('bgColor').value=data.bg;byId('accentColor').value=data.accent;
 const radio=form.querySelector('input[name="mode"][value="'+data.mode+'"]');
 if(radio)radio.checked=true;
 resetTrial();
 draw();
}
for(const choice of form.querySelectorAll('[data-palette]'))choice.addEventListener('click',()=>{
 [byId('bgColor').value,byId('accentColor').value]=palettes[choice.dataset.palette];draw();
});
form.addEventListener('input',draw);
form.addEventListener('change',draw);
for(const button of form.querySelectorAll('[data-preset]'))button.addEventListener('click',()=>preset(button.dataset.preset));
form.addEventListener('submit',event=>event.preventDefault());
function brief(){
 return ['VELORA — معاينة تصميم كارت (غير فعّال)','اسم البراند: '+cleanName(byId('brandName').value),
 'نظام الولاء: '+modes[selectedMode()].title,
 'المكافأة: '+cleanReward(byId('rewardText').value),
 ...(selectedMode()==='points'?[]:['عدد الأختام: '+goal(),'شكل الختم: '+mark()]),
 'لون الكارت: '+byId('bgColor').value,'اللون المميز: '+byId('accentColor').value,
 'ده تصميم تجريبي، ومش طلب اشتراك أو كارت عميل حقيقي.'].join('\n');
}
const salesLink=byId('contactChannel'),salesNotice=byId('contactChannelNotice');
if(salesLink&&salesNotice){
 const whatsapp=salesLink.dataset.whatsapp||'';
 const email=salesLink.dataset.email||'';
 const validPhone=/^20(?:10|11|12|15)[0-9]{8}$/.test(whatsapp);
 const validEmail=email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
 if(validPhone||validEmail){
  salesLink.hidden=false;salesNotice.hidden=false;
  salesLink.textContent=validPhone?'اطلب عرض السعر عبر واتساب ↗':'اطلب عرض السعر عبر البريد ↗';
  salesLink.addEventListener('click',event=>{
   if(!validPhone&&!validEmail){event.preventDefault();return;}
   // The current design brief is shared only after the visitor clicks.
   const message='أرغب في عرض سعر خاص من Velora.\n\n'+brief();
   const target=validPhone?'https://wa.me/'+whatsapp+'?text='+encodeURIComponent(message):
    'mailto:'+email+'?subject='+encodeURIComponent('طلب عرض سعر Velora')+'&body='+encodeURIComponent(message);
   salesLink.href=target;
  });
 }
}
byId('copyBrief').addEventListener('click',async()=>{
 const text=brief(),status=byId('copyResult');
 try{
  if(!navigator.clipboard||typeof navigator.clipboard.writeText!=='function')throw Error('Clipboard unavailable');
  await navigator.clipboard.writeText(text);
  if(text!==brief())return;
  status.textContent='تم نسخ تفاصيل التصميم. ابعتها لفريق Velora من وسيلة التواصل اللي تختارها.';
 }catch(_){
  if(text!==brief())return;
  status.textContent='المتصفح منع النسخ التلقائي. تقدر تحدد وتنسخ التفاصيل من المربع اللي ظهر.';
  let box=byId('copyFallback');
  if(!box){box=document.createElement('textarea');box.id='copyFallback';box.setAttribute('aria-label','تفاصيل التصميم للنسخ');box.rows=8;box.readOnly=true;box.style.width='100%';box.style.marginTop='12px';status.after(box);}
  box.value=text;box.focus();box.select();
 }
});
menu.addEventListener('click',()=>{
 const expanded=menu.getAttribute('aria-expanded')==='true';
 menu.setAttribute('aria-expanded',String(!expanded));
 menu.setAttribute('aria-label',expanded?'فتح القائمة':'إغلاق القائمة');
 nav.classList.toggle('open',!expanded);
});
nav.addEventListener('click',event=>{if(event.target.closest('a')){nav.classList.remove('open');menu.setAttribute('aria-expanded','false');menu.setAttribute('aria-label','فتح القائمة');}});
for(const link of document.querySelectorAll('[data-example]')){
 link.addEventListener('click',()=>preset(link.dataset.example));
}

// The landing-page example is independent of the designer and of issued cards.
const coffeeSlots=byId('coffeeStamps'),action=byId('coffeeAction');
let visits=4;
function paintVisits(){
 coffeeSlots.replaceChildren();
 for(let index=0;index<6;index++){
  const slot=document.createElement('span');
  if(index<visits){
   slot.className='collected';
   slot.innerHTML='<svg viewBox="0 0 24 24" width="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 9h14v5a6 6 0 01-6 6H9a6 6 0 01-6-6zM17 10h2a3 3 0 010 6h-2M6 3v2m4-2v2m4-2v2"/></svg>';
  }else slot.textContent=index+1;
  coffeeSlots.append(slot);
 }
 byId('stampCount').textContent=visits+' / 6';
 byId('coffeeStatus').textContent=['فاضل ختمين على مكافأتك','ختم واحد وتاخد مشروبك','مبروك، مشروبك المجاني جاهز!'][visits-4];
 action.textContent=visits===6?'↻ جرّب من الأول':'＋ أضف ختم تجريبي';
}
action.addEventListener('click',()=>{
 visits=visits===6?4:visits+1;
 paintVisits();
});
paintVisits();
draw();
})();
