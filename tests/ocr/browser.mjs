import {localScanner} from '../qr/scanner.mjs';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {runChromePage} from '../chrome-driver.mjs';
import {localOcr} from './fixture.mjs';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const files=new Map([
 ['/fixture.js',['application/javascript',read('../cashier-fixture.js')]],
 ['/check.js',['application/javascript',read('./check.js')]],
 ['/velora-ui.css',['text/css',read('../../velora-ui.css')]]
]);
let html=read('../../velora-cashier-pos.html')
 .replace(/<script src="https:[^"]+supabase-js@2.121.0"><\/script>/g,'')
 .replace(/<link[^>]+href="https:[^>]*>/g,'')
 .replace('<head>','<head><script src="/fixture.js"></script>')
 .replace('</body>','<script src="/check.js"></script></body>');
html=localOcr(localScanner(html,files),files);
assert.doesNotMatch(html,/<(?:link|script)[^>]+(?:src|href)="https:/i);
files.set('/pos',['text/html',html]);
const requests=new Set();
const server=createServer((req,res)=>{
 const file=files.get(req.url);
 if(req.method!=='GET'||!file){res.writeHead(404).end();return}
 requests.add(req.url);
 res.setHeader('Content-Type',file[0]+'; charset=utf-8');
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; worker-src blob:; connect-src 'self'");
 res.end(file[1]);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{
 for(const width of [1440,390]){
  requests.clear();
  const r=await runChromePage('http://127.0.0.1:'+server.address().port+'/pos',{width,height:width===390?844:1000,timeout:85000});
  assert.equal(r.success,true,JSON.stringify(r));
  assert.equal(r.actualWidth,width);
  for(const lang of ['ara','eng'])assert.ok(requests.has('/__ocr/'+lang+'.traineddata.gz'));
  assert.ok([...requests].some(path=>path.endsWith('.wasm.js')));
  console.log('PASS Chromium local Tesseract '+width+' with mock cashier API: '+r.checks.join(', '));
 }
}finally{await new Promise(r=>server.close(r))}
