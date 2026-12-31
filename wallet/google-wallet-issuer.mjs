import {googlePassObject} from "./native-pass-model.mjs";
// Server-only; do not expose as an endpoint without token validation and throttling.
function b64url(bytes){return btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}
async function sign(payload,account){
 if(typeof account?.client_email!=="string"||!account.client_email.endsWith(".gserviceaccount.com")||typeof account.private_key!=="string")throw Error("Google service account unavailable");
 const enc=new TextEncoder(),json64=obj=>b64url(enc.encode(JSON.stringify(obj)));
 const pem=account.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,"");
 const key=await crypto.subtle.importKey("pkcs8",Uint8Array.from(atob(pem),c=>c.charCodeAt(0)),{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["sign"]);
 const unsigned=json64({alg:"RS256",typ:"JWT"})+"."+json64(payload);
 return unsigned+"."+b64url(new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key,enc.encode(unsigned))));
}
// Bound each request well inside the database lease. Never forward credentials to redirects.
const bounded=send=>(url,options)=>send(url,{...options,redirect:"error",signal:AbortSignal.timeout(15000)});
const api="https://walletobjects.googleapis.com/walletobjects/v1";
function objectPath(id,classId){
 if(typeof id!=="string"||!/^\d+\.[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)||
    typeof classId!=="string"||!/^\d+\.[a-z0-9_.-]+$/i.test(classId)||classId.split(".")[0]!==id.split(".")[0])throw Error("Invalid wallet identity");
 return api+"/genericObject/"+encodeURIComponent(id);
}
async function checkObject(existing,id,classId){
 const current=existing.ok?await existing.json():null;
 if(current?.id!==id||current.classId!==classId)throw Error("Wallet identity or class mismatch");
}
async function accessToken(account,fetcher){
 const now=Math.floor(Date.now()/1000),endpoint="https://oauth2.googleapis.com/token";
 const assertion=await sign({iss:account.client_email,scope:"https://www.googleapis.com/auth/wallet_object.issuer",aud:endpoint,iat:now,exp:now+300},account);
 const r=await fetcher(endpoint,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion})});
 if(!r.ok)throw Error("Google authorization failed");const d=await r.json();if(typeof d.access_token!=="string")throw Error("Google token unavailable");return d.access_token;
}
export async function upsertGoogleObject(object,bearer,fetcher=fetch){
 const headers={Authorization:"Bearer "+bearer,"Content-Type":"application/json"};
 fetcher=bounded(fetcher);
 const path=objectPath(object.id,object.classId),collection=api+"/genericObject";
 const update=async existing=>{await checkObject(existing,object.id,object.classId);const r=await fetcher(path,{method:"PUT",headers,body:JSON.stringify(object)});if(!r.ok)throw Error("Google Wallet update failed")};
 const existing=await fetcher(path,{headers});
 if(existing.ok)await update(existing);
 else if(existing.status===404){
  const r=await fetcher(collection,{method:"POST",headers,body:JSON.stringify(object)});
  if(r.status===409)await update(await fetcher(path,{headers}));
  else if(!r.ok)throw Error("Google Wallet creation failed");
 }else throw Error("Google Wallet lookup failed");
 return object.id;
}
export async function issueGoogleWallet(snapshot,config,fetcher=fetch){
 if(config?.enabled!==true)throw Error("Google Wallet not enabled");
 if(snapshot?.active!==true)throw Error("Active membership required");
 const object=googlePassObject(snapshot,config),account=config.serviceAccount;
 const bearer=await accessToken(account,bounded(fetcher));
 await upsertGoogleObject(object,bearer,fetcher);
 const jwt=await sign({iss:account.client_email,aud:"google",typ:"savetowallet",iat:Math.floor(Date.now()/1000),origins:[],payload:{genericObjects:[{id:object.id}]}},account);
 if(jwt.length>1800)throw Error("Google Wallet link too long");
 return "https://pay.google.com/gp/v/save/"+jwt;
}

export async function syncGoogleWallet(snapshot,config,fetcher=fetch){
 if(config?.enabled!==true)throw Error("Google Wallet not enabled");
 const issuer=String(config.issuerId||""),classId=String(config.classId||"");
 if(!/^\d+$/.test(issuer)||!classId.startsWith(issuer+".")||!/^[A-Za-z0-9_.-]+$/.test(classId)||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(snapshot?.issuance_id||""))throw Error("Invalid issuer or issuance");
 if(typeof snapshot.active!=="boolean")throw Error("Invalid sync state");
 const object=snapshot.active?googlePassObject(snapshot,config):null;
 const bearer=await accessToken(config.serviceAccount,bounded(fetcher));
 if(object)return upsertGoogleObject(object,bearer,fetcher);
 return deactivateGoogleObject(issuer+"."+snapshot.issuance_id,classId,bearer,fetcher);
}
export async function deactivateGoogleObject(id,classId,bearer,fetcher=fetch){
 const headers={Authorization:"Bearer "+bearer,"Content-Type":"application/json"},path=objectPath(id,classId);
 fetcher=bounded(fetcher);
 const existing=await fetcher(path,{headers});
 if(existing.status===404)return id;
 await checkObject(existing,id,classId);
 const result=await fetcher(path,{method:"PATCH",headers,body:JSON.stringify({state:"INACTIVE"})});
 if(!result.ok)throw Error("Google Wallet deactivation failed");
 return id;
}
