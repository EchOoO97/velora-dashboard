import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {runChromePage} from './chrome-driver.mjs';
const config=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
const headers=path=>Object.fromEntries(config.headers.filter(r=>new RegExp('^'+r.source+'$').test(path)).flatMap(r=>r.headers.map(h=>[h.key,h.value])));
const probe=`(async()=>{
 const checks=[];const ok=(value,label)=>{if(!value)throw Error(label);checks.push(label)};
 try{
  ok(window.injectedInline!==true,'inline script blocked');
  document.getElementById('unsafe').click();ok(window.injectedHandler!==true,'inline event handler blocked');
  let blocked=false;try{(0,eval)('window.injectedEval=true')}catch(_){blocked=true}ok(blocked&&window.injectedEval!==true,'eval blocked');
  ok(document.baseURI.startsWith(location.origin),'external base URL blocked');
  const response=await fetch('/probe-api');ok(response.ok,'allowed same-origin connection');
  ok(await response.text()==='safe','allowed external script executed');
  const metrics=window.innerWidth;ok([390,1440].includes(metrics),'exact viewport emulation');
  const p=document.createElement('pre');p.id='qa-result';p.textContent=JSON.stringify({success:true,checks,viewport:metrics});document.body.append(p);
 }catch(e){const p=document.createElement('pre');p.id='qa-result';p.textContent=JSON.stringify({success:false,error:e.message,checks});document.body.append(p)}
})();`;
const html='<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><base href="https://untrusted.invalid/"></head><body><script>window.injectedInline=true</script><button id="unsafe" onclick="window.injectedHandler=true">probe</button><script src="/probe.js"></script></body></html>';
const server=createServer((req,res)=>{
 const path=new URL(req.url,'http://127.0.0.1').pathname;
 for(const [key,value] of Object.entries(headers(path)))res.setHeader(key,value);
 if(path==='/index.html'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html)}
 else if(path==='/probe.js'){res.setHeader('Content-Type','text/javascript; charset=utf-8');res.end(probe)}
 else if(path==='/probe-api'){res.setHeader('Content-Type','text/plain');res.end('safe')}
 else{res.statusCode=404;res.end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{for(const width of [1440,390]){
 const result=await runChromePage('http://127.0.0.1:'+server.address().port+'/index.html',{width,height:1000});
 assert.equal(result.success,true,JSON.stringify(result));assert.equal(result.actualWidth,width);assert.equal(result.checks.length,7);
 console.log('PASS deployment policy browser '+width+': '+result.checks.join('; '));
}}finally{await new Promise(r=>server.close(r))}
