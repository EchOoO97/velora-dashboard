(async()=>{
'use strict';
const checks=[];const $=id=>document.getElementById(id);
const assert=(condition,reason)=>{if(!condition)throw Error(reason);checks.push(reason)};
const text=id=>$(id)?.textContent||'';
const visible=id=>getComputedStyle($(id)).display!=='none';
try{
 assert(document.querySelectorAll('[data-program]').length===2,'two merchant program choices');
 assert($('sample-card').dataset.mode==='points'&&text('brand-name')==='5Roosters','restaurant points sample initially visible');
 assert(text('balance-label')==='POINTS'&&text('balance-number')==='٥٠٠','points and customer sample balance displayed');
 assert(visible('money-column')&&text('money-value').includes('٥٠')&&text('money-value').includes('ج.م'),'illustrative EGP value is only on points card');
 assert(!visible('stamps-row'),'stamps are hidden for restaurant card');
 assert(text('card-disclaimer').includes('ليست محفظة أموال'),'cash-equivalent disclaimer is unambiguous');
 assert($('demo-qr').querySelectorAll('span').length===441&&text('demo-qr').includes('DEMO'),'large decorative code is non-functional');
 assert(document.querySelector('.mock-qr').textContent.includes('غير صالح للمسح'),'non-scannable QR warning visible');
 assert(!document.querySelector('input,form,[name=token]'),'no live registration or credentials');
 assert(!document.querySelector('a[href^="https:"],img[src^="https:"],script[src^="https:"]'),'no third-party resources in showcase');
 assert(document.querySelector('#switch-points').getAttribute('aria-pressed')==='true','points toggle state announced');
 $('switch-stamps').click();
 assert($('sample-card').dataset.mode==='stamps'&&text('brand-name')==='سليم الحلاق','barber stamp card selection');
 assert(text('balance-label')==='STAMPS'&&text('balance-number')==='٣','stamp number at top not old points');
 assert(!visible('money-column')&&text('money-value')==='','no money value on stamps');
 assert(visible('stamps-row')&&$('stamps-row').children.length===8,'eight stamp targets');
 assert($('stamps-row').querySelectorAll('.filled').length===3,'exactly three earned stamps');
 assert(text('progress-value')==='٣ / ٨ ختم'&&text('reward-value').includes('حلاقة مجانية'),'stamp progress and reward visible');
 assert($('switch-stamps').getAttribute('aria-pressed')==='true'&&$('switch-points').getAttribute('aria-pressed')==='false','stamps toggle state announced');
 assert(text('card-disclaimer').includes('لا يمنح ختمًا تلقائيًا'),'stamp eligibility disclaimer shown');
 $('switch-points').click();
 assert($('sample-card').dataset.mode==='points'&&visible('money-column')&&!visible('stamps-row'),'returning to points fully resets stamp UI');
 assert(document.documentElement.scrollWidth<=window.innerWidth+1,'layout fits mobile and desktop viewport');
 const p=document.createElement('pre');p.id='qa-result';p.textContent=JSON.stringify({success:true,checks});document.body.append(p);
}catch(e){
 const p=document.createElement('pre');p.id='qa-result';p.textContent=JSON.stringify({success:false,error:e.message,checks});document.body.append(p);
}
})();