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
const registration=read('../../register.html')
 .replace(/<link[^>]+(?:fonts\.googleapis|fonts\.gstatic)[^>]*>/g,'');
const poster=read('../../registration-qr.html')
 .replace('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js','/qr.js')
 .replace('</body>','<script src="/decode.js"></script><script src="/poster-test.js"></script></body>');
const posterTest=`(async()=>{
 const q=id=>document.getElementById(id),result=document.createElement('pre');
 result.id='qa-result';
 try{
  let success=false;
  if(new URLSearchParams(location.search).getAll('store').length>1){
   success=q('poster').hidden&&q('print').disabled&&q('paper').disabled&&q('download').hidden;
  }else if(window.__noQR){
   success=q('qr').hidden&&!document.body.classList.contains('qr-ready')&&!q('copy').disabled&&q('paper').disabled&&q('print').disabled&&q('download').hidden;
  }else if(window.__noExport){
   success=q('status').classList.contains('error')&&q('download').hidden&&!q('print').disabled&&!q('paper').disabled&&!!q('qr').querySelector('canvas');
  }else{
   for(let i=0;i<100&&q('download').hidden;i++)await new Promise(r=>setTimeout(r,25));
   const canvas=q('qr').querySelector('canvas');
   const pixels=canvas.getContext('2d').getImageData(0,0,1600,1600);
   const decoded=jsQR(pixels.data,1600,1600);
   const png=window.__downloadPNG;
   if(!png||png.type!=='image/png'||q('download').href!==window.__downloadURL)throw Error('PNG export');
   const file=await createImageBitmap(png);
   if(file.width!==1600||file.height!==1600)throw Error('PNG dimensions');
   const copy=document.createElement('canvas');copy.width=copy.height=1600;
   const ctx=copy.getContext('2d');ctx.drawImage(file,0,0);file.close();
   const exported=jsQR(ctx.getImageData(0,0,1600,1600).data,1600,1600);
   if(!exported||exported.data!==decoded?.data)throw Error('PNG public URL');
   if(document.documentElement.scrollWidth>innerWidth+1||q('paper').value!=='A4'||q('paper').disabled)throw Error('A4 layout');
   const full=canvas.getBoundingClientRect().width;
   q('paper').value='A5';q('paper').dispatchEvent(new Event('change'));
   const compact=canvas.getBoundingClientRect().width;
   if(compact<200||compact>=full)throw Error('A5 preview');
   const en=new URLSearchParams(location.search).get('lang')==='en';
   if(document.documentElement.dir!==(en?'ltr':'rtl')||document.documentElement.lang!==(en?'en':'ar'))throw Error('poster locale');
   if(en&&(!q('copy').textContent.includes('Copy')||!canvas.getAttribute('aria-label').includes('Scan')))throw Error('English controls');
   success=document.body.classList.contains('compact')&&!q('print').disabled&&
    !q('download').hidden&&q('download').download==='VELORA-qa-shop'+(en?'-en':'')+'-QR.png'&&
    decoded?.data===location.origin+'/register.html?store=qa-shop'+(en?'&lang=en':'')&&q('url').href===decoded.data&&
    document.documentElement.scrollWidth<=innerWidth+1;
  }
  result.textContent=JSON.stringify({success});
 }catch{result.textContent='{"success":false}'}
 document.body.append(result);
})();`;
const files = new Map([
 ['/registration-qr.html',poster],['/poster-test.js',posterTest],
 ['/register.html',registration],['/assets/enrollment.js',read('../../assets/enrollment.js')],
 ['/card.html',html], ['/assets/member-card.js',read('../../assets/member-card.js')],
 ['/velora-ui.css',read('../../velora-ui.css')],
 ['/qr.js',read('node_modules/qrcodejs/qrcode.min.js')],
 ['/decode.js',read('node_modules/jsqr/dist/jsQR.js')],
 ['/check.js',read('check.js')], ['/scenario.js','if(!window.__enrollJourney){\n'+read('scenario.js')+'\n}']
]);
const server = createServer((req,res)=>{
 const path = req.url.split('?')[0];
 if(!files.has(path)){res.writeHead(404).end();return;}
 for(const rule of sourceHeaderRules())if(new RegExp('^'+rule.source+'$').test(path))
  for(const h of rule.headers)res.setHeader(h.key,h.value);
 res.setHeader('Content-Type',(path.endsWith('.js')?'application/javascript':path.endsWith('.css')?'text/css':'text/html')+'; charset=utf-8');
 res.end(files.get(path));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
try{
 for(const width of [1440,390,320,820]){
  const result=await runChromePage('http://127.0.0.1:'+server.address().port+'/card.html#token='+'ab12'.repeat(8),{
   width,height:width===320?568:width===390?844:width===820?1180:1000,preloadScript:`window.fetch=async()=>new Response(JSON.stringify({success:true,card:{store_name:'QA',customer_name:'QA Member',serial_number:'QA-001',points_balance:25,points_enabled:true}}));`
  });
  assert.equal(result.success,true);
  assert.equal(result.actualWidth,width);
  console.log('PASS QR pixels, rotated token and revocation (mock API)',width);
 }
 for(const english of [false,true])for(const [width,height] of [[320,568],[390,844],[820,1180],[1440,1000]]){
  const journey=await runChromePage('http://127.0.0.1:'+server.address().port+'/register.html?store=qa-coffee',{
   width,height,preloadScript:'window.__qaEnglish='+english+';'+read('enroll-card.js'),resultViaConsole:true
  });
  assert.equal(journey.success,true,'signup to card failed at '+journey.checks[0]);
  assert.deepEqual(journey.checks,['enrollment_to_qr_refresh']);
  assert.equal(journey.width,width);
  console.log('PASS '+(english?'English':'Arabic')+' signup to branded card, private QR decode and hybrid refresh (mock API)',width);
 }
 const capturePNG=`const create=URL.createObjectURL.bind(URL);
 URL.createObjectURL=blob=>{window.__downloadPNG=blob;return window.__downloadURL=create(blob)};`;
 for(const width of [320,390,820,1440])for(const query of ['store=QA-shop&name=QA&token=ignore#private','store=QA-shop&lang=en&name=QA&token=ignore#private','store=first&store=second']){
  const result=await runChromePage('http://127.0.0.1:'+server.address().port+'/registration-qr.html?'+query,{width,height:width===320?568:width===390?844:width===820?1180:1000,preloadScript:capturePNG,checkPosterPrint:width===1440&&query.startsWith("store=QA-shop")});
  assert.equal(result.actualWidth,width);
  assert.equal(result.success,true,'printable registration QR, slug isolation and A5');
 }
 for(const preloadScript of [
  'window.__noExport=true;HTMLCanvasElement.prototype.toBlob=fn=>fn(null)',
  'window.__noQR=true;HTMLCanvasElement.prototype.getContext=()=>null'
 ]){
  const result=await runChromePage('http://127.0.0.1:'+server.address().port+'/registration-qr.html?store=qa-shop',{width:320,height:568,preloadScript});
  assert.equal(result.success,true,'poster fallback on renderer or export failure');
 }
 console.log('PASS poster QR and exported PNG pixels at 320/390/820/1440, public URL only, single-page A4/A5 PDF dimensions and failures');
}finally{server.close();}
