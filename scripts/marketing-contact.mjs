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
