import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {walletView,applePassSource,googlePassObject} from "../wallet/native-pass-model.mjs";
const read=name=>readFileSync(new URL("../"+name,import.meta.url),"utf8");
const pages=["index.html","store-dashboard.html","velora-cashier-pos.html","register.html","card.html","owner-activate.html","registration-qr.html"];
for(const page of pages)test("inline script syntax: "+page,()=>{
 const html=read(page);
 for(const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))if(m[1].trim())new Function(m[1]);
});
const pos=read("velora-cashier-pos.html");
function extract(start,end){const a=pos.indexOf(start),b=pos.indexOf(end,a);assert.ok(a>=0&&b>a);return pos.slice(a,b)}
const parse=new Function("location",extract("function tokenFromText(value){","\nfunction showCashierTier")+"\nreturn tokenFromText")({href:"https://example.com/velora-cashier-pos.html"});
const token="a".repeat(32);
for(const [name,input,expected] of [
 ["raw QR",token.toUpperCase(),token],["fragment URL","https://example.com/card.html#token="+token,token],
 ["legacy URL","https://example.com/card.html?token="+token,token],
 ["ambiguous URL","https://example.com/card.html?token="+token+"#token="+token,null],
 ["wrong path","https://example.com/register.html?token="+token,null],
 ["truncated token",token.slice(1),null],
 ["overlong token","https://example.com/card.html#token="+token+"a",null]
])test("cashier token: "+name,()=>assert.equal(parse(input),expected));
const receipt=new Function(extract("function parseReceipt(text){",'$("readInvoice").onclick=')+"\nreturn parseReceipt")();
for(const [name,input,invoice,total] of [
 ["final total wins","Invoice No: INV-123\nSubtotal 500\nVAT 70\nTotal 570\nGrand Total 550","INV-123","550.00"],
 ["Arabic digits","رقم الفاتورة: ١٢٣\nالإجمالي المستحق ١٬٢٣٤٫٥٦","123","1234.56"],
 ["bilingual receipt","Invoice No / رقم الفاتورة: ٩٢\nالإجمالي النهائي | Grand Total: EGP 45.00","92","45.00"],
 ["RTL amount first","١٢٣ :رقم الفاتورة\n٤٥٫٥٠ ج.م :المبلغ المستحق","123","45.50"],
 ["bilingual weak total","رقم الإيصال | Receipt Number: B-55\nTotal / الإجمالي: 35\nGrand Total: 50","B-55","50.00"],
 ["conflict around heading","Invoice # 123\n12 Grand Total 21","123",""],
 ["damaged competing code","VL-"+"A".repeat(32)+"\nVL-ABCD\nTotal 50","",""],
 ["small invoice","Receipt # A-7\nTotal 9.50","A-7","9.50"],
 ["ambiguous totals","Invoice No: 1\nTotal 100\nTotal 200","1",""],
 ["next line","Total\n450","","450.00"],
 ["no total","Tax 14\nCash 100","",""],
 ["European format","Total 1.234,56","","1234.56"]
])test("OCR text: "+name,()=>{const r=receipt(input);assert.equal(r.invoiceNumber,invoice);assert.equal(r.total,total)});
const amountFromInput=new Function(extract('function receiptDigits(value){','["invoiceNumber","invoiceDate","invoiceTotal"].forEach')+'\nreturn manualAmount')();
for(const [input,expected] of [
 ['٠٫٠١',0.01],['۱٬۲۳۴٫۵۰',1234.50],['١٢,٥',12.5],['45.90',45.9],['100000000',1e8],
 ['١٢٬٣٤',null],['1,234',null],['۱٫۲۳۴',null],['-١',null],['1e3',null],['0',null],['100000000.01',null]
])test('manual receipt total '+input,()=>assert.equal(amountFromInput(input),expected));
const snapshot={card_id:"aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",issuance_id:"bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb",scan_token:"c".repeat(32),store_name:"Test Cafe",logo_url:"https://example.com/logo.png",branding:{program_title:"Coffee Club",background_color:"#742c35",layout:"cover",cover_url:"https://example.com/banner.jpg"},points_enabled:true,points_balance:250,stamps:{enabled:true,balance:3,stamps_required:10,reward_name:"Coffee"}};
test("wallet hybrid models and generation identity",()=>{
 const a=applePassSource(snapshot,{passTypeIdentifier:"pass.com.example.loyalty",teamIdentifier:"ABCDEF1234"});
 const g=googlePassObject(snapshot,{issuerId:"12345",classId:"12345.test"});
 assert.equal(a.pass.serialNumber,snapshot.issuance_id);assert.equal(g.id,"12345."+snapshot.issuance_id);
 assert.equal(a.pass.storeCard.primaryFields[0].value,"250");assert.equal(a.pass.storeCard.secondaryFields[0].value,"3 / 10");
 assert.equal(g.barcode.value,snapshot.scan_token);assert.equal(g.heroImage.sourceUri.uri,snapshot.branding.cover_url);
});
test("wallet stamps-only with zero old points",()=>assert.deepEqual(walletView({...snapshot,points_enabled:false,points_balance:0}).fields.map(f=>f.key),["stamps"]));
test("wallet points-only",()=>assert.deepEqual(walletView({...snapshot,stamps:null}).fields.map(f=>f.key),["points"]));
test("wallet stamps-only keeps old points secondary",()=>{
 const old={...snapshot,points_enabled:false,points_balance:250};
 const fields=walletView(old).fields;
 assert.deepEqual(fields.map(f=>f.key),["stamps","points"]);
 assert.equal(fields[0].value,"3 / 10");
 assert.deepEqual(fields[1],{key:"points",label:"النقاط السابقة",value:"250"});
 const apple=applePassSource(old,{passTypeIdentifier:"pass.com.example.loyalty",teamIdentifier:"ABCDEF1234"});
 assert.deepEqual(apple.pass.storeCard.primaryFields.map(f=>f.key),["stamps"]);
 assert.deepEqual(apple.pass.storeCard.secondaryFields.map(f=>f.key),["points"]);
 const google=googlePassObject(old,{issuerId:"12345",classId:"12345.test"});
 assert.deepEqual(google.textModulesData.slice(0,2).map(f=>f.id),["stamps","points"]);
});
test("wallet refuses stamps-only pass without verified active stamps",()=>{
 assert.throws(()=>walletView({...snapshot,points_enabled:false,stamps:null}),/Stamps-only wallet state unavailable/);
 assert.throws(()=>applePassSource({...snapshot,points_enabled:false,stamps:{enabled:false,balance:0,stamps_required:8}},{passTypeIdentifier:"pass.com.example.loyalty",teamIdentifier:"ABCDEF1234"}),/Stamps-only wallet state unavailable/);
});
test("wallet rejects wrong issuer class",()=>assert.throws(()=>googlePassObject(snapshot,{issuerId:"12345",classId:"678.test"})));

const resolutionSource=extract("function canReviewSale(request)","function saleKey()")+extract("async function resolveSale(action)",'$("checkSale").onclick');
const cashierContextSource=extract("function hasCashierContext(){","\nasync function stopCashierCamera");
async function pendingScenario(data,{action="status",match=true,error=null,confirmed=true,branch=null}={}){
 let pending={branch_id:null,request_id:"qa",reference_number:"QA-1",amount:125,customer_id:"c"},calls=[],statuses=[],refreshes=0;
 const els=new Map(),get=id=>{if(!els.has(id))els.set(id,{disabled:false,textContent:""});return els.get(id)};
 const customer={customer_id:match?"c":"other",store_id:"s",points_balance:10};
 // Model an admitted cashier and execute the application's actual lifecycle guards.
 const create=new Function("window","readSalePending","saleKey","sessionStorage","$","setStatus","updateSummary","veloraAuth","confirm","refreshCashierTier","reloadCredit","customer","let selectedCustomer=customer,busy=false,scanningInvoice=false,approved=false,reviewed=true,cashierActive=true,cashierEpoch=1;"+cashierContextSource+resolutionSource+"\nreturn async action=>{await resolveSale(action);return {approved,reviewed,busy}}");
 const run=create({veloraEmployee:{user_id:"qa-user",role:"cashier",store_id:"s",branch_id:branch,branchReady:true}},()=>pending,()=>"qa",{removeItem(){pending=null}},get,(...a)=>statuses.push(a),()=>{}, {functions:{invoke:async(name,args)=>{calls.push({name,args});return {data,error}}}},()=>confirmed,async()=>{refreshes++},async()=>{refreshes++},customer);
 const state=await run(action);return {pending,calls,statuses,refreshes,customer,state};
}
test("pending sale missing: no local clear",async()=>{const r=await pendingScenario({success:true,state:"not_found"});assert.ok(r.pending);assert.equal(r.state.busy,false)});
test("pending sale recorded: reconcile once",async()=>{const r=await pendingScenario({success:true,state:"recorded",status:"completed",customer_id:"c",new_balance:250,points_earned:125,reference_number:"QA-1"});assert.equal(r.pending,null);assert.equal(r.customer.points_balance,250);assert.equal(r.state.approved,true);assert.equal(r.refreshes,2)});
test("pending sale recorded for another selected customer: no balance mutation",async()=>{const r=await pendingScenario({success:true,state:"recorded",status:"cancelled",customer_id:"c",new_balance:0,points_earned:125,reference_number:"QA-1"},{action:"close",match:false});assert.equal(r.pending,null);assert.equal(r.customer.points_balance,10);assert.equal(r.refreshes,0)});
test("pending sale closed: require review before approval",async()=>{const r=await pendingScenario({success:true,state:"closed"},{action:"close"});assert.equal(r.pending,null);assert.equal(r.state.approved,false);assert.equal(r.state.reviewed,false);assert.equal(r.calls[0].args.body.action,"close")});
test("pending sale offline: preserve request",async()=>{const r=await pendingScenario(null,{error:{message:"offline"}});assert.ok(r.pending);assert.equal(r.state.busy,false)});
test("pending sale close: requires confirmation",async()=>{const r=await pendingScenario({success:true,state:"closed"},{action:"close",confirmed:false});assert.ok(r.pending);assert.equal(r.calls.length,0)});

test("pending sale stays private after cashier branch reassignment",async()=>{
 for(const action of ["status","close"]){
  const r=await pendingScenario({success:true,state:"recorded"},{action,branch:"other"});
  assert.equal(r.calls.length,0);
  assert.equal(r.pending.request_id,"qa");
  assert.equal(r.customer.points_balance,10);
 }
});
