import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolveSalesContact,compileSalesContact} from '../scripts/marketing-contact.mjs';

const html=readFileSync(new URL('../velora-home.html',import.meta.url),'utf8');
test('marketing design starts with no contact, no phone collection and no outbound action',()=>{
 const contact=resolveSalesContact({});
 assert.deepEqual(contact,{phone:'',email:'',enabled:false});
 const page=compileSalesContact(html,contact);
 assert.match(page,/id="contactChannel"[^>]*data-whatsapp="" data-email=""/);
 assert.match(page,/id="contactChannel"[^>]* hidden>/);
 assert.doesNotMatch(page,/<form[^>]+action=|<input[^>]+type="tel"/);
});
test('canonical Egyptian sales WhatsApp is opt-in and public',()=>{
 const c=resolveSalesContact({VELORA_SALES_WHATSAPP:'201012345678'});
 assert.equal(c.phone,'201012345678');
 assert.equal(c.email,'');
 const page=compileSalesContact(html,c);
 assert.match(page,/data-whatsapp="201012345678" data-email=""/);
 assert.doesNotMatch(page,/sk_(?:live|test)_|sb_secret_/);
});
test('official email may be configured without phone; it is never invented by default',()=>{
 const c=resolveSalesContact({VELORA_SALES_EMAIL:'Sales@Velora.Example'});
 assert.deepEqual(c,{phone:'',email:'sales@velora.example',enabled:true});
 assert.match(compileSalesContact(html,c),/data-whatsapp="" data-email="sales@velora.example"/);
});
test('reject wrong phone, URL injection, invalid address, whitespace and non-string contact',()=>{
 const wrongPhones=['01012345678','+201012345678','201312345678','20101234567','2010123456789','20101234"678','201012345678\n', '201012345678 '];
 for(const phone of wrongPhones)assert.throws(()=>resolveSalesContact({VELORA_SALES_WHATSAPP:phone}),/Sales WhatsApp|whitespace/);
 const wrongEmails=['not-an-email','sales@localhost','sales@@example.com','<script>@example.com','sales@example.com\nBcc:evil@example.com'];
 for(const email of wrongEmails)assert.throws(()=>resolveSalesContact({VELORA_SALES_EMAIL:email}),/Invalid sales email|whitespace/);
 assert.throws(()=>resolveSalesContact({VELORA_SALES_EMAIL:6}),/Invalid sales contact/);
 assert.throws(()=>compileSalesContact('<html/>',{phone:'',email:''}),/template/);
});

import {compileOffers} from '../scripts/marketing-contact.mjs';
test('public price catalog is optional, currency precise and limited to hosted checkout',()=>{
 const compile=row=>compileOffers(html,{VELORA_PUBLIC_OFFERS:JSON.stringify({EGP:row})});
 const offer={amount:150.25,period:'month'};
 assert.equal(compileOffers(html,{}),html);
 assert.match(compile({...offer,checkout:'https://buy.stripe.com/test_abc'}),/150\.25/);
 for(const patch of [{amount:-1},{amount:1.234},{period:'daily'},{privateKey:'never'},{checkout:'https://buy.stripe.com.invalid/pay'},{checkout:'javascript:alert(1)'}])assert.throws(()=>compile({...offer,...patch}));
});
