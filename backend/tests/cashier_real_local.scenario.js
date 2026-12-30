// Real Chrome against disposable LOCAL Supabase Auth + Edge + PostgreSQL.
// No mock Supabase client, fake server responses, camera, or production access.
(async()=>{
 const checks=[],errors=[];
 const stage=name=>console.log('VELORA_QA_STEP:'+name);
 stage('scenario_loaded');
 window.addEventListener('error',event=>errors.push(event.message));
 const $=id=>document.getElementById(id);
 const wait=async(predicate,label)=>{
  for(let i=0;i<320;i++){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,75));}
  throw Error('Timeout waiting for '+label);
 };
 const assert=(condition,label)=>{if(!condition)throw Error(label);checks.push(label)};
 try{
  const fixture=window.__LOCAL_CASHIER_FIXTURE;
  if(!fixture?.email||!fixture?.password||!fixture?.token)throw Error('Missing local fixture');
  await wait(()=>$('veloraLogin')&&$('veloraLoginBtn'),'login screen');
  stage('login_controls_ready');
  assert(document.querySelector('.wrap').inert,'cashier controls locked before Auth');
  $('veloraEmail').value=fixture.email;
  $('veloraPassword').value=fixture.password;
  stage('login_submitting');
  $('veloraLoginBtn').click();
  await wait(()=>window.veloraEmployee?.branchReady&&$('cashierStore')&&
   $('veloraLogin').style.display==='none'&&!document.querySelector('.wrap').inert,'verified owner admission');
  stage('owner_authenticated');
  assert(window.veloraEmployee.store_id===fixture.store,'actual tenant scoped via Supabase Auth');
  assert($('cashierStore').options.length===1,'only authorized active store visible');
  stage('qr_ready');
  $('tokenInput').value='https://any-brand.example.invalid/card.html#token='+fixture.token;
  $('loadCustomer').click();
  await wait(()=>$('customerName').textContent==='QA Real Cashier Member'&&
   $('customerBox').style.display==='block'&&!$('loadCustomer').disabled,'real card QR lookup via Edge');
  assert($('customerName').textContent==='QA Real Cashier Member','real card token lookup');
  assert($('points').textContent.trim()==='0','real initial zero points');
  stage('qr_customer_resolved');
  $('manualInvoice').click();
  await wait(()=>!$('review').classList.contains('hidden'),'manual invoice');
  $('invoiceNumber').value='QA-REAL-POS-001';
  $('invoiceNumber').dispatchEvent(new Event('input',{bubbles:true}));
  $('invoiceTotal').value='45';
  $('invoiceTotal').dispatchEvent(new Event('input',{bubbles:true}));
  await wait(()=>!$('reviewReady').disabled,'manual review ready');
  stage('invoice_review_submitting');
  $('reviewReady').click();
  await wait(()=>!$('approve').disabled,'approval ready');
  assert(/[٤4][٥5]/.test($('pointsEstimate').textContent),'points estimate from live program, allowing Arabic numerals: '+$('pointsEstimate').textContent);
  stage('sale_approval_submitting');
  $('approve').click();
  await wait(()=>$('approvalStatus').textContent.includes('تم اعتماد الفاتورة')&&
   $('points').textContent.trim()==='45'&&!$('loadCustomer').disabled,'real Edge recorded invoice');
  assert($('approvalStatus').textContent.includes('النقاط المكتسبة'),'real approved receipt displays points');
  assert($('points').textContent.trim()==='45','real browser balance updated once');
  stage('sale_approved');
  // Valid reload must show the persisted value, not just optimistic DOM state.
  $('loadCustomer').click();
  await wait(()=>$('points').textContent.trim()==='45'&&!$('loadCustomer').disabled,
   'reloaded balance from database');
  assert($('points').textContent.trim()==='45','real reload persists 45 points');
  stage('ledger_balance_reloaded');
  $('cashierLogout').click();
  await wait(()=>$('veloraLogin').style.display!=='none'&&
   document.querySelector('.wrap').inert&&!window.veloraEmployee,'secure logout');
  assert(!$('customerName').textContent&&!$('tokenInput').value,'logout scrubbed customer and QR');
  if(errors.length)throw Error(errors.join('; '));
  stage('scenario_completed');
  const result=document.createElement('pre');
  result.id='qa-result';result.textContent=JSON.stringify({success:true,checks});
  document.body.append(result);
  console.log('VELORA_QA_RESULT:'+result.textContent);
 }catch(error){
  stage('scenario_failed');
  const result=document.createElement('pre');
  result.id='qa-result';result.textContent=JSON.stringify({success:false,checks,error:error.message,errors});
  document.body.append(result);
  console.log('VELORA_QA_RESULT:'+result.textContent);
 }
})();
