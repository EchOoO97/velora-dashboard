import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {runChromePage} from './chrome-driver.mjs';
import {deploymentHeaders} from '../scripts/deployment-config.mjs';
import {resolveSalesContact,compileSalesContact} from '../scripts/marketing-contact.mjs';
const file=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const source=file('velora-home.html');
assert.ok(!source.includes('id="qa-result"'),'test hook may not ship in marketing');
assert.ok(source.includes('<script defer src="/assets/velora-home.js"></script>'));
const html=source.replace('</body>','<script defer src="/__qa/marketing.js"></script></body>');
const contents=new Map([
 ['/velora-home.html',['text/html',html]],
 ['/assets/velora-home.css',['text/css',file('assets/velora-home.css')]],
 ['/assets/velora-home.js',['application/javascript',file('assets/velora-home.js')]],
 ['/assets/fonts/Alexandria-Variable.ttf',['font/ttf',readFileSync(new URL('../assets/fonts/Alexandria-Variable.ttf',import.meta.url))]],
 ['/__qa/marketing.js',['application/javascript',file('tests/marketing.scenarios.js')]]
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
  const sourceWithContact=compileSalesContact(html,resolveSalesContact(variant.env));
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
}finally{await new Promise(resolve=>server.close(resolve))}
