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
console.log('PASS local Edge HTTP smoke: '+checked+' no-write checks, localhost only.');
