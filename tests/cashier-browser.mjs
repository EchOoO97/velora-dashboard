import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {runChromePage} from './chrome-driver.mjs';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const source=read('velora-cashier-pos.html');
assert.ok(!source.includes('__cashierQA'),'production cashier must not load fixture state');
const mock=read('tests/cashier-fixture.js'),scenarios=read('tests/cashier-scenarios.js');
new Function(mock);new Function(scenarios);
// Replace SDKs, camera and OCR dependencies ONLY in the in-memory fixture response.
const html=source.replace(/<script\b[^>]*\bsrc=["'][^"']+["'][^>]*>\s*<\/script>/gi,'')
 .replace(/<link\b[^>]*href=["']https?:[^"']+["'][^>]*>/gi,'')
 .replace('<head>','<head><script src="/__qa/mock.js"></script>')
 .replace('</body>','<script src="/__qa/scenarios.js"></script></body>');
assert.ok(!/<(?:script|link)\b[^>]*(?:src|href)=["']https?:/i.test(html),'fixture cannot load third-party SDKs');
const resources=new Map([
 ['/velora-cashier-pos.html',['text/html',html]],
 ['/velora-ui.css',['text/css',read('velora-ui.css')]],
 ['/__qa/mock.js',['text/javascript',mock]],
 ['/__qa/scenarios.js',['text/javascript',scenarios]]
]);
const config=JSON.parse(read('vercel.json'));
const baseHeaders=config.headers.find(r=>r.source==='/(.*)').headers;
const cashierHeaders=config.headers.find(r=>r.source.includes('velora-cashier-pos')).headers;
const server=createServer((req,res)=>{
 const item=resources.get(new URL(req.url,'http://127.0.0.1').pathname);
 for(const h of [...baseHeaders,...cashierHeaders])res.setHeader(h.key,h.value);
 if(!item){res.statusCode=404;res.end();return;}
 res.setHeader('Content-Type',item[0]+'; charset=utf-8');res.end(item[1]);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
try{
 for(const width of [1440,390]){
  const result=await runChromePage('http://127.0.0.1:'+server.address().port+'/velora-cashier-pos.html',{width,height:width===390?844:1000,timeout:30000});
  assert.equal(result.success,true,JSON.stringify(result));assert.equal(result.actualWidth,width);assert.equal(result.checks.length,18);
  console.log('PASS cashier browser '+width+': '+result.checks.join('; '));
 }
}finally{await new Promise(resolve=>server.close(resolve));}
