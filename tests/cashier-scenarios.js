/* Real DOM events against isolated mock APIs. No customer records or credentials. */
(async()=>{
 const checks=[],q=s=>document.querySelector(s),qa=window.__cashierQA;
 const assert=(value,message)=>{if(!value)throw Error(message)};
 const wait=async(fn,label)=>{for(let i=0;i<300;i++){if(fn())return;await new Promise(r=>setTimeout(r,10))}throw Error('Timed out: '+label)};
 const tick=()=>new Promise(r=>setTimeout(r,30));
 const set=(id,value)=>{q('#'+id).value=value;q('#'+id).dispatchEvent(new Event('input',{bubbles:true}))};
 const saleKey=()=> 'velora-sale:'+qa.ids.user+':'+window.veloraEmployee.store_id;
 const pending=()=>JSON.parse(sessionStorage.getItem(saleKey())||'null');
 const calls=name=>qa.log.filter(x=>x.name===name);
 async function load(token,name){set('tokenInput',token);q('#loadCustomer').click();await wait(()=>q('#customerName').textContent===name&&q('#customerBox').style.display==='block'&&q('#loadCustomer').disabled===false,'load '+name);await tick()}
 function invoice(ref,amount){q('#manualInvoice').click();set('invoiceNumber',ref);set('invoiceTotal',amount);q('#reviewReady').click()}
 async function changeStore(id){q('#cashierStore').value=id;q('#cashierStore').dispatchEvent(new Event('change',{bubbles:true}));await wait(()=>window.veloraEmployee?.store_id===id&&window.veloraEmployee.branchReady,'store '+id);await tick()}
 const writeCalls=()=>qa.log.filter(({name,body})=>name==='record-sale-transaction'||name==='redeem-reward'||name==='resolve-pending-sale'&&body.action==='close'||name==='stamp-loyalty'&&body.action!=='state'||name==='cashback-loyalty'&&body.action!=='state');
 function noWrites(){
  const writes=writeCalls();
  assert(writes.length===0,'blocked context must not invoke a write');
  assert(qa.sales.size===0&&qa.redemptions.size===0&&qa.closed.size===0&&qa.stamps===0,'blocked context must not change a ledger');
  assert([...qa.clients.values()].every(x=>x.points_balance===0),'blocked context must not change customer points');
 }
 async function blockedLoyaltyRetries(branch){
  const entries=['redemption','stamps','credit'].map(kind=>{
   const key='velora-'+kind+':'+qa.ids.user+':'+qa.ids.storeA;
   const raw=JSON.stringify({customer_id:qa.ids.a,request_id:crypto.randomUUID(),pos_branch_id:branch,action:'earn'});
   sessionStorage.setItem(key,raw);
   return [key,raw];
  });
  invoice('QA-BLOCKED-RETRY','10');
  assert(!q('#loyaltyPendingBranch').classList.contains('hidden'),'explain branch mismatch without receipt details');
  for(const id of ['retryRedemption','stampRetry','creditRetry']){
   const button=q('#'+id);
   assert(!button.classList.contains('hidden')&&button.disabled,id+' blocked for unavailable or different branch');
   await button.onclick();
  }
  await tick();noWrites();
  for(const [key,raw] of entries){
   assert(sessionStorage.getItem(key)===raw,'preserve stored loyalty request exactly');
   sessionStorage.removeItem(key);
  }
  q('#reviewReady').click();
  assert(q('#loyaltyPendingBranch').classList.contains('hidden'),'no stale retry notice');
 }
 async function negativeScenario(){
  const scenario=qa.scenario,branchCase=scenario.endsWith('assigned-branch');
  await wait(()=>qa.authCalls.includes('getSession')&&q('#veloraLogin'),'session check');
  if(branchCase){
   await wait(()=>q('#cashierLogout')&&q('#customerStatus').textContent.includes('الفرع المخصص لك غير متاح'),'unavailable assignment');
   assert(getComputedStyle(q('.wrap')).display!=='none'&&getComputedStyle(q('#veloraLogin')).display==='none','branch problem must keep the authenticated view available');
   assert(window.veloraEmployee?.store_id===qa.ids.storeA&&window.veloraEmployee.branchReady===false,'assigned branch must remain unready');
   assert(window.veloraEmployee.branch_id===null&&q('#cashierBranch').disabled,'other active branch must not be selected as fallback');
   await load(qa.tokens.a,'QA Member One');
   await blockedLoyaltyRetries(qa.ids.branch);
   invoice('QA-BLOCKED-BRANCH','10');
   assert(q('#approve').disabled,'valid customer and reviewed invoice must not bypass unavailable assignment');
   q('#approve').click();await tick();noWrites();
   assert(!pending(),'blocked approval must not create a pending sale');
   const previous={customer_id:qa.ids.a,amount:10,reference_number:'QA-PREVIOUS-BRANCH',branch_id:qa.ids.branch,request_id:crypto.randomUUID()};
   sessionStorage.setItem(saleKey(),JSON.stringify(previous));q('#reviewReady').click();
   assert(!q('#retrySale').classList.contains('hidden')&&q('#retrySale').disabled,'existing sale retry must stay blocked while assignment is unavailable');
   assert(!q('#pendingSaleInfo').textContent.includes(previous.reference_number),'unavailable branch must not display receipt details');
   assert(q('#checkSale').disabled&&q('#closeSale').disabled,'branch required to resolve pending invoice');
   q('#checkSale').click();q('#closeSale').click();q('#retrySale').click();await tick();noWrites();
   assert(calls('resolve-pending-sale').length===0,'no unavailable branch lookups');
   assert(JSON.stringify(pending())===JSON.stringify(previous),'blocked retry must retain the exact pending request');
   checks.push(scenario==='missing-assigned-branch'?'missing assigned branch blocks approval and retry without fallback':'inactive assigned branch blocks approval and retry without fallback');
  }else{
   const denial=scenario==='inactive-memberships'?'لا توجد عضوية نشطة لهذا الحساب.':scenario==='inactive-stores'?'لا توجد متاجر نشطة متاحة.':null;
   if(denial)await wait(()=>q('#veloraLoginStatus').textContent===denial&&qa.authCalls.includes('signOut'),'authorization denial');
   await tick();
   assert(getComputedStyle(q('#veloraLogin')).display!=='none'&&getComputedStyle(q('.wrap')).display==='none','unauthorized cashier must see login with workspace hidden');
   assert(!window.veloraEmployee,'unauthorized cashier must have no employee context');
   assert(!q('#cashierStore')&&!q('#cashierBranch')&&!q('#cashierLogout'),'unauthorized cashier must not receive store controls');
   if(scenario.startsWith('initial-'))assert(qa.queries.length===0,'missing or expired initial session must not query merchant data');
   if(scenario==='inactive-memberships')assert(qa.queries.length===1&&qa.queries[0]==='store_members','inactive memberships must stop before querying stores');
   if(scenario==='inactive-stores')assert(qa.queries.join(',')==='store_members,stores','inactive stores must stop before loading merchant details');
   // Exercise the real handlers with valid input even though their containing view is hidden.
   set('tokenInput',qa.tokens.a);q('#loadCustomer').click();invoice('QA-BLOCKED-AUTH','10');
   assert(q('#approve').disabled,'reviewed invoice must remain blocked without employee context');
   q('#approve').click();await tick();
   assert(qa.log.length===0,'unauthorized context must not make customer lookup or function calls');
   noWrites();assert(sessionStorage.length===0,'unauthorized context must not persist a transaction');
   const labels={'initial-absent-session':'absent session at initial load blocks customer access and approval','initial-expired-session':'expired session response at initial load blocks customer access and approval','inactive-memberships':'inactive memberships block merchant access and approval','inactive-stores':'inactive stores block merchant access and approval'};
   checks.push(labels[scenario]);
  }
  assert(document.documentElement.scrollWidth<=innerWidth+1,'negative-state page horizontal overflow');
 }
 const actorSaleKey=(userId,storeId)=>'velora-sale:'+userId+':'+storeId;
 async function ready(userId=qa.ids.user,storeId=qa.ids.storeA){
  await wait(()=>window.veloraEmployee?.user_id===userId&&window.veloraEmployee.store_id===storeId&&window.veloraEmployee.branchReady&&q('#cashierLogout')&&getComputedStyle(q('.wrap')).display!=='none'&&!q('#loadCustomer').disabled,'verified cashier context');
  await tick();assert(qa.authListenerCount()===1,'application must subscribe once to Auth events');
 }
 async function prepared(ref){
  await ready();qa.clients.get(qa.tokens.a).points_balance=250;
  await load(qa.tokens.a,'QA Member One');invoice(ref,'10');
  assert(!q('#approve').disabled,'lifecycle precondition needs a valid reviewed invoice');
 }
 function scrubbed(){
  assert(q('#customerBox').style.display==='none','private customer panel must be hidden');
  for(const id of ['tokenInput','invoiceNumber','invoiceDate','invoiceTotal','stampReceipt','creditAmount','creditRef'])assert(q('#'+id).value==='','private field must be cleared: '+id);
  for(const id of ['customerName','storeName','serial','cashierTier','ocrText','reviewStatus','rewardStatus','stampInfo','stampStatus','creditInfo','creditStatus','pendingSaleInfo'])assert(q('#'+id).textContent==='','private display must be cleared: '+id);
  assert(!q('#preview').hasAttribute('src')&&q('#review').classList.contains('hidden'),'invoice image and review must be cleared');
  assert(q('#stampPanel').classList.contains('hidden')&&q('#creditPanel').classList.contains('hidden'),'loyalty panels must stay private');
  assert(q('#retrySale').classList.contains('hidden')&&q('#saleResolution').classList.contains('hidden'),'pending transaction details must stay private');
  assert(!q('#approvalStatus').classList.contains('good')&&!q('#approvalStatus').textContent.includes('تم اعتماد'),'locked page must not announce a verified sale result');
 }
 function locked(){
  assert(!window.veloraEmployee,'observed auth loss must synchronously clear employee context');
  assert(getComputedStyle(q('.wrap')).display==='none'&&q('.wrap').inert&&getComputedStyle(q('#veloraLogin')).display!=='none','observed auth loss must synchronously lock the cashier view');
  assert([...q('.wrap').querySelectorAll('button,input,select')].every(el=>el.disabled),'locked workspace must disable protected controls');
  assert(!q('#cashierStore')&&!q('#cashierBranch')&&!q('#cashierLogout'),'old actor store controls must be removed');
  scrubbed();
 }
 function clickLockedActions(){
  for(const id of ['loadCustomer','approve','retrySale','checkSale','closeSale','redeemReward','retryRedemption','stampEarn','stampRedeem','stampRetry','creditSpend','creditRetry','manualInvoice','reviewReady'])q('#'+id).click();
 }
 async function lifecycleScenario(){
  const scenario=qa.scenario,keyA=actorSaleKey(qa.ids.user,qa.ids.storeA),keyB=actorSaleKey(qa.ids.replacementUser,qa.ids.storeB);
  if(scenario==='lifecycle-late-initialization'){
   await wait(()=>qa.releaseQuery&&qa.authListenerCount()===1,'held branch initialization');
   const release=qa.releaseQuery,queries=qa.queries.length;
   qa.emitAuth('SIGNED_OUT',null);locked();release();
   await wait(()=>qa.queryResponses.includes('store_branches'),'late branch query completed');await tick();locked();
   assert(qa.queries.length===queries&&qa.log.length===0,'stale initialization must not load programs or functions');noWrites();
   checks.push('observed sign-out rejects a late initialization response');
  }else if(scenario==='lifecycle-late-customer'){
   await ready();qa.holdCustomer=qa.tokens.a;set('tokenInput',qa.tokens.a);q('#loadCustomer').click();
   await wait(()=>qa.releaseCustomer,'held customer lookup');const release=qa.releaseCustomer,count=qa.log.length;
   qa.emitAuth('SIGNED_OUT',null);locked();release();
   await wait(()=>qa.customerResponses===1,'late customer response completed');await tick();locked();
   assert(qa.log.length===count,'stale customer response must not load loyalty details');noWrites();
   checks.push('observed sign-out rejects a late customer lookup');
  }else if(scenario==='lifecycle-loss-after-review'){
   await prepared('QA-LIFECYCLE-LOCK');const count=qa.log.length;
   qa.emitAuth('SIGNED_OUT',null);locked();clickLockedActions();await tick();locked();
   assert(qa.log.length===count&&writeCalls().length===0&&qa.sales.size===0,'locked handlers must not invoke a new write');
   assert(qa.clients.get(qa.tokens.a).points_balance===250&&q('#points').textContent!=='250','private points must be cleared without altering the ledger');
   assert(sessionStorage.getItem(keyA)===null,'loss before submission must not create a pending sale');
   checks.push('observed sign-out locks and scrubs a reviewed invoice without writing');
  }else if(scenario==='lifecycle-same-user-events'){
   await prepared('QA-LIFECYCLE-SAME');const employee=window.veloraEmployee,queryCount=qa.queries.length,callCount=qa.log.length;
   for(const event of ['INITIAL_SESSION','SIGNED_IN','TOKEN_REFRESHED'])qa.emitAuth(event,{user:{id:qa.ids.user}});
   await tick();
   assert(window.veloraEmployee===employee&&getComputedStyle(q('.wrap')).display!=='none','same-user Auth events must preserve the active context');
   assert(q('#customerName').textContent==='QA Member One'&&q('#points').textContent==='250'&&q('#tokenInput').value===qa.tokens.a,'same-user Auth events must preserve selected customer');
   assert(q('#invoiceNumber').value==='QA-LIFECYCLE-SAME'&&q('#invoiceTotal').value==='10'&&!q('#approve').disabled,'same-user Auth events must preserve reviewed invoice');
   assert(qa.queries.length===queryCount&&qa.log.length===callCount&&writeCalls().length===0,'same-user events must not duplicate admission or writes');
   assert(qa.queries.filter(x=>x==='store_members').length===1,'SDK INITIAL_SESSION plus startup read must not verify twice');
   checks.push('same-user initial sign-in and token refresh events preserve reviewed work');
  }else if(scenario==='lifecycle-identity-replacement'){
   await prepared('QA-LIFECYCLE-OLD-IDENTITY');
   const oldRequest=JSON.stringify({customer_id:qa.ids.a,amount:10,reference_number:'QA-LIFECYCLE-OLD-IDENTITY',branch_id:qa.ids.branch,request_id:crypto.randomUUID()});
   sessionStorage.setItem(keyA,oldRequest);q('#reviewReady').click();
   qa.emitAuth('SIGNED_IN',{user:{id:qa.ids.replacementUser}});locked();
   await ready(qa.ids.replacementUser,qa.ids.storeB);
   assert(q('#customerBox').style.display==='none'&&q('#customerName').textContent===''&&q('#tokenInput').value==='','replacement identity must not inherit a customer');
   assert(q('#invoiceNumber').value===''&&q('#invoiceTotal').value===''&&q('#approve').disabled,'replacement identity must not inherit a reviewed invoice');
   assert(q('#retrySale').classList.contains('hidden')&&q('#pendingSaleInfo').textContent==='','replacement identity must not display another actor pending sale');
   assert(sessionStorage.getItem(keyA)===oldRequest&&sessionStorage.getItem(keyB)===null,'identity change must retain only the original actor pending record');
   assert(writeCalls().length===0&&qa.sales.size===0,'identity replacement must not write a transaction');
   checks.push('identity replacement re-verifies and isolates prior customer invoice and pending sale');
  }else if(scenario==='lifecycle-late-sale'){
   await prepared('QA-LIFECYCLE-UNCERTAIN');qa.holdSale=true;q('#approve').click();
   await wait(()=>qa.releaseSale&&sessionStorage.getItem(keyA),'held submitted sale');
   const release=qa.releaseSale,oldRequest=sessionStorage.getItem(keyA),count=qa.log.length;
   qa.emitAuth('SIGNED_OUT',null);locked();assert(sessionStorage.getItem(keyA)===oldRequest,'loss must preserve exact pending sale');
   release();await wait(()=>qa.sales.size===1,'already-issued sale completed');await tick();locked();
   assert(sessionStorage.getItem(keyA)===oldRequest,'late sale success must remain unresolved for the original actor');
   assert(qa.clients.get(qa.tokens.a).points_balance===270&&q('#points').textContent!=='270','late server effect must not be presented as a current-session result');
   assert(qa.log.length===count&&calls('record-sale-transaction').length===1,'late outcome must not trigger follow-up calls or resubmission');
   clickLockedActions();await tick();locked();assert(calls('record-sale-transaction').length===1,'locked retry must not replay the uncertain sale');
   checks.push('late sale success after observed loss preserves exact pending request without reviving UI');
  }else if(scenario==='lifecycle-old-sale-new-session'){
   await prepared('QA-LIFECYCLE-OLD-SALE');qa.holdSale=true;q('#approve').click();await wait(()=>qa.releaseSale,'old held sale');
   const releaseOld=qa.releaseSale,oldRequest=sessionStorage.getItem(keyA);assert(oldRequest,'old sale pointer must exist');
   qa.emitAuth('SIGNED_OUT',null);locked();qa.emitAuth('SIGNED_IN',{user:{id:qa.ids.replacementUser}});locked();
   await ready(qa.ids.replacementUser,qa.ids.storeB);await load(qa.tokens.c,'QA Stamp Member');invoice('QA-LIFECYCLE-NEW-SALE','20');
   assert(!q('#approve').disabled,'replacement actor must prepare its own invoice');qa.holdSale=true;q('#approve').click();
   await wait(()=>qa.releaseSale&&qa.releaseSale!==releaseOld&&sessionStorage.getItem(keyB),'new held sale');
   const releaseNew=qa.releaseSale,newRequest=sessionStorage.getItem(keyB),employee=window.veloraEmployee,count=qa.log.length;
   releaseOld();await wait(()=>qa.sales.size===1,'old server request completed');await tick();
   assert(window.veloraEmployee===employee&&q('#customerName').textContent==='QA Stamp Member'&&q('#invoiceNumber').value==='QA-LIFECYCLE-NEW-SALE','old response must not replace the newer transaction context');
   assert(q('#approve').disabled&&q('#loadCustomer').disabled&&q('#cashierStore').disabled&&q('#manualInvoice').disabled,'old finally must not unlock a new in-flight operation');
   assert(!q('#approvalStatus').classList.contains('good')&&q('#points').textContent==='0','old success must not announce or display a balance in new context');
   assert(sessionStorage.getItem(keyA)===oldRequest&&sessionStorage.getItem(keyB)===newRequest,'old completion must preserve both actor pending records');
   assert(qa.log.length===count&&qa.releaseSale===releaseNew,'old completion must not start follow-up reads or release new request');
   releaseNew();await wait(()=>qa.sales.size===2&&sessionStorage.getItem(keyB)===null&&!q('#loadCustomer').disabled,'new actor sale completed');
   assert(sessionStorage.getItem(keyA)===oldRequest&&window.veloraEmployee===employee,'new confirmation must clear only its own pending record');
   assert(calls('record-sale-transaction').length===2&&q('#approvalStatus').classList.contains('good'),'only the current actor result may be confirmed');
   checks.push('old sale outcome cannot unlock or overwrite a newer actor in-flight sale');
  }else if(scenario==='lifecycle-stamp-refresh'){
   await ready();await changeStore(qa.ids.storeB);await load(qa.tokens.c,'QA Stamp Member');
   const stampKey='velora-stamps:'+qa.ids.user+':'+qa.ids.storeB,completed=qa.stampStateResponses;
   qa.holdStampState=true;set('stampReceipt','QA-LIFECYCLE-STAMP');q('#stampEarn').click();
   await wait(()=>qa.releaseStampState&&qa.stamps===1,'held stamp finally refresh');
   const release=qa.releaseStampState,stored=sessionStorage.getItem(stampKey),count=qa.log.length;
   assert(qa.stampStateResponses===completed,'target state response must still be pending');qa.emitAuth('SIGNED_OUT',null);locked();
   release();await wait(()=>qa.stampStateResponses===completed+1,'late stamp state response');await tick();locked();
   assert(qa.stamps===1&&sessionStorage.getItem(stampKey)===stored,'acknowledged stamp must not be replayed undone or recreated');
   assert(qa.log.length===count&&writeCalls().length===1,'late finally refresh must not invoke another mutation or read');
   checks.push('auth loss during stamp finally refresh prevents late status or control restoration');
  }else if(scenario==='lifecycle-late-sign-in'){
   await wait(()=>qa.authListenerCount()===1&&q('#veloraLogin')&&qa.authCalls.includes('getSession'),'initial login view');await tick();locked();
   qa.holdSignIn=true;qa.failSignIn=true;set('veloraEmail','cashier@example.invalid');set('veloraPassword','synthetic-qa-password');q('#veloraLoginBtn').click();
   await wait(()=>qa.releaseSignIn,'held earlier login failure');const release=qa.releaseSignIn;
   qa.emitAuth('SIGNED_IN',{user:{id:qa.ids.replacementUser}});locked();await ready(qa.ids.replacementUser,qa.ids.storeB);
   await load(qa.tokens.c,'QA Stamp Member');invoice('QA-LIFECYCLE-NEW-LOGIN','20');const employee=window.veloraEmployee,count=qa.log.length;
   assert(!q('#approve').disabled,'newer sign-in must have its own reviewed invoice');release();await wait(()=>qa.signInResponses===1,'earlier sign-in failure completed');await tick();
   assert(window.veloraEmployee===employee&&getComputedStyle(q('.wrap')).display!=='none'&&getComputedStyle(q('#veloraLogin')).display==='none','stale sign-in failure must not lock the newer identity');
   assert(q('#customerName').textContent==='QA Stamp Member'&&q('#invoiceNumber').value==='QA-LIFECYCLE-NEW-LOGIN'&&!q('#approve').disabled,'stale sign-in failure must preserve newer work');
   assert(qa.log.length===count&&writeCalls().length===0&&sessionStorage.getItem(keyB)===null,'stale sign-in failure must not alter transactions');
   checks.push('earlier sign-in failure cannot close a newer verified identity');
  }else throw Error('Unknown lifecycle scenario');
  assert(document.documentElement.scrollWidth<=innerWidth+1,'lifecycle-state page horizontal overflow');
 }
 try{
  if(qa.scenario.startsWith('lifecycle-'))await lifecycleScenario();
  else if(qa.scenario!=='journey')await negativeScenario();
  else{
  await wait(()=>q('#cashierLogout')&&q('#rewardChoice').options.length===1,'initialization');
  assert(window.veloraEmployee.branch_id===qa.ids.branch,'assigned branch selected');assert(q('#cashierBranch').disabled,'assigned branch locked');assert(q('#approve').disabled,'empty sale disabled');checks.push('cashier initialization and assigned branch');
  const lookups=calls('cashier-get-customer').length;
  set('tokenInput','https://example.invalid/card.html?token='+qa.tokens.a+'#token='+qa.tokens.b);q('#loadCustomer').click();await tick();assert(calls('cashier-get-customer').length===lookups,'ambiguous QR must not call API');assert(q('#customerBox').style.display==='none','invalid card hidden');checks.push('ambiguous QR rejected before API');
  await load(location.origin+'/card.html#token='+qa.tokens.a,'QA Member One');assert(calls('cashier-get-customer').at(-1).body.store_id===qa.ids.storeA,'lookup store scope');checks.push('fragment card link resolves scoped customer');
  await load(qa.tokens.a.toUpperCase(),'QA Member One');
  assert(calls('cashier-get-customer').at(-1).body.public_token===qa.tokens.a,'raw uppercase QR normalized');
  await load('card.html?token='+qa.tokens.a,'QA Member One');
  assert(calls('cashier-get-customer').at(-1).body.public_token===qa.tokens.a,'legacy query card link normalized');
  await load('https://merchant.example.invalid/card.html#token='+qa.tokens.a,'QA Member One');
  assert(calls('cashier-get-customer').at(-1).body.store_id===qa.ids.storeA,'branded card origin cannot change tenant scope');
  checks.push('raw QR, legacy query and branded fragment URLs resolve scoped customer');
  // Controlled callbacks cover races that the real synthetic video test cannot time deterministically.
  let scan,stopped=0;
  window.Html5Qrcode=class {
   async start(_camera,_options,callback){scan=callback;this.isScanning=true}
   async stop(){this.isScanning=false;stopped++}
  };
  const countLookups=()=>calls('cashier-get-customer').length;
  const previous=countLookups();
  invoice('QA-PRIOR','3');set('stampReceipt','QA-VISIT');set('creditRef','QA-SPEND');
  q('#startScan').click();await tick();
  assert(q('#approve').disabled&&q('#customerBox').style.display==='none','old reviewed customer must be cleared on scan start');
  assert(!q('#stampReceipt').value&&!q('#creditRef').value&&!q('#customerName').textContent&&!q('#reviewStatus').textContent,'previous customer details cleared on scanning');
  const stale=scan;
  q('#stopScan').click();stale(qa.tokens.b);await tick();
  assert(countLookups()===previous&&stopped===1,'manual stop invalidates late callback');
  q('#startScan').click();await tick();
  const previousStore=scan;
  await changeStore(qa.ids.storeB);previousStore(qa.tokens.c);
  assert(!q('#startScan').disabled&&stopped===2&&countLookups()===previous,'store switch closes and invalidates active camera');
  await changeStore(qa.ids.storeA);
  q('#startScan').click();await tick();
  qa.holdCustomer=qa.tokens.a;
  scan(qa.tokens.a);scan(qa.tokens.b);
  await wait(()=>qa.releaseCustomer,'scanner lookup in flight');
  assert(stopped===3&&!q('#tokenInput').value&&countLookups()===previous+1,'stop before awaiting customer and ignore second frame');
  qa.releaseCustomer();await wait(()=>q('#customerName').textContent==='QA Member One','one customer selected');await tick();
  assert(writeCalls().length===0,'camera must not trigger writes');
  checks.push('scanner ignores stale, cross-store and duplicate frames without exposing the bearer');
  await blockedLoyaltyRetries(qa.ids.storeB);
  checks.push('branch switch blocks all loyalty retries and preserves pending requests');
  invoice('QA-٠۰۱','١٬٢٣٤٫٥٠');
  assert(!q('#approve').disabled&&q('#invoiceNumber').value==='QA-001'&&q('#invoiceTotal').value==='1234.5','Arabic reference and decimal amount review');
  set('invoiceTotal','١٢٬٣٤');q('#reviewReady').click();
  assert(q('#approve').disabled&&writeCalls().length===0,'malformed grouping blocks checkout');
  checks.push('Arabic and Persian invoice digits normalized before review');
  invoice('QA-INVALID','0');assert(q('#approve').disabled,'zero amount denied');set('invoiceTotal','1.234');q('#reviewReady').click();assert(q('#approve').disabled,'excess precision denied');set('invoiceTotal','125');set('invoiceNumber','');q('#reviewReady').click();assert(q('#approve').disabled,'missing reference denied');checks.push('manual invoice validation before approval');
  set('invoiceNumber','QA-FIRST');q('#reviewReady').click();assert(!q('#approve').disabled,'review unlocks');set('invoiceTotal','100');assert(q('#approve').disabled,'edit must invalidate review');q('#reviewReady').click();assert(!q('#approve').disabled,'review again');checks.push('edited totals require new review');
  window.confirm=()=>false;const writes=calls('record-sale-transaction').length;q('#approve').click();await tick();assert(calls('record-sale-transaction').length===writes,'confirmation canceled write');window.confirm=()=>true;checks.push('sale requires explicit confirmation');
  qa.holdSale=true;q('#approve').click();await wait(()=>qa.releaseSale,'held sale');assert(q('#approve').disabled&&q('#loadCustomer').disabled&&q('#cashierStore').disabled,'sale context locked');q('#approve').click();qa.releaseSale();await wait(()=>q('#points').textContent==='200'&&!q('#loadCustomer').disabled,'sale saved');assert(qa.sales.size===1,'one write');const first=calls('record-sale-transaction').at(-1).body;assert(first.branch_id===qa.ids.branch&&first.customer_id===qa.ids.a&&first.amount===100,'sale binding');checks.push('in-flight sale locks context and ignores double click');
  assert(q('#approve').disabled&&!pending(),'completed sale cannot resubmit');checks.push('confirmed sale updates balance and clears pending');
  invoice('QA-RETRY','50');qa.failSale='after';q('#approve').click();await wait(()=>pending()&&!q('#retrySale').disabled,'lost response retained');const saved=pending();assert(qa.sales.size===2&&q('#approve').disabled,'not a new sale');q('#retrySale').click();await wait(()=>!pending()&&q('#points').textContent==='300','retry confirmation');const retries=calls('record-sale-transaction').slice(-2);assert(JSON.stringify(retries[0].body)===JSON.stringify(retries[1].body),'retry exact payload');assert(qa.sales.size===2&&saved.request_id===retries[1].body.request_id,'no duplicate accrual');checks.push('post-commit response loss replays original invoice safely');
  qa.failReward=true;q('#redeemReward').click();await wait(()=>!q('#retryRedemption').disabled&&!q('#retryRedemption').classList.contains('hidden'),'redemption pending');
  const rewardKey='velora-redemption:'+qa.ids.user+':'+qa.ids.storeA;
  const savedReward=sessionStorage.getItem(rewardKey);
  assert(JSON.parse(savedReward).pos_branch_id===qa.ids.branch,'pending reward retains selected branch');
  qa.denyRedemption=true;q('#retryRedemption').click();
  await wait(()=>q('#rewardStatus').textContent.includes('Access denied')&&!q('#retryRedemption').disabled,'denied retry retained');
  assert(sessionStorage.getItem(rewardKey)===savedReward,'temporary branch denial preserves pending ID');
  qa.denyRedemption=false;q('#retryRedemption').click();await wait(()=>q('#points').textContent==='200'&&q('#retryRedemption').classList.contains('hidden'),'redemption reconciled');assert(qa.redemptions.size===1,'one redemption');checks.push('redemption retry does not deduct points twice');
  invoice('QA-NOT-SENT','10');qa.failSale='before';q('#approve').click();await wait(()=>pending()&&!q('#checkSale').disabled,'pending no commit');const notSent=pending();q('#checkSale').click();await wait(()=>!q('#checkSale').disabled,'status checked');assert(pending()?.request_id===notSent.request_id,'not found must retain pointer');checks.push('missing server result retains uncertain invoice');
  window.confirm=()=>false;q('#closeSale').click();await tick();assert(pending(),'canceled close retains pointer');window.confirm=()=>true;q('#closeSale').click();await wait(()=>!pending()&&!q('#loadCustomer').disabled,'close acknowledged');assert(qa.closed.has(notSent.request_id)&&q('#approve').disabled&&qa.sales.size===2,'close is not cancellation or new sale');checks.push('explicit close clears only unrecorded request');
  qa.holdCustomer=qa.tokens.a;set('tokenInput',qa.tokens.a);q('#loadCustomer').click();await wait(()=>qa.releaseCustomer,'hold first customer');await load(qa.tokens.b,'QA Member Two');qa.releaseCustomer();await tick();assert(q('#customerName').textContent==='QA Member Two'&&q('#points').textContent==='0','stale customer overwritten');checks.push('late customer lookup cannot replace newer customer');
  qa.holdCustomer=qa.tokens.a;set('tokenInput',qa.tokens.a);q('#loadCustomer').click();await wait(()=>qa.releaseCustomer,'hold cross store');await changeStore(qa.ids.storeB);qa.releaseCustomer();await tick();assert(q('#customerBox').style.display==='none'&&q('#approve').disabled,'old store customer hidden');checks.push('store switch rejects late customer response');
  await load(qa.tokens.c,'QA Stamp Member');assert(q('#cashierPoints').classList.contains('hidden')&&!q('#stampPanel').classList.contains('hidden'),'stamps visibility');assert(q('#stampRedeem').disabled,'insufficient stamps');set('stampReceipt','QA-S1');q('#stampEarn').click();await wait(()=>qa.stamps===1&&!q('#stampEarn').disabled,'stamp one');assert(q('#stampRedeem').disabled,'one stamp insufficient');set('stampReceipt','QA-S2');q('#stampEarn').click();await wait(()=>qa.stamps===2&&!q('#stampRedeem').disabled,'stamp two');q('#stampRedeem').click();await wait(()=>qa.stamps===0&&!q('#stampEarn').disabled,'stamp redeemed');checks.push('stamps-only progress and threshold redemption');
  qa.tables.rewards.push({...qa.tables.rewards[0],store_id:qa.ids.storeB});
  q('#refreshRewards').click();
  await wait(()=>q('#rewardChoice').options.length===1,'legacy points reward');
  qa.clients.get(qa.tokens.c).points_balance=150;
  await load(qa.tokens.c,'QA Stamp Member');
  assert(q('#points').textContent==='150'&&!q('#cashierPoints').classList.contains('hidden'),'historical points visible');
  assert(q('#pointRewards').classList.contains('hidden')&&q('#redeemReward').disabled,'historical points cannot be spent');
  const priorRedemptions=calls('redeem-reward').length;
  q('#redeemReward').click();
  assert(calls('redeem-reward').length===priorRedemptions,'no historical debit request');
  qa.clients.get(qa.tokens.c).points_balance=0;
  await load(qa.tokens.c,'QA Stamp Member');
  checks.push('paused historical points visible but locked');
  invoice('QA-STAMPS-SALE','20');
  assert(q('#pointsEstimate').textContent.includes('لا يضيف ختمًا تلقائيًا')&&!q('#pointsEstimate').textContent.includes('النقاط المتوقعة'),'stamp invoice preview must not promise automatic stamp or points');
  q('#approve').click();await wait(()=>qa.sales.size===3&&!q('#loadCustomer').disabled,'stamp mode sale');
  assert([...qa.sales.values()].at(-1).points_earned===0&&qa.clients.get(qa.tokens.c).points_balance===0&&qa.stamps===0,'stamp sale must not invent points or automatic stamps');
  assert(q('#approvalStatus').textContent.includes('لم يُضف ختم تلقائيًا')&&!q('#approvalStatus').textContent.includes('النقاط المكتسبة'),'stamp sale receipt clearly requires separate staff stamp approval');
  checks.push('stamps-only invoice earns zero points, no automatic stamp, and honest cashier messages');
  await changeStore(qa.ids.storeA);await load(qa.tokens.a,'QA Member One');assert(q('#points').textContent==='200'&&window.veloraEmployee.branch_id===qa.ids.branch,'mode switching retains balance and assignment');checks.push('return to points store preserves balance');
  assert(document.documentElement.scrollWidth<=innerWidth+1,'page horizontal overflow');checks.push('cashier layout fits actual viewport');
  }
  assert(qa.errors.length===0,qa.errors.join('; '));
  const out=document.createElement('pre');out.id='qa-result';out.hidden=true;out.textContent=JSON.stringify({success:true,scenario:qa.scenario,viewport:innerWidth,checks});document.body.append(out);
 }catch(e){const out=document.createElement('pre');out.id='qa-result';out.hidden=true;out.textContent=JSON.stringify({success:false,scenario:qa.scenario,error:e.message,checks,errors:qa.errors,lastCalls:qa.log.slice(-4)});document.body.append(out)}
})();
