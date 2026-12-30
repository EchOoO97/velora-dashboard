// Zero-dependency, loopback-only Velora card preview.
// Never loads Supabase, public customer tokens, production settings or payment providers.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const paths=new Map([
 ['/',{name:'velora-card-showcase.html',type:'text/html; charset=utf-8'}],
 ['/velora-card-showcase.html',{name:'velora-card-showcase.html',type:'text/html; charset=utf-8'}],
 ['/assets/brand-showcase.js',{name:'assets/brand-showcase.js',type:'text/javascript; charset=utf-8'}]
]);
const csp="default-src 'none'; script-src 'self'; script-src-attr 'none'; style-src 'unsafe-inline'; connect-src 'none'; img-src 'self' data:; font-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; frame-ancestors 'none'";
export function createLocalShowcaseServer(){
 return createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',csp);
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  if(req.method!=='GET'&&req.method!=='HEAD'){
   res.writeHead(405,{'Allow':'GET, HEAD'});res.end();return;
  }
  const pathname=req.url?.split(/[?#]/,1)[0];
  const item=paths.get(pathname);
  if(!item){res.statusCode=404;res.end();return;}
  try{
   const bytes=await readFile(path.join(root,item.name));
   res.setHeader('Content-Type',item.type);
   res.setHeader('Content-Length',bytes.length);
   res.statusCode=200;
   res.end(req.method==='HEAD'?undefined:bytes);
  }catch(_){res.statusCode=503;res.end();}
 });
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const arg=process.argv[2]||'8787',port=Number(arg);
 if(!/^\d{4,5}$/.test(arg)||!Number.isInteger(port)||port<1024||port>65535){
  console.error('Choose a local port between 1024 and 65535.');process.exitCode=1;
 }else{
  const server=createLocalShowcaseServer();
  server.on('error',()=>{console.error('Could not open the local preview port.');process.exitCode=1});
  server.listen(port,'127.0.0.1',()=>{
   console.log('Velora offline card preview: http://127.0.0.1:'+port+'/');
   console.log('Synthetic design only. No database, customer data, login, scans or payments.');
  });
 }
}
