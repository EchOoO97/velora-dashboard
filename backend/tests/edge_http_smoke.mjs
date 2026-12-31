// Zero-write integration smoke for LOCAL Edge runtime only.
// Missing Authorization must be denied by handler, regardless of verify_jwt=false.
// Never target an external, hosted or user-supplied API domain.
import assert from 'node:assert/strict';

const api='http://127.0.0.1:54321';
if(process.env.SUPABASE_ACCESS_TOKEN||process.env.SUPABASE_DB_URL||process.env.DATABASE_URL){
 throw new Error('Cloud database credentials found: refusing local-only Edge smoke');
}
const protectedServices=[
 'record-sale-transaction','redeem-reward','store-branches',
 'manage-web-card','get-store-overview','cashier-get-customer',
 'stamp-loyalty','cashback-loyalty'
];
let checked=0;
async function request(slug,method,body){
 const url=api+'/functions/v1/'+slug;
 const options={method,headers:{Accept:'application/json',...(body!==undefined?{'Content-Type':'application/json'}:{})},
  redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(18000)};
 if(body!==undefined)options.body=body;
 const response=await fetch(url,options);
 assert.ok(!response.redirected&&response.status<300||response.status>=400,
  'No redirect allowed');
 assert.equal(response.url,url,'Local origin only');
 const text=(await response.text()).slice(0,500);
 return {status:response.status,text};
}
for(const slug of protectedServices){
 const method=await request(slug,'GET');
 assert.equal(method.status,405,slug+' GET must be rejected; '+method.status);
 const auth=await request(slug,'POST','{}');
 assert.equal(auth.status,401,slug+' missing auth must be rejected; '+auth.status);
 assert.match(auth.text,/[Uu]nauthorized|[Mm]issing.*token|[Ii]nvalid session/,
  slug+' missing auth error must be explicit');
 checked+=2;
 console.log('PASS '+slug+': GET denied, unauthenticated POST denied');
}
// Public web card lookup must reject malformed JSON before a privileged query.
const publicCard=await request('get-customer-card','POST','{');
assert.equal(publicCard.status,400,'public card malformed JSON must fail closed');
checked++;
// Public registration rejects unexpected method; no fake customer is created.
const registration=await request('register-customer','GET');
assert.equal(registration.status,405,'public registration GET is prohibited');
checked++;
// Invalid fields must be rejected before querying even a nonexistent store.
const base={store_slug:'qa-malformed-registration-no-store',full_name:'QA Synthetic',phone:'01012345678'};
for(const [label,override] of [
 ['array name',{full_name:['QA Synthetic']}],
 ['numeric name',{full_name:123}],
 ['digits only name',{full_name:'١٢٣٤'}],
 ['invisible name',{full_name:'\u200b\u200d'}],
 ['bidi override in name',{full_name:'QA\u202eMember'}],
 ['invisible email',{email:'qa\u200b@example.invalid'}],
 ['empty domain label',{email:'qa@example..invalid'}],
 ['invalid local part',{email:'qa.@example.invalid'}],
 ['control character',{full_name:'QA\u0000Synthetic'}],
 ['array phone',{phone:['01012345678']}],
 ['letters in phone',{phone:'abc01012345678'}],
 ['array slug',{store_slug:[base.store_slug]}],
 ['invalid slug',{store_slug:'qa invalid slug'}],
 ['array email',{email:['qa@example.invalid']}],
 ['boolean email',{email:false}],
 ['array birthday',{birthday:['2000-01-01']}],
 ['impossible birthday',{birthday:'2025-02-29'}],
 ['future birthday',{birthday:'9999-12-31'}],
 ['zero year',{birthday:'0000-01-01'}],
 ['invalid referral',{referral_code:'invalid'}],
 ['numeric referral',{referral_code:123}]
]){
 const r=await request('register-customer','POST',JSON.stringify({...base,...override}));
 assert.equal(r.status,400,'registration '+label+' must fail before DB');checked++;
}
console.log('PASS local Edge HTTP smoke: '+checked+' no-write checks, localhost only.');
