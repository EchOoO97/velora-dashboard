// Public sales contact only; never handles private customer or server credentials.
// Absence of an authorized contact keeps the page as a working offline designer.
export function resolveSalesContact(env={}){
 const rawPhone=env.VELORA_SALES_WHATSAPP||'';
 const rawEmail=env.VELORA_SALES_EMAIL||'';
 if(typeof rawPhone!=='string'||typeof rawEmail!=='string')throw Error('Invalid sales contact configuration');
 const phone=rawPhone.trim(),email=rawEmail.trim().toLowerCase();
 if(phone&&!/^20(?:10|11|12|15)[0-9]{8}$/.test(phone))throw Error('Sales WhatsApp must be a canonical Egyptian 20xxxxxxxxxx mobile number');
 if(email&&(email.length>254||!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(email)))
  throw Error('Invalid sales email; an official address is required');
 if(rawPhone!==phone||rawEmail!==rawEmail.trim())throw Error('Unexpected whitespace in sales contact');
 return {phone,email,enabled:!!(phone||email)};
}
export function compileSalesContact(html,contact){
 if(typeof html!=='string'||!html.includes('id="contactChannel"')||!html.includes('data-whatsapp="" data-email=""'))
  throw Error('Expected public sales CTA template is missing');
 if(!contact||typeof contact.phone!=='string'||typeof contact.email!=='string')throw Error('Invalid sales contact compiler input');
 for(const value of [contact.phone,contact.email])if(/["'<>\r\n]/.test(value))throw Error('Unsafe sales contact');
 return html.replace('data-whatsapp="" data-email=""',`data-whatsapp="${contact.phone}" data-email="${contact.email}"`);
}

// Only public price data and provider-hosted payment links belong in this artifact.
export function compileOffers(html,env={}){
 if(!html.includes('data-offers=""'))throw Error('Missing price template');
 if(!env.VELORA_PUBLIC_OFFERS)return html;
 let data;
 try{data=JSON.parse(env.VELORA_PUBLIC_OFFERS)}catch{throw Error('Invalid public offers JSON')}
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Invalid public offers');
 const offers={};
 for(const [code,row] of Object.entries(data)){
  if(!Intl.supportedValuesOf('currency').includes(code)||!row||!Number.isFinite(row.amount)||row.amount<=0||row.amount>1e8||
     !['month','year'].includes(row.period)||Object.keys(row).some(key=>!['amount','period','checkout'].includes(key)))throw Error('Invalid public offer');
  const precision=new Intl.NumberFormat('en',{style:'currency',currency:code}).resolvedOptions().maximumFractionDigits;
  if(Number(row.amount.toFixed(precision))!==row.amount)throw Error('Invalid currency precision');
  if(row.checkout!==undefined&&(typeof row.checkout!=='string'||row.checkout.length>512||!/^https:\/\/(?:buy\.stripe\.com|accept\.paymob\.com|pay\.paymob\.com)\/[A-Za-z0-9_/-]+$/.test(row.checkout)))throw Error('Invalid hosted payment link');
  offers[code]=row;
 }
 return html.replace('data-offers=""','data-offers="'+JSON.stringify(offers).replaceAll('"','&quot;')+'"');
}
