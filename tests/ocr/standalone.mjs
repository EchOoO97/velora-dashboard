import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import {runChromePage} from '../chrome-driver.mjs';
import {localOcr} from './fixture.mjs';

const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const source=read('../../public/velora-invoice-ocr.html');
const parser=read('../../velora-cashier-pos.html').match(/function parseReceipt\(text\)\{[\s\S]*?\n\}/)[0];
assert.ok(source.includes(parser),'Standalone OCR must match POS review rules');
const files=new Map();
const html=localOcr(source,files).replace(/<link href="https:[^>]*>/g,'')
 .replace('</body>','<script src="/exercise.js"></script></body>');
files.set('/velora-invoice-ocr.html',['text/html',html]);
files.set('/exercise.js',['application/javascript',read('standalone-check.js')]);
const server=createServer((req,res)=>{
 const item=files.get(req.url.split('?')[0]);
 if(!item){res.writeHead(404).end();return}
 res.setHeader('Content-Type',item[0]);res.end(item[1]);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{
 for(const width of [390,1440]){
  const result=await runChromePage('http://127.0.0.1:'+server.address().port+'/velora-invoice-ocr.html',{width,height:900,timeout:120000});
  assert.equal(result.success,true,JSON.stringify(result));
  console.log('PASS real local standalone OCR, Arabic and English, reset and late result',width);
 }
}finally{server.closeAllConnections();server.close()}
