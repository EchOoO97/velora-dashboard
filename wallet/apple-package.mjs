// Private Linux worker only. Caller supplies preprocessed PNGs and protected file
// paths, never URLs, uploaded filenames or request-supplied signing settings.
import {applePassSource} from './native-pass-model.mjs';
import {createHash,X509Certificate} from 'node:crypto';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,isAbsolute} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const run=promisify(execFile);
export async function packageApplePass(snapshot,identity,images){
 const {pass}=applePassSource(snapshot,identity);
 const {certificate,key,intermediate}=identity;
 if(![certificate,key,intermediate].every(p=>typeof p==='string'&&isAbsolute(p)))throw Error('Missing Apple signing files');
 const cert=new X509Certificate(await readFile(certificate));
 const names=cert.subject.split('\n');
 if(!names.includes('UID='+pass.passTypeIdentifier)||!names.includes('OU='+pass.teamIdentifier)||
    Date.parse(cert.validFrom)>Date.now()||Date.parse(cert.validTo)<=Date.now())throw Error('Invalid pass identity');
 const issuer=new X509Certificate(await readFile(intermediate));
 if(!cert.checkIssued(issuer)||!cert.verify(issuer.publicKey))throw Error('Invalid pass issuer');
 const files=new Map([['pass.json',Buffer.from(JSON.stringify(pass))]]);
 for(const [name,data] of Object.entries(images||{})){
  if(!/^(icon|logo|strip)(@[23]x)?\.png$/.test(name)||!Buffer.isBuffer(data)||data.length<33||
     data.length>1048576||data.toString('hex',0,8)!=='89504e470d0a1a0a')throw Error('Invalid pass asset');
  files.set(name,data);
 }
 if(!files.has('icon.png')||!files.has('icon@2x.png'))throw Error('Missing pass icons');
 const cwd=await mkdtemp(join(tmpdir(),'velora-'));
 const opts={cwd,timeout:10000,env:{PATH:'/usr/bin:/bin',TZ:'UTC'}};
 try{
  const manifest={};
  for(const [name,data] of files){
   await writeFile(join(cwd,name),data,{mode:0o600});
   manifest[name]=createHash('sha1').update(data).digest('hex');
  }
  await writeFile(join(cwd,'manifest.json'),JSON.stringify(manifest),{mode:0o600});
  await run('openssl',['cms','-sign','-binary','-in','manifest.json','-signer',certificate,'-inkey',key,
   '-passin','pass:','-certfile',intermediate,'-outform','DER','-md','sha256','-out','signature'],opts);
  await run('zip',['-q','-X','card.pkpass',...files.keys(),'manifest.json','signature'],opts);
  return await readFile(join(cwd,'card.pkpass'));
 }catch{throw Error('Pass packaging failed');}
 finally{await rm(cwd,{recursive:true,force:true});}
}
