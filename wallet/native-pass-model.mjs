// Server-side pass models. Never embed a web-card access token or credentials.
const hex=(v,fallback)=>typeof v==="string"&&/^#[0-9a-f]{6}$/i.test(v)?v:fallback;
const clean=(v,max=120)=>String(v??"").trim().slice(0,max);
const rgb=v=>"rgb("+v.slice(1).match(/.{2}/g).map(x=>parseInt(x,16)).join(", ")+")";
const localized=v=>({defaultValue:{language:"ar",value:v}});
const image=(url,description)=>({sourceUri:{uri:url},contentDescription:localized(description)});
function https(v){try{const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password&&!u.hash?u.href:null}catch(_){return null}}
export function walletView(snapshot){
 if(snapshot?.active===false||snapshot?.web_token===snapshot?.scan_token)throw Error("Inactive or unsafe wallet snapshot");
 if(!snapshot||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(snapshot.issuance_id)||!/^[0-9a-f]{32}$/.test(snapshot.scan_token))throw Error("Invalid wallet snapshot");
 const b=snapshot.branding||{},st=snapshot.stamps,points=Number(snapshot.points_balance||0);
 if(!Number.isSafeInteger(points)||points<0)throw Error("Invalid points balance");
 const stampEnabled=!!st?.enabled&&Number.isSafeInteger(Number(st.stamps_required))&&Number(st.stamps_required)>=2;
 const count=Number(st?.balance||0),goal=Number(st?.stamps_required||0);
 if(stampEnabled&&(!Number.isSafeInteger(count)||count<0))throw Error("Invalid stamps");
 const stampsOnly=snapshot.points_enabled===false;
 if(stampsOnly&&!stampEnabled)throw Error("Stamps-only wallet state unavailable");
 const fields=[];
 // In stamps-only mode, stamps are the primary value even if an old points balance remains.
 // Keep historical points secondary without implying that earning or EGP redemption is active.
 if(stampsOnly){
  fields.push({key:"stamps",label:"الأختام",value:count+" / "+goal});
  if(points>0)fields.push({key:"points",label:"النقاط السابقة",value:String(points)});
 }else{
  fields.push({key:"points",label:"النقاط",value:String(points)});
  if(stampEnabled)fields.push({key:"stamps",label:"الأختام",value:count+" / "+goal});
 }
 const notes=[];
 if(stampEnabled&&st.reward_name)notes.push({key:"stamp_reward",label:"مكافأة الأختام",value:clean(st.reward_name,120)});
 if(b.reward_text)notes.push({key:"reward",label:"المكافآت",value:clean(b.reward_text,180)});
 notes.push({key:"info",label:"معلومات",value:"اعرض الرمز للكاشير. قد يتأخر تحديث الرصيد في المحفظة؛ الرصيد المسجل في Velora هو المعتمد."});
 return {serial:snapshot.issuance_id,barcode:snapshot.scan_token,store:clean(snapshot.store_name)||"Velora",title:clean(b.program_title,80)||"كارت الولاء",background:hex(b.background_color,"#18382f"),foreground:hex(b.text_color,"#ffffff"),accent:hex(b.accent_color,"#e8bd71"),logo:https(b.logo_url)||https(snapshot.logo_url),cover:b.layout==="cover"?https(b.cover_url):null,fields,notes};
}
export function applePassSource(snapshot,config){
 const v=walletView(snapshot);
 if(!/^pass\.[A-Za-z0-9.-]+$/.test(config?.passTypeIdentifier||"")||!/^[A-Z0-9]{10}$/.test(config?.teamIdentifier||""))throw Error("Apple signing identity not configured");
 const bar={format:"PKBarcodeFormatQR",message:v.barcode,messageEncoding:"iso-8859-1"};
 return {pass:{formatVersion:1,passTypeIdentifier:config.passTypeIdentifier,teamIdentifier:config.teamIdentifier,serialNumber:v.serial,organizationName:v.store,description:v.title,logoText:v.store,backgroundColor:rgb(v.background),foregroundColor:rgb(v.foreground),labelColor:rgb(v.accent),barcodes:[bar],storeCard:{primaryFields:v.fields.slice(0,1),secondaryFields:v.fields.slice(1),backFields:v.notes}},assets:{logo:v.logo,strip:v.cover}};
}
export function googlePassObject(snapshot,config){
 const v=walletView(snapshot),issuer=String(config?.issuerId||""),classId=String(config?.classId||"");
 if(!/^\d+$/.test(issuer)||!classId.startsWith(issuer+".")||!/^[A-Za-z0-9_.-]+$/.test(classId))throw Error("Google issuer/class not configured");
 return {id:issuer+"."+v.serial,classId,state:"ACTIVE",cardTitle:localized(v.store),header:localized(v.title),hexBackgroundColor:v.background,barcode:{type:"QR_CODE",value:v.barcode},textModulesData:[...v.fields,...v.notes].map(f=>({id:f.key,header:f.label,body:f.value})),...(v.logo?{logo:image(v.logo,"شعار النشاط")}:{}),...(v.cover?{heroImage:image(v.cover,"غلاف الكارت")}:{})};
}
