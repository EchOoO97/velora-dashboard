import {readFile, writeFile, mkdir, rm, lstat, mkdtemp, rename} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {hardenStoreDashboard} from './store-session-hardening.mjs';
import {hardenPointsAdjustment} from './store-points-adjustment.mjs';
import {resolveSalesContact,compileSalesContact,compileOffers} from './marketing-contact.mjs';
import {resolveDeployment,compileDeploymentText,buildOutputConfig,PRODUCTION_PROJECT_REF,PRODUCTION_PUBLISHABLE_KEY,PRODUCTION_APP_ORIGIN} from './deployment-config.mjs';

// Only browser entry points belong in Vercel's public artifact. Never copy the repo root.
export const PUBLIC_FILES=Object.freeze([
 'store.webmanifest','assets/store-192.png','assets/store-512.png',
 'index.html','store-dashboard.html','velora-cashier-pos.html','velora-invoice-ocr.html',
 'register.html','card.html','owner-activate.html','registration-qr.html',
 'velora-ui.css','assets/platform-admin.css','assets/platform-admin.js','assets/member-card.js','assets/enrollment.js','assets/owner-activation.js',
 'velora-card-showcase.html','assets/brand-showcase.js',
 'velora-home.html','assets/velora-home.css','assets/velora-home.js',
 'assets/fonts/Alexandria-Variable.ttf','assets/fonts/OFL-Alexandria.txt'
]);
export const OUTPUT_DIRECTORY='public';
export const GENERATED_PUBLIC_FILES=Object.freeze(['velora-deployment.json']);
export const SHOWCASE_FILES=Object.freeze(['velora-card-showcase.html','assets/brand-showcase.js','velora-home.html','assets/velora-home.css','assets/velora-home.js','assets/fonts/Alexandria-Variable.ttf','assets/fonts/OFL-Alexandria.txt']);
// In an unconfigured preview, every operational page stays disabled. Only this
// fixed fictional/zero-backend showcase is available for product review.
export const BLOCKED_PUBLIC_FILES=Object.freeze([...PUBLIC_FILES.filter(name=>name.endsWith('.html')&&!SHOWCASE_FILES.includes(name)),...GENERATED_PUBLIC_FILES]);
export const VERCEL_OUTPUT_DIRECTORY='.vercel/output';

const BLOCKED_HTML=`<!DOCTYPE html>
<html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="velora-deployment-mode" content="blocked"><title>Velora · بيئة الاختبار غير متصلة</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f6f2;color:#183c31;font:18px/1.9 system-ui,sans-serif}main{box-sizing:border-box;max-width:620px;margin:24px;padding:32px;background:#fff;border:1px solid #d9e3db;border-radius:20px}h1{font-size:26px}p{color:#41574c}</style></head>
<body><main id="velora-preview-blocked" data-velora-deployment="blocked"><strong>VELORA</strong><h1>بيئة الاختبار غير متصلة</h1><p>تم إيقاف التفاعل في نسخة المعاينة لحين تجهيز بيئة اختبار منفصلة.</p><p>لا تتوفر عمليات تسجيل الدخول أو الفواتير أو تحديث بيانات العملاء في هذه النسخة.</p></main></body></html>
`;

function manifest(config){
 return {schemaVersion:1,mode:config.mode,configured:config.configured,projectRef:config.projectRef,
  supabaseOrigin:config.supabaseOrigin,appOrigin:config.appOrigin,e2e:config.e2e,ownerInvitationsEnabled:config.ownerInvitationsEnabled};
}
function rejectProductionInStaging(name,text,config){
 if(config.mode==='staging'&&[PRODUCTION_PROJECT_REF,PRODUCTION_PUBLISHABLE_KEY,PRODUCTION_APP_ORIGIN].some(value=>text.includes(value)))
  throw new Error('Production configuration remains in staging artifact: '+name);
}
async function writeFiles(directory,files){
 for(const {name,bytes} of files){const target=path.join(directory,name);await mkdir(path.dirname(target),{recursive:true});await writeFile(target,bytes);}
}

export function validatePublicText(name,text){
 if(/\bsb_secret_[A-Za-z0-9_-]{12,}/.test(text)||/-----BEGIN (?:RSA |EC |ENCRYPTED )?PRIVATE KEY-----/.test(text))
  throw new Error('Server credential pattern in public file: '+name);
 for(const match of text.matchAll(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g)){
  let payload;
  try{payload=JSON.parse(Buffer.from(match[0].split('.')[1],'base64url').toString('utf8'));}catch{continue;}
  if(payload.role==='service_role')throw new Error('Privileged JWT in public file: '+name);
 }
 if(/\b(?:client_email|private_key_id)\s*["']?\s*:\s*["'][^"']+/.test(text))throw new Error('Service account fields in public file: '+name);
}

export async function buildStatic(root=fileURLToPath(new URL('../',import.meta.url)),env=process.env){
 const config=resolveDeployment(env);
 const salesContact=resolveSalesContact(env);
 const resolved=path.resolve(root),output=path.join(resolved,OUTPUT_DIRECTORY),vercelOutput=path.join(resolved,VERCEL_OUTPUT_DIRECTORY);
 // Validate and compile every input before touching an earlier build artifact.
 const sources=await Promise.all(PUBLIC_FILES.map(async name=>{
  const source=path.join(resolved,name),stat=await lstat(source);
  if(!stat.isFile()||stat.isSymbolicLink())throw new Error('Expected regular public source file: '+name);
  let bytes=await readFile(source);
  if(name==='assets/fonts/Alexandria-Variable.ttf'){
   if(bytes.length!==332488||bytes.readUInt32BE(0)!==0x00010000||createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')!=='2c6c226dc74899321d4939f32d55f6acb97a59b2')throw new Error('Unexpected local font asset');
   return {name,bytes};
  }
  let text=bytes.toString('utf8');
  validatePublicText(name,text);
  if(name==='velora-home.html')text=compileOffers(compileSalesContact(text,salesContact),env);
  if(config.configured)text=compileDeploymentText(name,text,config);
  if(config.configured&&name==='store-dashboard.html'){
   text=hardenPointsAdjustment(hardenStoreDashboard(text));validatePublicText(name,text);bytes=Buffer.from(text,'utf8');
  }
  if(name==='index.html'){
   if(!text.includes('assets/platform-admin.js')||!text.includes('assets/platform-admin.css'))throw new Error('Platform shell assets missing');
   for(const script of text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi))if(script[2].trim())throw new Error('Platform CSP requires external scripts only');
   if(/\son[a-z]+\s*=/i.test(text))throw new Error('Platform CSP disallows inline event handlers');
  }
  return {name,bytes:name.endsWith('.png')?bytes:Buffer.from(text,'utf8')};
 }));
 const files=config.configured?sources:[
  ...BLOCKED_PUBLIC_FILES.filter(name=>name.endsWith('.html')).map(name=>({name,bytes:Buffer.from(BLOCKED_HTML,'utf8')})),
  ...sources.filter(file=>SHOWCASE_FILES.includes(file.name))
 ];
 files.push({name:GENERATED_PUBLIC_FILES[0],bytes:Buffer.from(JSON.stringify(manifest(config),null,2)+'\n','utf8')});
 const outputConfig=JSON.stringify(buildOutputConfig(config),null,2)+'\n';
 for(const file of files){if(file.name==='assets/fonts/Alexandria-Variable.ttf')continue;const text=file.bytes.toString('utf8');validatePublicText(file.name,text);rejectProductionInStaging(file.name,text,config);}
 validatePublicText('Build Output API config',outputConfig);rejectProductionInStaging('Build Output API config',outputConfig,config);
 // An existing .vercel parent must not redirect build writes outside this project.
 try{const stat=await lstat(path.dirname(vercelOutput));if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('Expected a regular .vercel directory');}
 catch(error){if(error.code!=='ENOENT')throw error;}
 const temporary=await mkdtemp(path.join(resolved,'.velora-static-'));
 try{
  const nextPublic=path.join(temporary,'public'),nextVercel=path.join(temporary,'vercel-output');
  await writeFiles(nextPublic,files);await writeFiles(path.join(nextVercel,'static'),files);
  await writeFile(path.join(nextVercel,'config.json'),outputConfig);
  await rm(output,{recursive:true,force:true});await rename(nextPublic,output);
  await mkdir(path.dirname(vercelOutput),{recursive:true});await rm(vercelOutput,{recursive:true,force:true});await rename(nextVercel,vercelOutput);
 }finally{await rm(temporary,{recursive:true,force:true});}
 return files.map(file=>file.name);
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const config=resolveDeployment(process.env),built=await buildStatic();
 console.log('Static artifact validated: '+built.length+' public files; mode='+config.mode+'. Build Output API v3 prepared. Tests, docs and wallet issuer code excluded.');
}
