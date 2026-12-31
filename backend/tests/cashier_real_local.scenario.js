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
   $('veloraLogin').style.display==='none'&&!document.querySelector('.wrap').inert,'verified staff admission');
  stage('staff_authenticated');
  assert(window.veloraEmployee.store_id===fixture.store,'actual tenant scoped via Supabase Auth');
  assert($('cashierStore').options.length===1,'only authorized active store visible');
  const recovery=fixture.phase==='recovery';
  if(recovery||fixture.phase==='ocr'){
   const branch=$('cashierBranch');
   assert(window.veloraEmployee.role==='cashier'&&window.veloraEmployee.branch_id===fixture.branch,'restricted cashier assignment');
   assert(branch.disabled&&branch.value===fixture.branch&&
    [...branch.options].filter(option=>option.value).length===1,'only assigned branch visible and locked');
  }else assert(window.veloraEmployee.role==='owner','owner POS login');
  stage('qr_ready');
  if(fixture.phase==='ocr'){
   stage('video_stream_start');
   await window.qaScan(fixture.token);
   stage('video_decoded');
   assert(!$('tokenInput').value,'synthetic video read by actual QR scanner without echoing the token');
  }else{
   $('tokenInput').value='https://any-brand.example.invalid/card.html'+(innerWidth===390?'?lang=en':'')+'#token='+fixture.token;
   $('loadCustomer').click();
  }
  await wait(()=>$('customerName').textContent==='QA Real Cashier Member'&&
   $('customerBox').style.display==='block'&&!$('loadCustomer').disabled,'real card QR lookup via Edge');
  assert($('customerName').textContent==='QA Real Cashier Member','real card token lookup');
  if(fixture.phase==='earn'){
   stage('hybrid_wait');
   await wait(()=>!$('redeemReward').disabled&&!$('stampEarn').disabled,'hybrid program');
   assert($('points').textContent==='45'&&$('stampInfo').textContent.includes('الرصيد: 0 ختم'),'sale and QR give no automatic stamp');
   stage('points_reward');
   $('redeemReward').click();
   await wait(()=>$('points').textContent==='25'&&!$('stampEarn').disabled,'confirmed points redemption');
   assert($('rewardStatus').textContent.includes('بنجاح'),'reward receipt');
   for(let visit=1;visit<=2;visit++){
    $('stampReceipt').value='QA-VISIT-'+innerWidth+'-'+visit;
    stage(visit===1?'first_stamp':'second_stamp');
    $('stampEarn').click();
    await wait(()=>!$('stampEarn').disabled&&$('stampInfo').textContent.includes('الرصيد: '+visit+' ختم'),'explicit stamp '+visit);
    assert($('visitProgress').value===visit&&$('visitProgress').max===2&&!$('visitMeter').classList.contains('hidden'),'stamp meter matches server');
    assert($('stampRedeem').disabled===(visit<2),'threshold after stamp '+visit);
   }
   assert($('points').textContent==='25','earning stamps preserves points');
  }else if(fixture.phase==='redeem'){
   await wait(()=>!$('stampRedeem').disabled,'completed stamp book on new QR');
   assert($('points').textContent==='25','reissued membership keeps points');
   $('stampRedeem').click();
   await wait(()=>$('stampInfo').textContent.includes('الرصيد: 0 ختم')&&!$('stampEarn').disabled,'stamp reward redeemed');
   assert($('stampRedeem').disabled&&$('points').textContent==='25','stamp reward spent once without points');
  }else{
   assert($('points').textContent.trim()==='0','real initial zero points');
   stage('qr_customer_resolved');
   if(fixture.phase==='ocr'){
    stage('reading_receipt');
    const ref=await window.qaReceipt();
    assert($('invoiceNumber').value===ref&&$('approve').disabled,'local OCR requires manual review before approval');
    if(fixture.verifiedCode){
     // The ordinary OCR number is not proof. Enter the separate, trusted POS code.
     $('invoiceNumber').value=fixture.verifiedCode;
     $('invoiceNumber').dispatchEvent(new Event('input',{bubbles:true}));
     assert($('approve').disabled,'verified receipt still requires review');
    }
   }else{
    $('manualInvoice').click();
    await wait(()=>!$('review').classList.contains('hidden'),'manual invoice');
    $('invoiceNumber').value=(recovery?'QA-RETRY-':'QA-REAL-POS-')+innerWidth;
    $('invoiceNumber').dispatchEvent(new Event('input',{bubbles:true}));
    $('invoiceTotal').value=innerWidth===390?'٤٥٫٠٠':'45';
    $('invoiceTotal').dispatchEvent(new Event('input',{bubbles:true}));
    await wait(()=>!$('reviewReady').disabled,'manual review ready');
   }
   stage('invoice_review_submitting');
   $('reviewReady').click();
   await wait(()=>!$('approve').disabled,'approval ready');
   assert(/[٤4][٥5]/.test($('pointsEstimate').textContent),'points estimate from live program, allowing Arabic numerals: '+$('pointsEstimate').textContent);
   stage('sale_approval_submitting');
   $('approve').click();
   if(recovery){
    await wait(()=>!$('retrySale').disabled&&!$('retrySale').classList.contains('hidden')&&
     $('approvalStatus').textContent.includes('تعذر التأكيد'),'recoverable lost response');
    assert(window.__saleReplies.length===1&&window.__saleReplies[0]===false,'server committed before simulated response loss');
    assert($('approve').disabled&&$('points').textContent.trim()==='0','unconfirmed invoice blocked without optimistic points');
    assert($('nextCustomer').disabled,'unresolved invoice prevents switching customer');
    $('retrySale').click();
   }
   await wait(()=>$('approvalStatus').textContent.includes(recovery?'تم تأكيد الطلب السابق بدون تكرار':'تم اعتماد الفاتورة')&&
    $('points').textContent.trim()==='45'&&!$('loadCustomer').disabled,'real Edge recorded invoice');
   if(recovery)assert(window.__saleReplies.length===2&&window.__saleReplies[1]===true&&
    $('retrySale').classList.contains('hidden')&&$('saleResolution').classList.contains('hidden'),'one replay clears pending receipt');
   assert($('approvalStatus').textContent.includes('النقاط المكتسبة'),'real approved receipt displays points');
   assert($('points').textContent.trim()==='45','real browser balance updated once');
   stage('sale_approved');
   if(fixture.verifiedCode){
    await wait(()=>!$('useVerifiedInvoice').classList.contains('hidden')&&!$('stampEarn').disabled,'verified stamp control');
    assert($('visitProgress').value===0&&!$('stampReceipt').value,'verified sale gives no implicit stamp');
    $('useVerifiedInvoice').click();
    assert($('stampReceipt').value===fixture.verifiedCode,'reuse the approved receipt only');
    $('stampEarn').click();
    await wait(()=>!$('stampEarn').disabled&&$('visitProgress').value===1,'one explicit verified stamp');
    assert(!$('stampReceipt').value&&$('useVerifiedInvoice').classList.contains('hidden'),'consumed receipt cleared');
   }
   const originalToken=$('tokenInput').value;
   $('nextCustomer').click();
   assert(!$('customerName').textContent&&!$('invoiceTotal').value&&!$('tokenInput').value&&!$('preview').hasAttribute('src'),'checkout reset removes approved receipt');
   if(fixture.phase!=='ocr')$('tokenInput').value=originalToken||fixture.token;
   // Valid reload must show the persisted value, not just optimistic DOM state.
   if(fixture.phase==='ocr')await window.qaScan(fixture.token);
   else $('loadCustomer').click();
   await wait(()=>$('points').textContent.trim()==='45'&&!$('loadCustomer').disabled,
    'reloaded balance from database');
   assert($('points').textContent.trim()==='45','real reload persists 45 points');
   stage('ledger_balance_reloaded');
  }
  const branch=$('cashierBranch').value;
  await wait(()=>!$('nextCustomer').disabled,'ready for next customer');
  $('nextCustomer').click();
  assert(!$('customerName').textContent&&!$('tokenInput').value&&!$('serial').textContent&&!$('visitMessage').textContent,'next customer clears membership and stamp details');
  assert(!$('invoiceNumber').value&&!$('invoiceTotal').value&&!$('preview').hasAttribute('src')&&!$('ocrText').textContent,'next customer clears receipt');
  assert($('approve').disabled&&$('stampEarn').disabled&&$('redeemReward').disabled&&$('cashierBranch').value===branch,'next customer preserves branch without transaction authority');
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
  if(error.message.startsWith('Synthetic video scan failed:'))stage(error.message.includes('live')?'video_no_decode':'video_no_member');
  stage('scenario_failed');
  const result=document.createElement('pre');
  result.id='qa-result';result.textContent=JSON.stringify({success:false,checks,error:error.message,errors});
  document.body.append(result);
  console.log('VELORA_QA_RESULT:'+result.textContent);
 }
})();
