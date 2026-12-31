import test from 'node:test';
import assert from 'node:assert/strict';
import {walletView,applePassSource,googlePassObject} from './native-pass-model.mjs';
import {upsertGoogleObject,deactivateGoogleObject,syncGoogleWallet} from './google-wallet-issuer.mjs';
import {runWalletSync} from './sync-worker.mjs';

const issuance='11111111-1111-4111-8111-111111111111',scan='a'.repeat(32);
const lease={lease_id:'77777777-7777-4777-8777-777777777777',digest:'c'.repeat(64),issuance_id:issuance};
const snapshot=()=>({
 issuance_id:issuance,scan_token:scan,store_name:'QA 5Roosters',
 points_balance:230,points_enabled:true,
 logo_url:'https://cdn.example.invalid/qa.png',
 branding:{program_title:'QA Chicken Club',background_color:'#173a2d',
 text_color:'#fffdfa',accent_color:'#e8bd71',cover_url:'https://cdn.example.invalid/cover.webp',
 layout:'cover',reward_text:'QA test reward'},
 stamps:{enabled:true,balance:3,stamps_required:8,reward_name:'QA free drink'},
 web_token:'never-expose-this-private-web-card-token',phone:'01000000000'
});
test('wallet uses per-issuance serial, independent scan credential and safe localized fields',()=>{
 const v=walletView(snapshot());
 assert.equal(v.serial,issuance);assert.equal(v.barcode,scan);
 assert.equal(v.fields[0].key,'points');assert.equal(v.fields[0].value,'230');
 assert.equal(v.fields[1].key,'stamps');assert.equal(v.fields[1].value,'3 / 8');
 assert.equal(v.logo,'https://cdn.example.invalid/qa.png');assert.equal(v.cover,'https://cdn.example.invalid/cover.webp');
 assert.ok(!JSON.stringify(v).includes('never-expose'));assert.ok(!JSON.stringify(v).includes('01000000000'));
});
test('stamps-only card presents stamps first and retains historical points as secondary',()=>{
 const s=snapshot();s.points_enabled=false;const v=walletView(s);
 assert.equal(v.fields[0].key,'stamps');assert.equal(v.fields[1].key,'points');
 assert.equal(v.fields[1].label,'النقاط السابقة');
 assert.ok(v.notes.some(x=>x.key==='stamp_reward'));
});
test('branding and stale or invalid states fail closed without leaking URLs',()=>{
 const s=snapshot();s.logo_url='javascript:alert(1)';s.branding.cover_url='http://insecure.test/cover.png';
 s.branding.background_color='#fff';s.branding.text_color='bad';
 const v=walletView(s);
 assert.equal(v.logo,null);assert.equal(v.cover,null);
 assert.equal(v.background,'#18382f');assert.equal(v.foreground,'#ffffff');
 for(const change of [
  {issuance_id:'x'.repeat(36)},{scan_token:'not-hex'},{points_balance:-2},
  {points_balance:1.4},{points_enabled:false,stamps:{enabled:false}}
 ])assert.throws(()=>walletView({...snapshot(),...change}));
});
test('Apple and Google pass projections are consistent but are not signed wallet artifacts',()=>{
 const apple=applePassSource(snapshot(),{passTypeIdentifier:'pass.qa.velora',teamIdentifier:'A1B2C3D4E5'});
 assert.equal(apple.pass.serialNumber,issuance);
 assert.equal(apple.pass.barcodes[0].message,scan);
 assert.match(apple.pass.backgroundColor,/^rgb\(/);
 assert.equal(apple.pass.storeCard.primaryFields[0].key,'points');
 assert.equal(apple.assets.strip,'https://cdn.example.invalid/cover.webp');
 const google=googlePassObject(snapshot(),{issuerId:'123456',classId:'123456.velora'});
 assert.equal(google.id,'123456.'+issuance);
 assert.equal(google.barcode.value,scan);
 assert.equal(google.state,'ACTIVE');
 assert.equal(google.textModulesData[0].id,'points');
 assert.ok(!JSON.stringify(google).includes('never-expose'));
 assert.throws(()=>applePassSource(snapshot(),{passTypeIdentifier:'invalid',teamIdentifier:'XX'}));
 assert.throws(()=>googlePassObject(snapshot(),{issuerId:'bad',classId:'bad'}));
});
const ok=data=>({ok:true,status:200,json:async()=>data});
const missing={ok:false,status:404,json:async()=>({})};
test('Google object update is class-scoped and never overwrites an unrelated class',async()=>{
 const object=googlePassObject(snapshot(),{issuerId:'123456',classId:'123456.velora'});
 const calls=[];const fetcher=async(url,opts)=>{
  calls.push({url,method:opts?.method||'GET',body:opts?.body});
  return opts?.method==='PUT'?ok({}):ok({id:object.id,classId:object.classId});
 };
 assert.equal(await upsertGoogleObject(object,'temporary-test-access',fetcher),object.id);
 assert.deepEqual(calls.map(x=>x.method),['GET','PUT']);
 assert.equal(JSON.parse(calls[1].body).barcode.value,scan);
 await assert.rejects(()=>upsertGoogleObject(object,'temporary-test-access',async()=>ok({id:object.id,classId:'different.class'})),/mismatch/);
});
test('Google object missing GET creates once; raced POST 409 re-checks and updates',async()=>{
 const object=googlePassObject(snapshot(),{issuerId:'123456',classId:'123456.velora'});
 let index=0;const calls=[];
 const fetcher=async(url,opts)=>{
  const method=opts?.method||'GET';calls.push(method);
  if(index++===0)return missing;
  if(method==='POST')return {ok:false,status:409,json:async()=>({})};
  return method==='PUT'?ok({}):ok({id:object.id,classId:object.classId});
 };
 assert.equal(await upsertGoogleObject(object,'qa',fetcher),object.id);
 assert.deepEqual(calls,['GET','POST','GET','PUT']);
 const fresh=[];const create=async(url,opts)=>{fresh.push(opts?.method||'GET');return fresh.length===1?missing:ok({})};
 assert.equal(await upsertGoogleObject(object,'qa',create),object.id);
 assert.deepEqual(fresh,['GET','POST']);
});
test('Google deactivation checks class, uses INACTIVE patch, treats missing object as already revoked',async()=>{
 const id='123456.'+issuance,path=[];
 const fetcher=async(url,opts)=>{
  path.push({method:opts?.method||'GET',body:opts?.body,url});
  return opts?.method==='PATCH'?ok({}):ok({id,classId:'123456.velora'});
 };
 assert.equal(await deactivateGoogleObject(id,'123456.velora','qa',fetcher),id);
 assert.deepEqual(path.map(x=>x.method),['GET','PATCH']);
 assert.deepEqual(JSON.parse(path[1].body),{state:'INACTIVE'});
 assert.equal(await deactivateGoogleObject(id,'123456.velora','qa',async()=>missing),id);
 await assert.rejects(()=>deactivateGoogleObject(id,'123456.velora','qa',async()=>ok({id,classId:'other'})),/mismatch/);
});
test('Google sync refuses malformed revocation issuance and disabled issuer before signing',async()=>{
 for(const bad of [
  'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  '1'.repeat(35)+'-',
  '../../123456',
  '123456'
 ]){
  await assert.rejects(()=>syncGoogleWallet({active:false,issuance_id:bad},
   {enabled:true,issuerId:'123456',classId:'123456.velora'},async()=>{throw Error('Should not call network')}),/Invalid issuer or issuance/);
 }
 await assert.rejects(()=>syncGoogleWallet({active:false,issuance_id:issuance},
  {enabled:false,issuerId:'123456',classId:'123456.velora'}),/not enabled/);
});
test('wallet sync worker acknowledges success and failure without exposing private snapshots',async()=>{
 const job={...lease,provider:'google',snapshot:{active:false,issuance_id:issuance,scan_token:scan}};
 let claims=0;const calls=[];
 const db={rpc:async(name,args)=>{
  calls.push({name,args});
  if(name==='claim_wallet_sync')return {data:claims++===0?[job]:[]};
  if(name==='finish_wallet_sync')return {data:true};
  throw Error('Unknown RPC');
 }};
 const result=await runWalletSync(db,'google',async s=>assert.deepEqual(s,{active:false,issuance_id:issuance}),5);
 assert.deepEqual(result,{processed:1,confirmed:1,failed:0,leaseLost:0});
 assert.equal(calls[1].args.p_success,true);
 let claims2=0;
 const db2={rpc:async(name,args)=>name==='claim_wallet_sync'?
  {data:claims2++===0?[{...job,provider:'apple'}]:[]}:{data:true}};
 const failed=await runWalletSync(db2,'apple',async()=>{throw Error('credential leak not logged')},2);
 assert.deepEqual(failed,{processed:1,confirmed:0,failed:1,leaseLost:0});
 assert.equal(calls.filter(x=>x.name==='finish_wallet_sync').length,1);
});
test('wallet sync invalid configuration and lost leases fail safe',async()=>{
 const db={rpc:async(name)=>name==='claim_wallet_sync'?
  {data:[{...lease,provider:'google',snapshot:{active:false}}]}:{data:false}};
 assert.deepEqual(await runWalletSync(db,'google',async()=>{},1),{processed:1,confirmed:0,failed:0,leaseLost:1});
 await assert.rejects(()=>runWalletSync(db,'stripe',async()=>{},1),/Invalid wallet sync configuration/);
 await assert.rejects(()=>runWalletSync(db,'google',async()=>{},21),/Invalid wallet sync configuration/);
 await assert.rejects(()=>runWalletSync({rpc:async()=>({error:{message:'mock'}})},'google',async()=>{},1),/claim failed/);
});

import {packageApplePass} from './apple-package.mjs';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
test('offline Apple package: detached signature, brand, independent QR and no web token',()=>{
 return testPackage();
});
async function testPackage(){
 const cwd=mkdtempSync(join(tmpdir(),'pass-test-'));
 const run=(bin,...args)=>execFileSync(bin,args,{cwd,stdio:['ignore','pipe','pipe']});
 try{
  run('openssl','req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=Test CA','-keyout','ca.key','-out','ca.pem');
  run('openssl','req','-newkey','rsa:2048','-nodes','-subj','/CN=Test/UID=pass.invalid.qa/OU=ABCDEFGHIJ','-keyout','leaf.key','-out','leaf.csr');
  run('openssl','x509','-req','-in','leaf.csr','-CA','ca.pem','-CAkey','ca.key','-CAcreateserial','-days','1','-out','leaf.pem');
  const identity={teamIdentifier:'ABCDEFGHIJ',passTypeIdentifier:'pass.invalid.qa',certificate:join(cwd,'leaf.pem'),key:join(cwd,'leaf.key'),intermediate:join(cwd,'ca.pem')};
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR7kAAAAASUVORK5CYII=','base64');
  const images={'icon.png':png,'icon@2x.png':png};
  await assert.rejects(packageApplePass(snapshot(),identity,{}),/icons/);
  await assert.rejects(packageApplePass(snapshot(),identity,{...images,'../key.png':png}),/asset/);
  await assert.rejects(packageApplePass(snapshot(),{...identity,teamIdentifier:'AAAAAAAAAA'},images),/identity/);
  writeFileSync(join(cwd,'test.pkpass'),await packageApplePass(snapshot(),identity,images));
  run('unzip','-q','test.pkpass');
  const verified=run('openssl','cms','-verify','-binary','-inform','DER','-in','signature','-content','manifest.json','-CAfile','ca.pem','-purpose','any');
  assert.deepEqual(Object.keys(JSON.parse(verified)).sort(),['icon.png','icon@2x.png','pass.json']);
  const body=run('unzip','-p','test.pkpass','pass.json').toString();
  assert.ok(!body.includes(snapshot().web_token));
  assert.equal(JSON.parse(body).barcodes[0].message,scan);
  assert.equal(JSON.parse(body).organizationName,snapshot().store_name);
 }finally{rmSync(cwd,{recursive:true,force:true});}
}

import {appleUpdate} from './apple-package.mjs';
import {issueGoogleWallet} from './google-wallet-issuer.mjs';
import {generateKeyPairSync,verify} from 'node:crypto';

test('both providers prefer card artwork and fall back to merchant artwork',()=>{
 const s=snapshot();
 s.branding.logo_url='https://cdn.example.invalid/brand.png';
 assert.equal(applePassSource(s,{passTypeIdentifier:'pass.invalid.qa',teamIdentifier:'ABCDEFGHIJ'}).assets.logo,s.branding.logo_url);
 assert.equal(googlePassObject(s,{issuerId:'123',classId:'123.shop'}).logo.sourceUri.uri,s.branding.logo_url);
 s.branding.logo_url='https://cdn.example.invalid/logo#private';
 assert.equal(walletView(s).logo,s.logo_url);
 assert.throws(()=>walletView({...s,web_token:scan}));
 assert.throws(()=>walletView({...s,active:false}));
});
test('Apple updates retain identity and remove credentials and balances from revoked display',()=>{
 const config={passTypeIdentifier:'pass.invalid.qa',teamIdentifier:'ABCDEFGHIJ',webServiceURL:'https://passes.example.invalid/'};
 const record={serial:issuance,passTypeIdentifier:config.passTypeIdentifier,authenticationToken:'x'.repeat(48)};
 const s={...snapshot(),active:true,points_balance:51};
 const updated=appleUpdate(s,config,record);
 assert.equal(updated.storeCard.primaryFields[0].value,'51');
 assert.equal(updated.barcodes[0].message,scan);
 const revoked=appleUpdate({...s,active:false},config,record);
 assert.equal(revoked.voided,true);
 assert.equal(revoked.serialNumber,updated.serialNumber);
 assert.equal(revoked.authenticationToken,updated.authenticationToken);
 assert.ok(!revoked.barcodes&&!JSON.stringify(revoked).includes(scan)&&!JSON.stringify(revoked).includes('points'));
 assert.throws(()=>appleUpdate(s,config,{...record,serial:'other'}));
 assert.throws(()=>appleUpdate(s,{...config,webServiceURL:'http://example.invalid'},record));
 assert.throws(()=>appleUpdate(s,config,{...record,authenticationToken:scan}));
});
test('Google save link, rebrand and revoke use isolated mock transport and one issuance',async()=>{
 const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
 const config={enabled:true,issuerId:'123',classId:'123.shop',serviceAccount:{
  client_email:'test@qa.invalid.gserviceaccount.com',private_key:privateKey.export({type:'pkcs8',format:'pem'})}};
 const writes=[];
 const mock=async(url,opts)=>{
  assert.equal(opts.redirect,'error');assert.ok(opts.signal instanceof AbortSignal);
  if(url==='https://oauth2.googleapis.com/token')return ok({access_token:'test-only'});
  assert.ok(url.endsWith('/genericObject/123.'+issuance));
  if(!opts.method)return ok({id:'123.'+issuance,classId:config.classId});
  writes.push(JSON.parse(opts.body));return ok({});
 };
 const s={...snapshot(),active:true};
 const link=await issueGoogleWallet(s,config,mock);
 const [header,body,sig]=new URL(link).pathname.split('/').pop().split('.');
 assert.ok(verify('RSA-SHA256',Buffer.from(header+'.'+body),publicKey,Buffer.from(sig,'base64url')));
 const payload=JSON.parse(Buffer.from(body,'base64url'));
 assert.deepEqual(payload.payload.genericObjects,[{id:'123.'+issuance}]);
 assert.ok(!JSON.stringify(payload).includes(scan));
 s.branding.background_color='#321abc';s.points_balance=87;
 await syncGoogleWallet(s,config,mock);
 assert.equal(writes[1].hexBackgroundColor,'#321abc');
 assert.equal(writes[1].textModulesData[0].body,'87');
 await syncGoogleWallet({active:false,issuance_id:issuance},config,mock);
 assert.deepEqual(writes[2],{state:'INACTIVE'});
 await assert.rejects(issueGoogleWallet({...s,active:false},config,mock),/Active membership/);
 assert.equal(writes.length,3);
});
test('wrong-generation job cannot dispatch a replacement scan token',async()=>{
 const db={rpc:async(name,args)=>{
  if(name==='claim_wallet_sync')return {data:[{...lease,provider:'apple',snapshot:{...snapshot(),active:true,issuance_id:'replacement'}}]};
  assert.equal(args.p_success,false);return {data:true};
 }};
 let dispatched=false;
 const result=await runWalletSync(db,'apple',async()=>{dispatched=true},1);
 assert.equal(dispatched,false);assert.equal(result.failed,1);
});

import {deliverWalletCard} from './issuance.mjs';
test('delivery binds a private web registration to a fresh active generation and tracks it before issuing',async()=>{
 const webToken='b'.repeat(32),card_id='22222222-2222-4222-8222-222222222222';
 const state={...snapshot(),card_id,active:true};delete state.web_token;delete state.phone;
 let revoked=false,registered=false,calls=0;
 const db={rpc:async(name,args)=>{
  calls++;
  if(name==='prepare_native_wallet_card'){
   assert.equal(args.p_public_token,webToken);
   return {data:{issuance_id:issuance,card_id,scan_token:scan}};
  }
  if(name==='register_wallet_sync'){registered=true;return {data:true}}
  assert.equal(name,'get_wallet_sync_snapshot');
  return {data:revoked?{active:false,issuance_id:issuance}:state};
 }};
 const link='https://pay.google.com/gp/v/save/mock.body.sig';
 const options={provider:'google',webToken,db,issue:async s=>{
  assert.ok(registered);assert.equal(s.scan_token,scan);assert.ok(!JSON.stringify(s).includes(webToken));return link;
 }};
 await assert.rejects(deliverWalletCard(options),/unavailable/);assert.equal(calls,0);
 options.enabled=true;
 assert.equal(await deliverWalletCard(options),link);assert.equal(calls,4);
 await assert.rejects(deliverWalletCard({...options,issue:async()=> 'https://example.invalid/'}),/unavailable/);
 await assert.rejects(deliverWalletCard({...options,issue:async()=>{revoked=true;return link}}),/unavailable/);
 let attempted=false;
 await assert.rejects(deliverWalletCard({...options,issue:async()=>{attempted=true}}),/unavailable/);
 assert.equal(attempted,false);
});

import {authorizeApplePass,appleRefreshHint,applePushOutcome} from './apple-updates.mjs';
test('PassKit authorization binds the independent credential to one pass and generation',()=>{
 const passTypeIdentifier='pass.invalid.qa',token='x'.repeat(48);
 const record={serial:issuance,passTypeIdentifier,authenticationToken:token};
 const request={serial:issuance,passTypeIdentifier,authorization:'ApplePass '+token};
 assert.equal(authorizeApplePass(request,record),true);
 for(const changes of [{serial:'other'},{passTypeIdentifier:'pass.invalid.other'},
  {authorization:'ApplePass '+scan},{authorization:'Bearer '+token},
  {authorization:'ApplePass '+'y'.repeat(48)},{authorization:null}]){
  assert.equal(authorizeApplePass({...request,...changes},record),false);
 }
 assert.equal(authorizeApplePass(request,null),false);
});
test('Apple refresh hints reveal no pass data and can refresh a revoked generation',()=>{
 const identity={passTypeIdentifier:'pass.invalid.qa',teamIdentifier:'ABCDEFGHIJ',webServiceURL:'https://passes.example.invalid/'};
 const registration={serial:issuance,passTypeIdentifier:identity.passTypeIdentifier,active:true};
 const record={...registration,authenticationToken:'x'.repeat(48)};
 for(const active of [true,false]){
  const state={...snapshot(),active};
  assert.deepEqual(appleRefreshHint(state,identity,record,registration),{topic:identity.passTypeIdentifier,payload:{}});
  for(const changes of [{active:false},{serial:'other'},{passTypeIdentifier:'pass.invalid.other'}]){
   assert.throws(()=>appleRefreshHint(state,identity,record,{...registration,...changes}),/registration/);
  }
 }
});
test('APNs retries and delayed invalidations preserve later registrations',()=>{
 const invalid={status:410,reason:'Unregistered',timestamp:1700000000000};
 assert.equal(applePushOutcome(invalid,invalid.timestamp-1),'retire-registration');
 for(const offset of [0,1])assert.equal(applePushOutcome(invalid,invalid.timestamp+offset),'retry');
 for(const status of [500,429,503])assert.equal(applePushOutcome({status}),'retry');
 assert.equal(applePushOutcome({status:200}),'accepted');
 for(const response of [null,{status:403},{status:410},{...invalid,timestamp:null}]){
  assert.equal(applePushOutcome(response,1700000000000),'review');
 }
});
test('Google rejects wrong object even in the same class and enforces transport bounds',async()=>{
 const object=googlePassObject(snapshot(),{issuerId:'123',classId:'123.shop'});
 let calls=0;
 const fetcher=async(url,options)=>{
  calls++;
  assert.equal(options.redirect,'error');
  assert.ok(options.signal instanceof AbortSignal);
  assert.equal(options.method,undefined);
  return ok({id:'123.other',classId:object.classId});
 };
 await assert.rejects(upsertGoogleObject(object,'qa',fetcher),/mismatch/);
 await assert.rejects(deactivateGoogleObject(object.id,object.classId,'qa',fetcher),/mismatch/);
 await assert.rejects(deactivateGoogleObject(object.id,'321.shop','qa',fetcher),/identity/);
 assert.equal(calls,2);
});
test('worker never dispatches or acknowledges a malformed or foreign-provider lease',async()=>{
 const job={...lease,provider:'apple',snapshot:{issuance_id:issuance,active:false}};
 for(const changes of [{provider:'google'},{provider:null},{lease_id:'bad'},{lease_id:[lease.lease_id]},{digest:'bad'},{digest:[lease.digest]}]){
  let calls=0;
  const db={rpc:async()=>{calls++;return {data:[{...job,...changes}]}}};
  await assert.rejects(runWalletSync(db,'apple',async()=>{calls++},1),/Invalid wallet lease/);
  assert.equal(calls,1);
 }
});
