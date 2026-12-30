import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import {runChromePage} from '../chrome-driver.mjs';
import {sourceHeaderRules} from '../deployment-fixture.mjs';
const read = file => readFileSync(new URL(file,import.meta.url),'utf8');
const html = read('../../card.html')
 .replace(/<link[^>]+(?:fonts\.googleapis|fonts\.gstatic)[^>]*>/g,'')
 .replace('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js','/qr.js')
 .replace('</body>', '<script defer src="/decode.js"></script><script defer src="/check.js"></script><script defer src="/scenario.js"></script></body>');
const files = new Map([
 ['/card.html',html], ['/assets/member-card.js',read('../../assets/member-card.js')],
 ['/velora-ui.css',read('../../velora-ui.css')],
 ['/qr.js',read('node_modules/qrcodejs/qrcode.min.js')],
 ['/decode.js',read('node_modules/jsqr/dist/jsQR.js')],
 ['/check.js',read('check.js')], ['/scenario.js',read('scenario.js')]
]);
const server = createServer((req,res)=>{
 const path = req.url;
 if(!files.has(path)){res.writeHead(404).end();return;}
 for(const rule of sourceHeaderRules())if(new RegExp('^'+rule.source+'$').test(path))
  for(const h of rule.headers)res.setHeader(h.key,h.value);
 res.setHeader('Content-Type',(path.endsWith('.js')?'application/javascript':path.endsWith('.css')?'text/css':'text/html')+'; charset=utf-8');
 res.end(files.get(path));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
try{
 for(const width of [320,390,1440]){
  const result=await runChromePage('http://127.0.0.1:'+server.address().port+'/card.html#token='+'ab12'.repeat(8),{
   width,height:width===320?568:width===390?844:1000,preloadScript:`window.fetch=async()=>new Response(JSON.stringify({success:true,card:{store_name:'QA',customer_name:'QA Member',serial_number:'QA-001',points_balance:25,points_enabled:true}}));`
  });
  assert.equal(result.success,true);
  assert.equal(result.actualWidth,width);
  console.log('PASS QR pixels, rotated token and revocation (mock API)',width);
 }
}finally{server.close();}
