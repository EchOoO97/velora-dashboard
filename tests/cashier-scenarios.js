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
 function noWrites(){
  const writes=qa.log.filter(({name,body})=>name==='record-sale-transaction'||name==='redeem-reward'||name==='resolve-pending-sale'&&body.action==='close'||name==='stamp-loyalty'&&body.action!=='state'||name==='cashback-loyalty'&&body.action!=='state');
  assert(writes.length===0,'blocked context must not invoke a write');
  assert(qa.sales.size===0&&qa.redemptions.size===0&&qa.closed.size===0&&qa.stamps===0,'blocked context must not change a ledger');
  assert([...qa.clients.values()].every(x=>x.points_balance===0),'blocked context must not change customer points');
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
   invoice('QA-BLOCKED-BRANCH','10');
   assert(q('#approve').disabled,'valid customer and reviewed invoice must not bypass unavailable assignment');
   q('#approve').click();await tick();noWrites();
   assert(!pending(),'blocked approval must not create a pending sale');
   const previous={customer_id:qa.ids.a,amount:10,reference_number:'QA-PREVIOUS-BRANCH',branch_id:qa.ids.branch,request_id:crypto.randomUUID()};
   sessionStorage.setItem(saleKey(),JSON.stringify(previous));q('#reviewReady').click();
   assert(!q('#retrySale').classList.contains('hidden')&&q('#retrySale').disabled,'existing sale retry must stay blocked while assignment is unavailable');
   q('#retrySale').click();await tick();noWrites();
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
 try{
  if(qa.scenario!=='journey')await negativeScenario();
  else{
  await wait(()=>q('#cashierLogout')&&q('#rewardChoice').options.length===1,'initialization');
  assert(window.veloraEmployee.branch_id===qa.ids.branch,'assigned branch selected');assert(q('#cashierBranch').disabled,'assigned branch locked');assert(q('#approve').disabled,'empty sale disabled');checks.push('cashier initialization and assigned branch');
  const lookups=calls('cashier-get-customer').length;
  set('tokenInput','https://example.invalid/card.html?token='+qa.tokens.a+'#token='+qa.tokens.b);q('#loadCustomer').click();await tick();assert(calls('cashier-get-customer').length===lookups,'ambiguous QR must not call API');assert(q('#customerBox').style.display==='none','invalid card hidden');checks.push('ambiguous QR rejected before API');
  await load(location.origin+'/card.html#token='+qa.tokens.a,'QA Member One');assert(calls('cashier-get-customer').at(-1).body.store_id===qa.ids.storeA,'lookup store scope');checks.push('fragment card link resolves scoped customer');
  invoice('QA-INVALID','0');assert(q('#approve').disabled,'zero amount denied');set('invoiceTotal','1.234');q('#reviewReady').click();assert(q('#approve').disabled,'excess precision denied');set('invoiceTotal','125');set('invoiceNumber','');q('#reviewReady').click();assert(q('#approve').disabled,'missing reference denied');checks.push('manual invoice validation before approval');
  set('invoiceNumber','QA-FIRST');q('#reviewReady').click();assert(!q('#approve').disabled,'review unlocks');set('invoiceTotal','100');assert(q('#approve').disabled,'edit must invalidate review');q('#reviewReady').click();assert(!q('#approve').disabled,'review again');checks.push('edited totals require new review');
  window.confirm=()=>false;const writes=calls('record-sale-transaction').length;q('#approve').click();await tick();assert(calls('record-sale-transaction').length===writes,'confirmation canceled write');window.confirm=()=>true;checks.push('sale requires explicit confirmation');
  qa.holdSale=true;q('#approve').click();await wait(()=>qa.releaseSale,'held sale');assert(q('#approve').disabled&&q('#loadCustomer').disabled&&q('#cashierStore').disabled,'sale context locked');q('#approve').click();qa.releaseSale();await wait(()=>q('#points').textContent==='200'&&!q('#loadCustomer').disabled,'sale saved');assert(qa.sales.size===1,'one write');const first=calls('record-sale-transaction').at(-1).body;assert(first.branch_id===qa.ids.branch&&first.customer_id===qa.ids.a&&first.amount===100,'sale binding');checks.push('in-flight sale locks context and ignores double click');
  assert(q('#approve').disabled&&!pending(),'completed sale cannot resubmit');checks.push('confirmed sale updates balance and clears pending');
  invoice('QA-RETRY','50');qa.failSale='after';q('#approve').click();await wait(()=>pending()&&!q('#retrySale').disabled,'lost response retained');const saved=pending();assert(qa.sales.size===2&&q('#approve').disabled,'not a new sale');q('#retrySale').click();await wait(()=>!pending()&&q('#points').textContent==='300','retry confirmation');const retries=calls('record-sale-transaction').slice(-2);assert(JSON.stringify(retries[0].body)===JSON.stringify(retries[1].body),'retry exact payload');assert(qa.sales.size===2&&saved.request_id===retries[1].body.request_id,'no duplicate accrual');checks.push('post-commit response loss replays original invoice safely');
  qa.failReward=true;q('#redeemReward').click();await wait(()=>!q('#retryRedemption').disabled&&!q('#retryRedemption').classList.contains('hidden'),'redemption pending');q('#retryRedemption').click();await wait(()=>q('#points').textContent==='200'&&q('#retryRedemption').classList.contains('hidden'),'redemption reconciled');assert(qa.redemptions.size===1,'one redemption');checks.push('redemption retry does not deduct points twice');
  invoice('QA-NOT-SENT','10');qa.failSale='before';q('#approve').click();await wait(()=>pending()&&!q('#checkSale').disabled,'pending no commit');const notSent=pending();q('#checkSale').click();await wait(()=>!q('#checkSale').disabled,'status checked');assert(pending()?.request_id===notSent.request_id,'not found must retain pointer');checks.push('missing server result retains uncertain invoice');
  window.confirm=()=>false;q('#closeSale').click();await tick();assert(pending(),'canceled close retains pointer');window.confirm=()=>true;q('#closeSale').click();await wait(()=>!pending()&&!q('#loadCustomer').disabled,'close acknowledged');assert(qa.closed.has(notSent.request_id)&&q('#approve').disabled&&qa.sales.size===2,'close is not cancellation or new sale');checks.push('explicit close clears only unrecorded request');
  qa.holdCustomer=qa.tokens.a;set('tokenInput',qa.tokens.a);q('#loadCustomer').click();await wait(()=>qa.releaseCustomer,'hold first customer');await load(qa.tokens.b,'QA Member Two');qa.releaseCustomer();await tick();assert(q('#customerName').textContent==='QA Member Two'&&q('#points').textContent==='0','stale customer overwritten');checks.push('late customer lookup cannot replace newer customer');
  qa.holdCustomer=qa.tokens.a;set('tokenInput',qa.tokens.a);q('#loadCustomer').click();await wait(()=>qa.releaseCustomer,'hold cross store');await changeStore(qa.ids.storeB);qa.releaseCustomer();await tick();assert(q('#customerBox').style.display==='none'&&q('#approve').disabled,'old store customer hidden');checks.push('store switch rejects late customer response');
  await load(qa.tokens.c,'QA Stamp Member');assert(q('#cashierPoints').classList.contains('hidden')&&!q('#stampPanel').classList.contains('hidden'),'stamps visibility');assert(q('#stampRedeem').disabled,'insufficient stamps');set('stampReceipt','QA-S1');q('#stampEarn').click();await wait(()=>qa.stamps===1&&!q('#stampEarn').disabled,'stamp one');assert(q('#stampRedeem').disabled,'one stamp insufficient');set('stampReceipt','QA-S2');q('#stampEarn').click();await wait(()=>qa.stamps===2&&!q('#stampRedeem').disabled,'stamp two');q('#stampRedeem').click();await wait(()=>qa.stamps===0&&!q('#stampEarn').disabled,'stamp redeemed');checks.push('stamps-only progress and threshold redemption');
  invoice('QA-STAMPS-SALE','20');q('#approve').click();await wait(()=>qa.sales.size===3&&!q('#loadCustomer').disabled,'stamp mode sale');assert([...qa.sales.values()].at(-1).points_earned===0&&qa.clients.get(qa.tokens.c).points_balance===0&&qa.stamps===0,'stamp sale must not invent points or automatic stamps');checks.push('stamps-only invoice earns zero points and no automatic stamp');
  await changeStore(qa.ids.storeA);await load(qa.tokens.a,'QA Member One');assert(q('#points').textContent==='200'&&window.veloraEmployee.branch_id===qa.ids.branch,'mode switching retains balance and assignment');checks.push('return to points store preserves balance');
  assert(document.documentElement.scrollWidth<=innerWidth+1,'page horizontal overflow');checks.push('cashier layout fits actual viewport');
  }
  assert(qa.errors.length===0,qa.errors.join('; '));
  const out=document.createElement('pre');out.id='qa-result';out.hidden=true;out.textContent=JSON.stringify({success:true,scenario:qa.scenario,viewport:innerWidth,checks});document.body.append(out);
 }catch(e){const out=document.createElement('pre');out.id='qa-result';out.hidden=true;out.textContent=JSON.stringify({success:false,scenario:qa.scenario,error:e.message,checks,errors:qa.errors,lastCalls:qa.log.slice(-4)});document.body.append(out)}
})();
