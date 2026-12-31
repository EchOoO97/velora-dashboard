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
  const scan=document.getElementById('showMemberQR');
  const dialog=document.getElementById('scanDialog');
  const openScan=()=>{
   scan.click();
   const image=dialog.querySelector('#qrcode img');
   const canvas=dialog.querySelector('#qrcode canvas');
   const visible=image?.getBoundingClientRect().width?image:canvas;
   const rect=visible.getBoundingClientRect();
   if(!dialog.open||!window.checkMemberQR()||rect.width<170||
      rect.left<0||rect.right>innerWidth||rect.top<0||rect.bottom>innerHeight||
      Math.abs(rect.width-rect.height)>1)throw Error('Scan view QR geometry or content');
  };
  openScan();
  location.hash='token='+'cd34'.repeat(8);
  await wait(window.checkMemberQR);
  if(dialog.open||!document.querySelector('#qrPanel #qrcode'))throw Error('Old scan dialog survived rotation');
  openScan();
  window.fetch=async()=>new Response('{}',{status:410});
  document.getElementById('scanRefresh').click();
  await wait(()=>document.getElementById('error').style.display==='block');
  const host=document.getElementById('qrcode');
  result.textContent=JSON.stringify({success:!dialog.open&&scan.hidden&&!host.children.length&&!host.hasAttribute('title')});
 }catch{result.textContent='{"success":false}';}
 document.body.append(result);
})();
