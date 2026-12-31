(async()=>{
 const $=id=>document.getElementById(id),qa=window.__cashierQA,checks=[];
 const check=(v,label)=>{if(!v)throw Error(label);checks.push(label)};
 const wait=async test=>{
  for(let i=0;i<250;i++){if(test())return;await new Promise(r=>setTimeout(r,40))}
  throw Error('Mock POS did not become ready');
 };
 const output=document.createElement('pre');output.id='qa-result';
 try{
  await wait(()=>window.veloraEmployee?.branchReady&&$('cashierLogout'));
  await window.qaScan(qa.tokens.a);
  check(qa.log.filter(c=>c.name==='cashier-get-customer').length===1&&!qa.sales.size,'synthetic video QR decoded once without writing');
  await wait(()=>$('customerName').textContent==='QA Member One'&&!$('loadCustomer').disabled);
  const arabic=await window.qaReceipt('ar');
  check($('invoiceNumber').value===arabic&&$('invoiceTotal').value==='45.00'&&!qa.sales.size,'Arabic PNG read without automatic sale');
  $('resetInvoice').click();
  const ref=await window.qaReceipt();
  check(!qa.sales.size,'synthetic PNG recognized with no automatic sale');
  $('reviewReady').click();
  check(!$('approve').disabled,'review enables approval');
  $('approve').click();
  await wait(()=>qa.sales.size===1&&!$('loadCustomer').disabled);
  const body=qa.log.find(r=>r.name==='record-sale-transaction').body;
  check(body.reference_number===ref&&body.amount===45,'total and reference match pixels');
  check(Object.keys(body).sort().join(',')==='amount,branch_id,customer_id,reference_number,request_id,store_id','no photo or OCR transcript in payload');
  check(document.documentElement.scrollWidth<=innerWidth+1,'layout fits');
  $('resetInvoice').click();
  check(!$('preview').hasAttribute('src')&&!$('ocrText').textContent&&!$('invoiceNumber').value,'reset scrubs invoice');
  // Fault injection below is separate from the real engine check above.
  function select(file){
   const selection=new DataTransfer();selection.items.add(file);
   $('invoiceFile').files=selection.files;
   $('invoiceFile').dispatchEvent(new Event('change',{bubbles:true}));
  }
  $('manualInvoice').click();$('invoiceNumber').value='TEST-42';$('invoiceTotal').value='123';
  $('reviewReady').click();check(!$('approve').disabled,'replacement precondition');
  select(new File(['invalid'],'invalid.txt',{type:'text/plain'}));
  check($('approve').disabled&&!$('invoiceNumber').value&&!$('invoiceTotal').value,'invalid replacement clears previous approval');
  const png=await new Promise(r=>document.createElement('canvas').toBlob(r));
  const image=new File([png],'sample.png',{type:'image/png'});
  window.Tesseract={createWorker:async()=>{throw Error('private diagnostic')}};
  select(image);$('readInvoice').click();
  await wait(()=>!$('readInvoice').disabled);
  check(!$('preview').hidden&&$('preview').src.startsWith('blob:')&&!$('reviewReady').disabled&&
   $('ocrStatus').textContent.includes('يدويًا')&&!$('ocrStatus').textContent.includes('diagnostic'),'simulated worker failure allows manual review');
  let finish,terminated=0;
  window.Tesseract={createWorker:async()=>({
   recognize:()=>new Promise(r=>{finish=()=>r({data:{text:'Invoice Number: 1234\nTotal: 999'}})}),
   terminate:async()=>{terminated++}
  })};
  for(const action of ['resetInvoice','cashierLogout']){
   select(image);$('readInvoice').click();
   await wait(()=>finish);
   const release=finish;finish=null;
   $(action).click();await wait(()=>$('preview').getAttribute('src')===null);
   release();await new Promise(r=>setTimeout(r,50));
   check(!$('invoiceNumber').value&&!$('ocrText').textContent&&!$('invoiceTotal').value&&$('approve').disabled,
    'late simulated OCR discarded on '+action);
  }
  check(terminated===2&&qa.sales.size===1,'workers released and no extra writes');
  check(!qa.errors.length,'no script errors');
  output.textContent=JSON.stringify({success:true,checks});
 }catch(e){output.textContent=JSON.stringify({success:false,checks,error:e.message,errors:qa.errors})}
 document.body.append(output);
})();
