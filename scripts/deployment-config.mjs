// Public browser configuration only. Never copy process.env into an artifact.
export const PRODUCTION_PROJECT_REF='tmxdujzbhbygywxccoye';
export const PRODUCTION_SUPABASE_ORIGIN='https://'+PRODUCTION_PROJECT_REF+'.supabase.co';
export const PRODUCTION_PUBLISHABLE_KEY='sb_publishable_D91tjBXNzor_RRbIwjr1Sg_0fwGfwg6';
export const PRODUCTION_APP_ORIGIN='https://velora-dashboard-nine.vercel.app';

const BACKEND_FILES=new Set([
 'store-dashboard.html','velora-cashier-pos.html','assets/platform-admin.js',
 'assets/enrollment.js','assets/member-card.js','assets/owner-activation.js'
]);
const INVITE_GUARD="if(location.origin!=='"+PRODUCTION_APP_ORIGIN+"')throw Error('إرسال الدعوات متاح على النطاق الرسمي فقط بعد نشر صفحة التفعيل.');";
const STAGING_INVITE_GUARD="throw Error('إرسال دعوات المالك غير مفعّل في بيئة الاختبار.');";

function envText(env,name){
 const value=env[name];
 if(value===undefined)return '';
 if(typeof value!=='string')throw new Error('Expected text environment setting: '+name);
 return value;
}
function canonicalOrigin(value,label){
 if(typeof value!=='string'||!value)throw new Error(label+' must be a canonical HTTPS origin');
 let url;try{url=new URL(value);}catch{throw new Error(label+' must be a canonical HTTPS origin');}
 if(url.protocol!=='https:'||url.username||url.password||url.port||url.search||url.hash||url.pathname!=='/'||
    (value!==url.origin&&value!==url.origin+'/'))throw new Error(label+' must be a canonical HTTPS origin without credentials, port, path, query or fragment');
 return url.origin;
}
function stagingBackend(value){
 const origin=canonicalOrigin(value,'Staging Supabase URL');
 const match=new URL(origin).hostname.match(/^([a-z0-9]{20})\.supabase\.co$/);
 if(!match)throw new Error('Staging Supabase URL must identify one canonical Supabase project');
 if(match[1]===PRODUCTION_PROJECT_REF)throw new Error('Staging must not target the production Supabase project');
 return {origin,ref:match[1]};
}
function stagingKey(value){
 if(typeof value!=='string'||value!==value.trim()||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(value))throw new Error('Staging requires a publishable browser key');
 if(value===PRODUCTION_PUBLISHABLE_KEY)throw new Error('Staging must not use the production publishable key');
 return value;
}
function stagingAppOrigin(value){
 const origin=canonicalOrigin(value,'Staging app origin');
 if(origin===PRODUCTION_APP_ORIGIN)throw new Error('Staging must not target the production application origin');
 return origin;
}

export function resolveDeployment(env={}){
 if(!env||typeof env!=='object')throw new Error('Deployment environment must be an object');
 const environment=envText(env,'VERCEL_ENV');
 if(!['','production','preview','development'].includes(environment))throw new Error('Unknown VERCEL_ENV');
 const url=envText(env,'VELORA_STAGING_SUPABASE_URL');
 const key=envText(env,'VELORA_STAGING_SUPABASE_PUBLISHABLE_KEY');
 const app=envText(env,'VELORA_STAGING_APP_ORIGIN');
 const expected=envText(env,'VELORA_E2E_EXPECTED_PROJECT_REF');
 const flag=envText(env,'VELORA_E2E');
 if(!['','0','1'].includes(flag))throw new Error('VELORA_E2E must be 0 or 1');
 const e2e=flag==='1';
 if(environment==='production'){
  if(url||key||app||expected||e2e)throw new Error('Production deployment cannot include staging or E2E settings');
  return Object.freeze({mode:'production',configured:true,projectRef:PRODUCTION_PROJECT_REF,
   supabaseOrigin:PRODUCTION_SUPABASE_ORIGIN,publishableKey:PRODUCTION_PUBLISHABLE_KEY,
   appOrigin:PRODUCTION_APP_ORIGIN,e2e:false,ownerInvitationsEnabled:true});
 }
 if(!url&&!key&&!app&&!expected&&!e2e)return Object.freeze({mode:'blocked',configured:false,
  projectRef:null,supabaseOrigin:null,publishableKey:null,appOrigin:null,e2e:false,ownerInvitationsEnabled:false});
 if(!url||!key)throw new Error('Staging requires both its Supabase URL and publishable key');
 const backend=stagingBackend(url),publishableKey=stagingKey(key);
 const appOrigin=app?stagingAppOrigin(app):null;
 if(expected&&!e2e)throw new Error('An expected E2E project requires VELORA_E2E=1');
 if(e2e){
  if(!/^[a-z0-9]{20}$/.test(expected)||expected!==backend.ref)throw new Error('E2E requires the exact non-production staging project reference');
  if(!appOrigin)throw new Error('E2E requires an explicit staging application origin');
 }
 return Object.freeze({mode:'staging',configured:true,projectRef:backend.ref,
  supabaseOrigin:backend.origin,publishableKey,appOrigin,e2e,ownerInvitationsEnabled:false});
}

// This is a preflight guard, not evidence of a completed authenticated journey.
// Call before any target fetch, sign-in or credential transmission.
export function assertE2ETarget(config,targetUrl){
 if(config?.mode!=='staging'||config.configured!==true||config.e2e!==true||config.ownerInvitationsEnabled!==false)
  throw new Error('Authenticated E2E requires an explicitly configured staging deployment');
 const backend=stagingBackend(config.supabaseOrigin);
 if(backend.ref!==config.projectRef)throw new Error('E2E backend project does not match its configuration');
 if(config.publishableKey!==undefined)stagingKey(config.publishableKey);
 const expected=stagingAppOrigin(config.appOrigin),target=stagingAppOrigin(targetUrl);
 if(target!==expected)throw new Error('E2E target origin does not match the configured staging application');
 return target;
}

function assertBackendConfig(config){
 if(config?.configured!==true)throw new Error('Operational browser output requires a configured backend');
 if(config.mode==='production'){
  if(config.projectRef!==PRODUCTION_PROJECT_REF||config.supabaseOrigin!==PRODUCTION_SUPABASE_ORIGIN||
     config.publishableKey!==PRODUCTION_PUBLISHABLE_KEY||config.appOrigin!==PRODUCTION_APP_ORIGIN||
     config.e2e!==false||config.ownerInvitationsEnabled!==true)throw new Error('Invalid production configuration');
 }else if(config.mode==='staging'){
  const backend=stagingBackend(config.supabaseOrigin);stagingKey(config.publishableKey);
  if(backend.ref!==config.projectRef||config.ownerInvitationsEnabled!==false)throw new Error('Invalid staging configuration');
  if(config.appOrigin!==null)stagingAppOrigin(config.appOrigin);
  if(config.e2e)assertE2ETarget(config,config.appOrigin);
 }else throw new Error('Unknown deployment mode');
}
function requireOne(text,needle,label){
 if(text.split(needle).length!==2)throw new Error('Expected exactly one '+label);
}
export function compileDeploymentText(name,text,config){
 assertBackendConfig(config);
 if(BACKEND_FILES.has(name)){
  requireOne(text,PRODUCTION_SUPABASE_ORIGIN,'backend origin in '+name);
  requireOne(text,PRODUCTION_PUBLISHABLE_KEY,'publishable key in '+name);
  if(name==='assets/platform-admin.js')requireOne(text,INVITE_GUARD,'owner invitation guard');
  if(config.mode==='staging'){
   text=text.replace(PRODUCTION_SUPABASE_ORIGIN,config.supabaseOrigin).replace(PRODUCTION_PUBLISHABLE_KEY,config.publishableKey);
   if(name==='assets/platform-admin.js')text=text.replace(INVITE_GUARD,STAGING_INVITE_GUARD);
  }
 }else if(text.includes(PRODUCTION_SUPABASE_ORIGIN)||text.includes(PRODUCTION_PUBLISHABLE_KEY)){
  throw new Error('Unexpected backend configuration site in public source: '+name);
 }
 if(config.mode==='staging'&&[PRODUCTION_PROJECT_REF,PRODUCTION_PUBLISHABLE_KEY,PRODUCTION_APP_ORIGIN].some(value=>text.includes(value)))
  throw new Error('Production configuration remains in staging output: '+name);
 return text;
}

// Same exact policies are consumed by the Vercel v3 routes and local fixture servers.
export function deploymentHeaders(config){
 const blocked=config?.mode==='blocked';
 // The only intentionally accessible blocked-preview page is a disconnected,
 // fictional card showcase. Even its JavaScript cannot send network requests.
 const showcase={source:'/velora-card-showcase\\.html',headers:[{key:'Content-Security-Policy',value:"default-src 'none'; script-src 'self'; script-src-attr 'none'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; font-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; frame-ancestors 'none'"}]};
 const marketing={source:'/(?:velora-home\\.html)?',headers:[{key:'Content-Security-Policy',value:"default-src 'none'; script-src 'self'; script-src-attr 'none'; style-src 'self'; img-src 'self' data:; connect-src 'none'; font-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; frame-ancestors 'none'"}]};
 if(!blocked)assertBackendConfig(config);
 const common=[
  {key:'X-Content-Type-Options',value:'nosniff'},
  {key:'X-Frame-Options',value:'DENY'},
  {key:'Referrer-Policy',value:'no-referrer'},
  {key:'Permissions-Policy',value:'camera='+(blocked?'()':'(self)')+', microphone=(), geolocation=(), payment=(), usb=()'},
  {key:'Cache-Control',value:'no-store'}
 ];
 if(blocked){
  common.push({key:'Content-Security-Policy',value:"default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; frame-ancestors 'none'"});
  return [{source:'/(.*)',headers:common},showcase,marketing];
 }
 const api=config.supabaseOrigin,websocket='wss://'+new URL(api).hostname;
 return [
  {source:'/(.*)',headers:common},
  {source:'/index\\.html',headers:[{key:'Content-Security-Policy',value:"default-src 'none'; script-src 'self' https://cdn.jsdelivr.net; script-src-attr 'none'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' https: data:; connect-src 'self' "+api+' '+websocket+"; base-uri 'none'; object-src 'none'; form-action 'self'; frame-ancestors 'none'"}]},
  {source:'/(?:store-dashboard|velora-cashier-pos|velora-invoice-ocr|register|card|registration-qr)\\.html',headers:[{key:'Content-Security-Policy',value:"base-uri 'self'; object-src 'none'; frame-ancestors 'none'"}]},
  {source:'/owner-activate\\.html',headers:[{key:'Content-Security-Policy',value:"default-src 'none'; script-src 'self' https://cdn.jsdelivr.net; script-src-attr 'none'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self' "+api+"; base-uri 'none'; object-src 'none'; form-action 'self'; frame-ancestors 'none'"}]},
  showcase,marketing
 ];
}
export function buildOutputConfig(config){
 return {version:3,routes:[
  ...deploymentHeaders(config).map(rule=>({src:'^'+rule.source+'$',headers:Object.fromEntries(rule.headers.map(header=>[header.key,header.value])),continue:true})),
  {src:'^/,
  {handle:'filesystem'}
 ]};
}
,dest:'/velora-home.html'},
  {handle:'filesystem'}
 ]};
}
