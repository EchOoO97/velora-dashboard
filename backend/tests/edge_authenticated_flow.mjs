// Integration test uses isolated LOCAL Supabase Auth + Edge + SQL only.
// Test data is invented and lost when the GitHub runner is destroyed.
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {localStatus} from './write_local_edge_env.mjs';

const {api,anon,service}=localStatus();
const a='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const b='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
if(api!=='http://127.0.0.1:54321')throw Error('Hosted requests forbidden');
let checks=0;
async function req(route,data,key,token){
 const url=api+route;
 const headers={Accept:'application/json',apikey:key};
 if(token)headers.Authorization='Bearer '+token;
 if(data!==undefined)headers['Content-Type']='application/json';
 const response=await fetch(url,{method:'POST',headers,
  body:data===undefined?undefined:JSON.stringify(data),redirect:'manual',cache:'no-store',
  signal:AbortSignal.timeout(30000)});
 assert.ok(response.status<300||response.status>=400,'Redirect forbidden');
 assert.equal(response.url,url);
 let body;try{body=JSON.parse((await response.text()).slice(0,16384))}catch{body={error:'Non-JSON response'}}
 return {status:response.status,body,retryAfter:response.headers.get('retry-after'),cache:response.headers.get('cache-control')};
}
function expect(r,status,label){
 assert.equal(r.status,status,label+' status '+r.status+': '+String(r.body?.error||'').slice(0,110));
 checks++;
}
function sql(text){
 return execFileSync('docker',['exec','-i','supabase_db_velora-portable-local',
  'psql','-U','postgres','-d','postgres','-X','-v','ON_ERROR_STOP=1','-At'],
  {input:text,encoding:'utf8',timeout:15000,stdio:['pipe','pipe','pipe']}).trim();
}
function q(v){if(!uuid.test(v))throw Error('Unexpected SQL identifier');return "'"+v+"'";}
const email='velora-qa-'+randomUUID()+'@example.invalid';
const password=randomBytes(24).toString('hex');
const created=await req('/auth/v1/admin/users',{email,password,email_confirm:true},service,service);
assert.ok([200,201].includes(created.status),'Local Auth admin create status '+created.status);
const user=created.body.id||created.body.user?.id;
assert.match(user||'',uuid);checks++;
const login=await req('/auth/v1/token?grant_type=password',{email,password},anon);
expect(login,200,'Local password Auth');
const token=login.body.access_token;
assert.ok(typeof token==='string'&&token.length>50);checks++;
sql([
 "INSERT INTO public.profiles(id,platform_role) VALUES ("+q(user)+",'user') ON CONFLICT (id) DO NOTHING;",
 "INSERT INTO public.stores(id,name,slug,status) VALUES ("+q(a)+",'QA Restaurant','qa-local-restaurant','active'),("+q(b)+",'QA Foreign Store','qa-local-foreign','active');",
 "INSERT INTO public.store_members(store_id,user_id,role,status) VALUES ("+q(a)+","+q(user)+",'owner','active');",
 "INSERT INTO public.loyalty_programs(store_id,name,points_per_currency,currency) VALUES ("+q(a)+",'QA Points',2,'EGP');"
].join('\n'));
const overview=await req('/functions/v1/get-store-overview',{store_id:a},anon,token);
expect(overview,200,'Owner overview');
const foreign=await req('/functions/v1/get-store-overview',{store_id:b},anon,token);
assert.ok([400,403,404].includes(foreign.status),'Cross-store overview was allowed');checks++;
const otherBranches=await req('/functions/v1/store-branches',
 {store_id:b,action:'report',from_date:'2026-12-01',to_date:'2026-12-30'},anon,token);
expect(otherBranches,403,'Foreign branch report');
const ownBranches=await req('/functions/v1/store-branches',
 {store_id:a,action:'report',from_date:'2026-12-01',to_date:'2026-12-30'},anon,token);
expect(ownBranches,200,'Owner branch report');
async function checkActivity(web_card,points_redeemed,stamp_earned,stamps_redeemed){
 const res=await req('/functions/v1/store-launch-readiness',{store_id:a},anon,token);
 expect(res,200,'Read merchant activity without member credentials');
 assert.deepEqual(res.body.activity,{web_card,points_redeemed,stamp_earned,stamps_redeemed});
}
await checkActivity(false,false,false,false);
const registration=await req('/functions/v1/register-customer',
 {store_slug:'qa-local-restaurant',full_name:'QA Synthetic Member',phone:'01099998888'},anon);
expect(registration,201,'Local registration');
assert.equal(registration.body.success,true);
const publicToken=registration.body.public_token;
assert.match(publicToken||'',/^[a-f0-9]{32}$/);checks++;
const firstCard=await req('/functions/v1/get-customer-card',{public_token:publicToken},anon);
expect(firstCard,200,'First web card');assert.equal(firstCard.body.card?.points_balance,0);
const customer=firstCard.body.card?.customer_id;assert.match(customer||'',uuid);checks++;
await checkActivity(true,false,false,false);
const brandingBase={action:'save',store_id:a,program_title:'QA Club',logo_url:'',cover_url:'',background_color:'#123d35',text_color:'#ffffff',accent_color:'#edc785',reward_text:'QA gift',layout:'classic',value_per_point:null};
const brandingSave=body=>req('/functions/v1/card-branding',body,anon,token);
expect(await brandingSave({...brandingBase,stamp_mark:'heart'}),200,'Save brand stamp artwork');
expect(await brandingSave({...brandingBase,store_id:b,stamp_mark:'star'}),403,'Deny foreign artwork save');
expect(await brandingSave({...brandingBase,stamp_mark:'<img>'}),400,'Reject non-allowlisted artwork');
const savedBrand=await req('/functions/v1/get-customer-card',{public_token:publicToken},anon);
expect(savedBrand,200,'Customer reads artwork');
assert.equal(savedBrand.body.card.branding.stamp_mark,'heart');assert.equal(savedBrand.body.card.points_balance,0);checks+=2;
expect(await brandingSave(brandingBase),200,'Legacy v2 branding save');
assert.equal(sql("SELECT stamp_mark FROM velora_private.card_branding WHERE store_id="+q(a)),'heart','legacy save preserves new artwork');checks++;
const saleData={store_id:a,customer_id:customer,amount:25,reference_number:'QA-LOCAL-ONLY-001',request_id:randomUUID()};
const firstSale=await req('/functions/v1/record-sale-transaction',saleData,anon,token);
expect(firstSale,200,'Authenticated sale');assert.equal(firstSale.body.success,true);
const repeated=await req('/functions/v1/record-sale-transaction',saleData,anon,token);
expect(repeated,200,'Sale replay');
assert.equal(sql('SELECT count(*) FROM public.transactions WHERE store_id='+q(a)),'1');
assert.equal(sql('SELECT points_balance FROM public.customers WHERE id='+q(customer)),'50');checks+=2;
const afterSale=await req('/functions/v1/get-customer-card',{public_token:publicToken},anon);
expect(afterSale,200,'Card after sale');assert.equal(afterSale.body.card?.points_balance,50);checks++;
const reward=await req('/functions/v1/create-reward',
 {store_id:a,name:'QA Synthetic Free Dessert',points_required:20},anon,token);
expect(reward,201,'Owner reward creation');
const rewardId=reward.body.reward?.id;assert.match(rewardId||'',uuid);checks++;
const rewardBody={store_id:a,customer_id:customer,reward_id:rewardId};
const redeemPoints=body=>req('/functions/v1/redeem-reward',body,anon,token);
expect(await redeemPoints(rewardBody),400,'Reject missing redemption request ID');
const redemption={...rewardBody,request_id:randomUUID()};
const redeem=await redeemPoints(redemption);
expect(redeem,201,'Authorized redemption');
assert.equal(sql('SELECT points_balance FROM public.customers WHERE id='+q(customer)),'30');checks++;
await checkActivity(true,true,false,false);
const deniedSale=await req('/functions/v1/record-sale-transaction',
 {store_id:b,customer_id:customer,amount:10,reference_number:'QA-FOREIGN-DENIED',request_id:randomUUID()},anon,token);
assert.ok([403,404].includes(deniedSale.status),'Cross-store sale unexpectedly allowed');
assert.equal(sql('SELECT count(*) FROM public.transactions WHERE store_id='+q(b)),'0');checks+=2;
// Switch the same store to Stamps. Old points must survive without new points earnings.
const switched=await req('/functions/v1/stamp-loyalty',
 {action:'mode',store_id:a,mode:'stamps',stamps_required:3,reward_name:'QA Free Haircut'},anon,token);
expect(switched,200,'Switch to stamps-only');
const paused=await redeemPoints({...rewardBody,request_id:randomUUID()});
expect(paused,409,'Stamps-only mode must protect historical points');
assert.equal(paused.body.code,'points_paused');
const prior=await redeemPoints(redemption);
expect(prior,201,'Existing redemption still resolves after mode change');
assert.equal(prior.body.replayed,true);
assert.equal(prior.body.redemption_id,redeem.body.redemption_id);
assert.equal(sql('SELECT count(*) FROM public.redemptions WHERE customer_id='+q(customer)),'1');
const stampCard=await req('/functions/v1/get-customer-card',{public_token:publicToken},anon);
expect(stampCard,200,'Stamp card with historical points');
assert.equal(stampCard.body.card?.points_enabled,false,'points must be paused');
assert.equal(stampCard.body.card?.points_balance,30,'old points must not be deleted');
assert.equal(stampCard.body.card?.stamps?.enabled,true,'active stamp program required');
checks+=3;
const stampsOnlySale=await req('/functions/v1/record-sale-transaction',
 {store_id:a,customer_id:customer,amount:10,reference_number:'QA-STAMPS-INVOICE-001',request_id:randomUUID()},anon,token);
expect(stampsOnlySale,200,'Invoice after stamps-only switch');
assert.equal(sql('SELECT points_balance FROM public.customers WHERE id='+q(customer)),'30','stamps-only invoice added points');
checks++;
for(let i=1;i<=3;i++){
 const item={store_id:a,customer_id:customer,action:'earn',request_id:randomUUID(),reference_number:'QA-STAMP-VISIT-'+i};
 const earned=await req('/functions/v1/stamp-loyalty',item,anon,token);
 expect(earned,200,'Earn stamp '+i);
 if(i===1){
  const replay=await req('/functions/v1/stamp-loyalty',item,anon,token);
  expect(replay,200,'Idempotent stamp replay');
 }
}
const earnedCard=await req('/functions/v1/get-customer-card',{public_token:publicToken},anon);
expect(earnedCard,200,'Stamp card after visits');
assert.equal(Number(earnedCard.body.card?.stamps?.balance),3,'three earned stamps missing');
assert.equal(earnedCard.body.card?.points_balance,30,'stamps must not spend old points');
assert.equal(earnedCard.body.card?.branding?.stamp_mark,'heart','stamp earning preserves merchant artwork');
checks+=2;
await checkActivity(true,true,true,false);
const stampRedeem=await req('/functions/v1/stamp-loyalty',
 {store_id:a,customer_id:customer,action:'redeem',request_id:randomUUID()},anon,token);
expect(stampRedeem,200,'Redeem finished stamp book');
const usedCard=await req('/functions/v1/get-customer-card',{public_token:publicToken},anon);
expect(usedCard,200,'Stamp card after redemption');
assert.equal(Number(usedCard.body.card?.stamps?.balance),0,'redeemed stamp balance should reset');
assert.equal(usedCard.body.card?.points_balance,30,'stamp redemption must not debit stored points');
checks+=2;
// Real cashier scan, card reissue and disable must invalidate the old QR.
// This uses only synthetic disposable memberships/cards on the local runner.
const cashierBefore=await req('/functions/v1/cashier-get-customer',{store_id:a,public_token:publicToken},anon,token);
expect(cashierBefore,200,'Cashier can read active web card');
assert.equal(cashierBefore.body.card?.customer_id,customer,'cashier matched wrong member');checks++;
const cardId=sql('SELECT id FROM public.wallet_cards WHERE customer_id='+q(customer));
assert.match(cardId,uuid);checks++;
const lookup=(route,body)=>req('/functions/v1/'+route,{store_id:a,...body},anon,token);
const getDetail=()=>lookup('get-wallet-card-details',{card_id:cardId});
const detail=await getDetail();
expect(detail,200,'Read mutable card version');
const version=detail.body.wallet_card.card_version;
assert.ok(Number.isInteger(version)&&version>0&&!('public_token' in detail.body.wallet_card));checks++;
for(const [search_by,search] of [['phone','٩۸٨٨٨'],['name','Synthetic Member'],['serial',detail.body.wallet_card.serial_number]]){
 const found=await lookup('list-wallet-cards',{search_by,search,status:'active'});
 expect(found,200,'Manager finds active card by '+search_by);
 const match=found.body.wallet_cards.find(c=>c.id===cardId);
 assert.ok(match?.customers?.full_name==='QA Synthetic Member'&&!('phone' in match.customers)&&!('public_token' in match));checks++;
}
const reissueData={store_id:a,card_id:cardId,expected_version:version,request_id:randomUUID(),action:'reissue',reason:'QA Local Card Reissue'};
const manage=data=>lookup('manage-web-card',data);
expect(await manage({...reissueData,expected_version:undefined}),400,'Missing card version rejected');
const secondId=randomUUID();
const rotationRace=await Promise.all([reissueData,{...reissueData,request_id:secondId}].map(manage));
const rotationWinner=rotationRace.findIndex(r=>r.status===200);
assert.ok(rotationWinner>=0,'One card rotation must succeed');
const reissued=rotationRace[rotationWinner];
expect(rotationRace[1-rotationWinner],409,'Another manager view cannot replace the just-issued card');
assert.ok(!rotationRace[1-rotationWinner].body.public_token);checks++;
// Both commands are identical except for the idempotency key.
if(rotationWinner===1)reissueData.request_id=secondId;
expect(await manage({...reissueData,reason:'Different reason'}),409,'Cannot alter the audited reason on replay');
expect(await manage({...reissueData,action:'disable',request_id:randomUUID()}),409,'A stale editor cannot disable the new card');
expect(reissued,200,'Manager reissues web card');
assert.equal(reissued.body.success,true);
const newToken=reissued.body.public_token;
assert.match(newToken||'',/^[a-f0-9]{32}$/);
assert.notEqual(newToken,publicToken);checks+=2;
const replayReissue=await req('/functions/v1/manage-web-card',reissueData,anon,token);
expect(replayReissue,200,'Reissue replay must be safe');
assert.equal(replayReissue.body.replayed,true);
assert.equal(replayReissue.body.public_token,newToken);checks+=2;
const expiredCard=await req('/functions/v1/get-customer-card',{public_token:publicToken},anon);
expect(expiredCard,404,'Obsolete card token');
const expiredAtCashier=await req('/functions/v1/cashier-get-customer',{store_id:a,public_token:publicToken},anon,token);
expect(expiredAtCashier,404,'Obsolete cashier QR');
const activeAgain=await req('/functions/v1/get-customer-card',{public_token:newToken},anon);
expect(activeAgain,200,'New reissued card token');
assert.equal(activeAgain.body.card?.points_balance,30,'Reissue must preserve historical points');
assert.equal(Number(activeAgain.body.card?.stamps?.balance),0,'Reissue must preserve stamp state');checks+=2;
await checkActivity(true,true,true,true);
const cashierAfter=await req('/functions/v1/cashier-get-customer',{store_id:a,public_token:newToken},anon,token);
expect(cashierAfter,200,'Cashier reads new QR');
const disableData={store_id:a,card_id:cardId,request_id:randomUUID(),action:'disable',reason:'QA Local Disable Card',expected_version:version+1};
const disabled=await manage(disableData);
expect(disabled,200,'Manager disables web card');
const retryDisable=await manage(disableData);
expect(retryDisable,200,'Safe disable replay');
assert.ok(retryDisable.body.replayed&&!retryDisable.body.public_token);checks++;
expect(await manage(reissueData),409,'Superseded request cannot retrieve the token');
const off=await lookup('list-wallet-cards',{status:'disabled',search_by:'name',search:'Synthetic Member'});
expect(off,200,'Filter disabled cards');
assert.equal(off.body.wallet_cards[0]?.id,cardId);checks++;
assert.equal((await getDetail()).body.wallet_card.card_version,version+2);checks++;
assert.equal(sql('SELECT count(*) FROM velora_private.card_actions WHERE card_id='+q(cardId)),'2');checks++;
const blockedCard=await req('/functions/v1/get-customer-card',{public_token:newToken},anon);
expect(blockedCard,404,'Disabled web card unavailable');
const blockedCashier=await req('/functions/v1/cashier-get-customer',{store_id:a,public_token:newToken},anon,token);
expect(blockedCashier,404,'Disabled QR unavailable at cashier');
assert.equal(sql('SELECT points_balance FROM public.customers WHERE id='+q(customer)),'30','Card lifecycle changed points');checks++;
await checkActivity(false,true,true,true);
// Run after the disable checks so the extra card cannot affect the activity assertions.
const enroll=(slug,phone)=>req('/functions/v1/register-customer',{
 store_slug:slug,full_name:'عميل تجريبي',phone
},anon);
const variants=['+20 (100) 888-1122','٢٠١٠٠٨٨٨١١٢٢','+۲۰۱۰۰۸۸۸۱۱۲۲'];
const race=await Promise.all(variants.map(phone=>enroll('qa-local-restaurant',phone)));
assert.deepEqual(race.map(r=>r.status).sort(),[201,409,409],'Exactly one registration across digit forms');checks++;
const winner=race.find(r=>r.status===201);
assert.ok(/^[a-f0-9]{32}$/.test(winner.body.public_token),'One issued credential');checks++;
for(const rejected of race.filter(r=>r.status===409)){
 assert.deepEqual(Object.keys(rejected.body),['error'],'Duplicate response contains no membership fields');
 assert.ok(!rejected.body.error.includes(winner.body.public_token),'No credential in duplicate message');checks+=2;
}
// Five attempts per ten-minute window. Allow a single boundary crossing.
let limited;
for(let i=0;i<8;i++){
 const res=await enroll('qa-local-restaurant',variants[i%variants.length]);
 if(res.status===429){limited=res;break;}
 assert.equal(res.status,409,'Duplicate within the rate limit');
 assert.deepEqual(Object.keys(res.body),['error']);
}
assert.ok(limited,'Formatting must not create a separate rate limit');checks++;
assert.ok(Number.isInteger(limited.body.retry_after)&&limited.body.retry_after>=1&&limited.body.retry_after<=600);
assert.equal(limited.retryAfter,String(limited.body.retry_after));
assert.equal(limited.cache,'no-store');
assert.deepEqual(Object.keys(limited.body).sort(),['error','retry_after']);checks+=4;
assert.equal(sql("SELECT count(*) FROM public.customers c JOIN public.wallet_cards w ON w.customer_id=c.id AND w.store_id=c.store_id WHERE c.store_id="+q(a)+" AND ltrim(c.phone,'+')='201008881122' AND w.wallet_type='web'"),'1');checks++;
const separate=await enroll('qa-local-foreign',variants[1]);
expect(separate,201,'Same phone in a separate store is independent');
assert.ok(separate.body.public_token&&separate.body.public_token!==winner.body.public_token,'Separate private credentials');checks++;
const foreignLookup=await req('/functions/v1/cashier-get-customer',{
 store_id:a,public_token:separate.body.public_token
},anon,token);
expect(foreignLookup,404,'Other store card rejected even for matching phone');
console.log('PASS real local Auth+Edge+SQL: '+checks+' checks; registration, points, stamps, rewards, tenant isolation, QR reissue and disable. No real data.');
