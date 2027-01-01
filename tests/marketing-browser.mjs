import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {runChromePage} from './chrome-driver.mjs';
import {deploymentHeaders} from '../scripts/deployment-config.mjs';
import {resolveSalesContact,compileSalesContact,compileOffers} from '../scripts/marketing-contact.mjs';
const file=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const source=file('velora-home.html');
assert.ok(!source.includes('id="qa-result"'),'test hook may not ship in marketing');
assert.ok(source.includes('<script defer src="/assets/velora-home.js"></script>'));
const html=source.replace('</body>','<script defer src="/__qa/marketing.js"></script></body>');
const visualHtml=source.replace('</body>','<script defer src="/__qa/visual.js"></script></body>');
const visualScript=`(async()=>{
 const faces=await document.fonts.load('750 36px Alexandria','كل زيارة');
 await document.fonts.ready;
 document.documentElement.style.scrollBehavior='auto';
 if(location.hash==='#designer'){
  document.querySelector('[data-preset="cafe"]').click();
  document.getElementById('designer').scrollIntoView({block:'start',behavior:'instant'});
 }else window.scrollTo(0,0);
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 const out=document.createElement('pre');out.id='qa-result';out.hidden=true;
 out.textContent=JSON.stringify({success:faces.length>0&&faces.every(f=>f.status==='loaded')&&document.documentElement.scrollWidth<=innerWidth+1,checks:['public synthetic visual fixture']});
 document.body.append(out);
})().catch(error=>{const out=document.createElement('pre');out.id='qa-result';out.hidden=true;out.textContent=JSON.stringify({success:false,error:String(error),checks:[]});document.body.append(out)});`;
const contents=new Map([
 ['/velora-home.html',['text/html',html]],
 ['/assets/velora-home.css',['text/css',file('assets/velora-home.css')]],
 ['/assets/velora-home.js',['application/javascript',file('assets/velora-home.js')]],
 ['/assets/fonts/Alexandria-Variable.ttf',['font/ttf',readFileSync(new URL('../assets/fonts/Alexandria-Variable.ttf',import.meta.url))]],
 ['/__qa/marketing.js',['application/javascript',file('tests/marketing.scenarios.js')]],
 ['/__qa/visual.js',['application/javascript',visualScript]]
]);
const checks=deploymentHeaders({mode:'blocked'}).filter(x=>x.source.includes('velora-home'));
assert.equal(checks.length,1,'Marketing CSP must have explicit offline exception');
const policy=checks[0].headers.find(x=>x.key==='Content-Security-Policy')?.value;
assert.match(policy,/connect-src 'none'/);
assert.match(policy,/script-src 'self'/);
assert.match(policy,/style-src 'self'/);
assert.match(policy,/font-src 'self'/);
assert.doesNotMatch(policy,/https?:|unsafe-eval|unsafe-inline/);
const server=createServer((req,res)=>{
 const route=new URL(req.url,'http://127.0.0.1').pathname;
 const data=contents.get(route);
 if(!data){res.statusCode=404;res.end();return}
 res.setHeader('Content-Type',data[0]==='font/ttf'?data[0]:data[0]+'; charset=utf-8');
 res.setHeader('Content-Security-Policy',policy);
 res.setHeader('Referrer-Policy','no-referrer');
 res.end(data[1]);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
try{
 for(const variant of [
  {name:'no-contact',env:{}},
  {name:'whatsapp',env:{VELORA_SALES_WHATSAPP:'201012345678'}},
  {name:'email',env:{VELORA_SALES_EMAIL:'sales@velora.example'}}
 ]){
  const sourceWithContact=compileOffers(compileSalesContact(html,resolveSalesContact(variant.env)),{VELORA_PUBLIC_OFFERS:JSON.stringify({USD:{amount:12,period:'month',checkout:'https://buy.stripe.com/test_fixture'}})});
  contents.set('/velora-home.html',['text/html',sourceWithContact]);
 for(const width of variant.name==='no-contact'?[1440,820,390,320]:[1440,390]){
  const external=[];
  const result=await runChromePage('http://127.0.0.1:'+server.address().port+'/velora-home.html',{
   width,height:width===320?568:width===390?844:width===820?1180:1000,timeout:35000,
   interceptRequest:request=>{
    if(new URL(request.url).hostname==='127.0.0.1')return null;
    external.push(request.url);throw Error('Marketing tried to contact an external server');
   }
  });
  assert.equal(result.success,true,JSON.stringify(result));
  assert.equal(result.actualWidth,width);
  assert.ok(result.checks.length>=20,'Insufficient interaction checks');
  assert.deepEqual(external,[]);
  console.log('PASS offline VELORA marketing '+variant.name+' '+width+'px: '+result.checks.length+' UI/privacy checks');
 }
 }
 // Optional CI evidence from the unmodified public page, not the interacted
 // test state. No real card QR, account details, contact config or remote API.
 if(process.env.VELORA_PUBLIC_QA_SCREENSHOTS){
  const folder=process.env.VELORA_PUBLIC_QA_SCREENSHOTS;
  await mkdir(folder,{recursive:true});
  contents.set('/velora-home.html',['text/html',visualHtml]);
  for(const width of [1440,820,390,320])for(const [name,hash] of [['home',''],['studio','#designer']]){
   const height=width===320?568:width===390?844:width===820?1180:1000;
   const result=await runChromePage('http://127.0.0.1:'+server.address().port+'/velora-home.html'+hash,{
    width,height,publicScreenshotPath:path.join(folder,name+'-'+width+'.png'),
    interceptRequest:request=>{if(new URL(request.url).hostname==='127.0.0.1')return null;throw Error('Remote resource in public visual evidence');}
   });
   assert.equal(result.success,true,JSON.stringify(result));
   console.log('PASS public screenshot '+name+' '+width+'x'+height);
  }
 }
}finally{await new Promise(resolve=>server.close(resolve))}
