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
 ["small invoice","Receipt # A-7\nTotal 9.50","A-7","9.50"],
 ["ambiguous totals","Invoice No: 1\nTotal 100\nTotal 200","1",""],
 ["next line","Total\n450","","450.00"],
 ["no total","Tax 14\nCash 100","",""],
 ["European format","Total 1.234,56","","1234.56"]
])test("OCR text: "+name,()=>{const r=receipt(input);assert.equal(r.invoiceNumber,invoice);assert.equal(r.total,total)});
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
test("wallet preserves old points",()=>assert.equal(walletView({...snapshot,points_enabled:false}).fields[0].label,"النقاط السابقة"));
test("wallet rejects wrong issuer class",()=>assert.throws(()=>googlePassObject(snapshot,{issuerId:"12345",classId:"678.test"})));
