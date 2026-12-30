(async()=>{
 const result=document.createElement('pre');
 result.id='qa-result';
 const wait=async predicate=>{
  for(let n=0;n<100;n++){
   if(predicate())return;
   await new Promise(resolve=>setTimeout(resolve,30));
  }
  throw Error('QR state timeout');
 };
 try{
  await wait(window.checkMemberQR);
  location.hash='token='+'cd34'.repeat(8);
  await wait(window.checkMemberQR);
  window.fetch=async()=>new Response('{}',{status:410});
  document.getElementById('refreshCard').click();
  await wait(()=>document.getElementById('error').style.display==='block');
  const host=document.getElementById('qrcode');
  result.textContent=JSON.stringify({success:!host.children.length&&!host.hasAttribute('title')});
 }catch{result.textContent='{"success":false}';}
 document.body.append(result);
})();
