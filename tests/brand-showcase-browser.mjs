import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {runChromePage} from './chrome-driver.mjs';
import {deploymentHeaders} from '../scripts/deployment-config.mjs';
import {STAGING_CONFIG} from './deployment-fixture.mjs';

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const source=read('velora-card-showcase.html'),app=read('assets/brand-showcase.js');
const scenarios=read('tests/brand-showcase.scenarios.js');
new Function(app);new Function(scenarios);
assert.ok(source.includes('<script defer src="assets/brand-showcase.js"></script>'));
assert.ok(!source.includes('id="qa-result"')&&!source.includes('__qa'));
const html=source.replace('</body>','<script defer src="/__qa/showcase-scenarios.js"></script></body>');
const files=new Map([
 ['/velora-card-showcase.html',['text/html; charset=utf-8',html]],
 ['/assets/brand-showcase.js',['text/javascript; charset=utf-8',app]],
 ['/__qa/showcase-scenarios.js',['text/javascript; charset=utf-8',scenarios]]
]);
function effectiveRules(config,pathname){
 const result={};
 for(const rule of deploymentHeaders(config)){
  if(new RegExp('^'+rule.source+'$').test(pathname)){
   for(const header of rule.headers)result[header.key]=header.value;
  }
 }
 return result;
}
const blocked={mode:'blocked'},staging=STAGING_CONFIG;
for(const config of [blocked,staging]){
 const headers=effectiveRules(config,'/velora-card-showcase.html');
 assert.match(headers['Content-Security-Policy'],/connect-src 'none'/);
 assert.match(headers['Content-Security-Policy'],/script-src 'self'/);
 assert.doesNotMatch(headers['Content-Security-Policy'],/https?:|unsafe-eval/);
 const protectedCsp=effectiveRules(config,'/index.html')['Content-Security-Policy'];
 if(config===blocked)assert.match(protectedCsp,/script-src 'none'/);
}
const server=createServer((req,res)=>{
 const pathname=new URL(req.url,'http://127.0.0.1').pathname;
 for(const [key,value] of Object.entries(effectiveRules(blocked,pathname)))res.setHeader(key,value);
 const value=files.get(pathname);
 if(!value){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',value[0]);res.end(value[1]);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
try{
 for(const width of [1440,390]){
  const remote=[];
  const result=await runChromePage('http://127.0.0.1:'+server.address().port+'/velora-card-showcase.html',{
   width,height:width===390?844:950,timeout:15000,
   interceptRequest:request=>{
    const url=new URL(request.url);
    if(url.hostname==='127.0.0.1')return null;
    remote.push(url.origin);
    throw Error('Offline showcase tried external request');
   }
  });
  assert.equal(result.success,true,JSON.stringify(result));
  assert.equal(result.actualWidth,width);
  assert.equal(result.checks.length,20);
  assert.deepEqual(remote,[]);
  console.log('PASS synthetic branded Points/Stamps showcase '+width+' ('+result.checks.length+' checks, no network)');
 }
}finally{await new Promise(resolve=>server.close(resolve))}
