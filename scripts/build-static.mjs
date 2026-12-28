import {readFile, writeFile, mkdir, rm, lstat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {hardenStoreDashboard} from './store-session-hardening.mjs';

// Only browser entry points belong in Vercel's public artifact. Never copy the repo root.
export const PUBLIC_FILES=Object.freeze([
 'index.html','store-dashboard.html','velora-cashier-pos.html','velora-invoice-ocr.html',
 'register.html','card.html','owner-activate.html','registration-qr.html',
 'velora-ui.css','assets/platform-admin.css','assets/platform-admin.js','assets/member-card.js','assets/enrollment.js','assets/owner-activation.js'
]);
export const OUTPUT_DIRECTORY='public';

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

export async function buildStatic(root=fileURLToPath(new URL('../',import.meta.url))){
 const resolved=path.resolve(root),output=path.join(resolved,OUTPUT_DIRECTORY);
 // Validate and compile every input before touching an earlier build artifact.
 const files=await Promise.all(PUBLIC_FILES.map(async name=>{
  const source=path.join(resolved,name),stat=await lstat(source);
  if(!stat.isFile()||stat.isSymbolicLink())throw new Error('Expected regular public source file: '+name);
  let bytes=await readFile(source),text=bytes.toString('utf8');
  validatePublicText(name,text);
  if(name==='store-dashboard.html'){
   text=hardenStoreDashboard(text);validatePublicText(name,text);bytes=Buffer.from(text,'utf8');
  }
  if(name==='index.html'){
   if(!text.includes('assets/platform-admin.js')||!text.includes('assets/platform-admin.css'))throw new Error('Platform shell assets missing');
   for(const script of text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi))if(script[2].trim())throw new Error('Platform CSP requires external scripts only');
   if(/\son[a-z]+\s*=/i.test(text))throw new Error('Platform CSP disallows inline event handlers');
  }
  return {name,bytes};
 }));
 await rm(output,{recursive:true,force:true});
 for(const {name,bytes} of files){const target=path.join(output,name);await mkdir(path.dirname(target),{recursive:true});await writeFile(target,bytes);}
 return files.map(file=>file.name);
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const built=await buildStatic();console.log('Static artifact validated: '+built.length+' browser files. Store session shell compiled; tests, docs and wallet issuer code excluded.');
}
