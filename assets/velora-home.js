(()=>{'use strict';
const byId=id=>document.getElementById(id);
const form=byId('designForm'),card=byId('previewCard'),menu=byId('menuToggle'),nav=byId('nav');
if(!form||!card||!menu||!nav)return;
const presets={
 restaurant:{name:'5 Roosters (نموذج توضيحي)',reward:'مكافآت حسب قواعد المطعم',mode:'points',bg:'#174b39',accent:'#e5bf7b',cover:'كل وجبة\nلها مكافأة'},
 barber:{name:'سليم الحلاق (نموذج توضيحي)',reward:'حلاقة مجانية بعد 6 زيارات مؤهلة',mode:'stamps',bg:'#10482f',accent:'#e0c487',cover:'الزيارة الجاية\nأقرب للمكافأة'}
};
const cleanName=text=>String(text||'').trim().slice(0,36)||'اسم البراند';
const cleanReward=text=>String(text||'').trim().slice(0,75)||'مكافأة من اختيارك';
const selectedMode=()=>form.elements.mode.value==='stamps'?'stamps':'points';
function draw(){
 const mode=selectedMode(),name=cleanName(byId('brandName').value),reward=cleanReward(byId('rewardText').value);
 const bg=byId('bgColor').value,accent=byId('accentColor').value;
 card.style.setProperty('--card',/^#[0-9a-f]{6}$/i.test(bg)?bg:'#174b39');
 card.style.setProperty('--cardAccent',/^#[0-9a-f]{6}$/i.test(accent)?accent:'#e5bf7b');
 card.dataset.mode=mode;
 byId('previewName').textContent=name;byId('previewReward').textContent=reward;
 byId('previewCover').textContent=mode==='stamps'?'كل زيارة\nتقربك للمكافأة':'كل مرة\nتفرق.';
 byId('balanceLabel').textContent=mode==='stamps'?'STAMPS':'POINTS';
 byId('balanceValue').textContent=mode==='stamps'?'4/6':'250';
 byId('progressLabel').textContent=mode==='stamps'?'أختامك':'رصيدك';
 byId('progressValue').textContent=mode==='stamps'?'٤ من ٦ أختام':'٢٥٠ نقطة';
 byId('previewStamps').hidden=mode!=='stamps';
}
function preset(kind){
 const data=presets[kind];if(!data)return;
 byId('brandName').value=data.name;byId('rewardText').value=data.reward;
 byId('bgColor').value=data.bg;byId('accentColor').value=data.accent;
 const radio=form.querySelector('input[name="mode"][value="'+data.mode+'"]');
 if(radio)radio.checked=true;
 draw();
}
form.addEventListener('input',draw);
form.addEventListener('change',draw);
for(const button of form.querySelectorAll('[data-preset]'))button.addEventListener('click',()=>preset(button.dataset.preset));
form.addEventListener('submit',event=>event.preventDefault());
function brief(){
 return ['VELORA — معاينة تصميم كارت (غير فعّال)','اسم البراند: '+cleanName(byId('brandName').value),
 'نظام الولاء: '+(selectedMode()==='stamps'?'Stamps / أختام':'Points / نقاط'),
 'المكافأة: '+cleanReward(byId('rewardText').value),
 'لون الكارت: '+byId('bgColor').value,'اللون المميز: '+byId('accentColor').value,
 'ده تصميم تجريبي، ومش طلب اشتراك أو كارت عميل حقيقي.'].join('\n');
}
const salesLink=byId('contactChannel'),salesNotice=byId('contactChannelNotice');
if(salesLink&&salesNotice){
 const whatsapp=salesLink.dataset.whatsapp||'';
 const email=salesLink.dataset.email||'';
 const validPhone=/^20(?:10|11|12|15)[0-9]{8}$/.test(whatsapp);
 const validEmail=email.length<=254&&/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email);
 if(validPhone||validEmail){
  salesLink.hidden=false;salesNotice.hidden=false;
  salesLink.textContent=validPhone?'اطلب عرض السعر عبر واتساب ↗':'اطلب عرض السعر عبر البريد ↗';
  salesLink.addEventListener('click',event=>{
   if(!validPhone&&!validEmail){event.preventDefault();return;}
   // The current design brief is shared only after the visitor clicks.
   const message='أرغب في عرض سعر خاص من Velora.\\n\\n'+brief();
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
  status.textContent='تم نسخ تفاصيل التصميم. ابعتها لفريق Velora من وسيلة التواصل اللي تختارها.';
 }catch(_){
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
draw();
})();