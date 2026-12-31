(async()=>{
 const $=id=>document.getElementById(id);
 const wait=async predicate=>{
  for(let n=0;n<340;n++){
   if(predicate())return;
   await new Promise(resolve=>setTimeout(resolve,50));
  }
  throw Error('Enrollment timeout');
 };
 const out=document.createElement('pre');
 out.id='qa-result';
 out.hidden=true;
 try{
  await wait(()=>!$('submit').disabled && !$('form').hidden);
  const pilot=new URLSearchParams(location.search).get('store')==='qa-pilot-store';
  if($('storeName').textContent!==(pilot?'QA Pilot Store':'QA Real POS Store'))throw Error('Store mismatch');
  if($('programName').textContent!==(pilot?'QA Pilot Club':'QA Club')||
     $('enrollmentBrand').style.getPropertyValue('--enroll-accent')!=='#A2B3C4')throw Error('Brand mismatch');
  $('fullName').value='QA Real Cashier Member';
  $('phone').value=innerWidth===390?'٠١٠٩٨٨٨٠٠٠٢':'01098880001';
  $('consent').checked=true;
  if(innerWidth===390){
   $('languageToggle').click();
   if(document.documentElement.lang!=='en'||!$('consent').checked||$('submit').textContent!=='Create my card')throw Error('Language switch');
  }
  const send=window.fetch.bind(window);
  const statuses=[];
  window.fetch=async (...args)=>{
   const response=await send(...args);
   if(String(args[0]).endsWith('/register-customer'))statuses.push(response.status);
   return response;
  };
  $('submit').click();
  await wait(()=>$('openCard').hasAttribute('href'));
  if(statuses.length!==1||statuses[0]!==201)throw Error('Expected one registration');
  const link=new URL($('openCard').href);
  if(link.origin!==location.origin || link.pathname!=='/card.html' || link.search!==(innerWidth===390?'?lang=en':'') ||
     !/^#token=[a-f0-9]{32}$/.test(link.hash) || $('phone').value || $('fullName').value)
   throw Error('Invalid handoff');
  out.textContent=JSON.stringify({success:true,token:link.hash.slice(7)});
 }catch{out.textContent=JSON.stringify({success:false});}
 document.body.append(out);
})();
