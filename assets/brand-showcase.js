/* Read-only illustrative cards. Zero backend connections, personal data or real QR tokens. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const samples=Object.freeze({
 points:Object.freeze({
  name:'5Roosters',logo:'5',title:'برنامج مكافآت العملاء',label:'POINTS',balance:'٥٠٠',
  cover:'مكافأة لكل وجبة',icon:'🍗',progress:'٥٠٠ نقطة',value:'≈ ٥٠ ج.م',
  reward:'مكافآت حسب شروط المطعم',
  footnote:'القيمة المعروضة مثال لحساب ٥٠٠ نقطة بمعدل ٠٫١٠ جنيه لكل نقطة؛ ليست محفظة أموال أو خصمًا تلقائيًا.',
  asideTitle:'نقاط للمطاعم والبراندات',
  asideCopy:'كل فاتورة مؤهلة بتضيف نقاط بعد اعتمادها. البراند يحدد معدل كسب النقاط وقيمة الاستبدال بشكل مستقل.',
  asideReward:'النقاط تتحول لقيمة مرجعية عند إعداد السعر. صرف المكافأة يحتاج تأكيد الكاشير.',
 }),
 stamps:Object.freeze({
  name:'سليم الحلاق',logo:'س',title:'كارت زيارات الحلاقة',label:'STAMPS',balance:'٣',
  cover:'زيارتك الجاية أقرب للمكافأة',icon:'✂️',progress:'٣ / ٨ ختم',
  value:'',reward:'حلاقة مجانية بعد ٨ أختام',
  footnote:'الختم يضاف عند تسجيل زيارة مؤهلة من الموظف. مسح QR أو تصوير الفاتورة وحده لا يمنح ختمًا تلقائيًا.',
  asideTitle:'أختام للحلاقين والخدمات المتكررة',
  asideCopy:'العميل يجمع ختمًا لكل زيارة مؤهلة يسجلها الكاشير. الهدف والمكافأة قابلان للتخصيص لكل نشاط.',
  asideReward:'مثال: ٨ أختام تمنح العميل حلاقة مجانية وفق قواعد النشاط.',
 })
});
function mockQr(){
 const qr=$('demo-qr');const overlay=qr.querySelector('.qr-overlay');
 // Decorative noise; it encodes no identity or content and must never be scanned.
 const piece=document.createDocumentFragment();
 for(let y=0;y<21;y++)for(let x=0;x<21;x++){
  const square=document.createElement('span');
  const finder=(cx,cy)=>{
   const dx=x-cx,dy=y-cy;
   if(dx>=0&&dx<7&&dy>=0&&dy<7){
    return dx===0||dy===0||dx===6||dy===6||(dx>=2&&dx<=4&&dy>=2&&dy<=4);
   }
   return null;
  };
  let on=finder(0,0);if(on===null)on=finder(14,0);if(on===null)on=finder(0,14);
  if(on===null)on=((x*31+y*17+x*y*11)%13)<6;
  if(on)square.className='black';
  piece.append(square);
 }
 qr.replaceChildren(piece,overlay);
}
function setCard(mode){
 if(!Object.hasOwn(samples,mode))return;
 const m=samples[mode];$('sample-card').dataset.mode=mode;
 const ids={ 'brand-name':m.name,'brand-logo':m.logo,'program-name':m.title,
  'balance-label':m.label,'balance-number':m.balance,'cover-text':m.cover,
  'cover-symbol':m.icon,'progress-value':m.progress,'money-value':m.value,
  'reward-value':m.reward,'card-disclaimer':m.footnote,'aside-title':m.asideTitle,
  'aside-copy':m.asideCopy,'aside-reward':m.asideReward};
 for(const [id,value] of Object.entries(ids))$(id).textContent=value;
 $('money-column').hidden=mode==='stamps';
 $('stamps-row').hidden=mode!=='stamps';
 $('stamps-row').replaceChildren();
 if(mode==='stamps'){
  for(let i=0;i<8;i++){
   const s=document.createElement('span');s.className='stamp'+(i<3?' filled':'');
   s.textContent=i<3?'✓':'○';s.setAttribute('aria-label',i<3?'ختم مكتسب':'ختم لم يكتسب');
   $('stamps-row').append(s);
  }
 }
 document.documentElement.style.setProperty('--paper',mode==='points'?'#f5e9df':'#e5f1ee');
 document.documentElement.style.setProperty('--ink',mode==='points'?'#35241e':'#143b38');
 document.documentElement.style.setProperty('--accent',mode==='points'?'#b86b38':'#1b7e72');
 document.documentElement.style.setProperty('--cover',mode==='points'?'#ae4328':'#276962');
 $('brand-logo').style.color=mode==='points'?'#7e341b':'#1b695f';
 for(const button of document.querySelectorAll('[data-program]'))
  button.setAttribute('aria-pressed',String(button.dataset.program===mode));
}
document.querySelectorAll('button[data-program]').forEach(button=>{
 button.addEventListener('click',()=>setCard(button.dataset.program));
});
mockQr();setCard('points');
})();
