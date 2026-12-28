import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {runChromePage} from './chrome-driver.mjs';
import {sourceHeaderRules} from './deployment-fixture.mjs';
const root=new URL('../',import.meta.url),read=name=>readFileSync(new URL(name,root),'utf8');
const source=read('owner-activate.html'),app=read('assets/owner-activation.js'),config={headers:sourceHeaderRules()};
new Function(app);
assert.ok(source.includes('assets/owner-activation.js'));
assert.ok(!source.includes('__qa'),'test fixtures cannot appear in the public shell');
assert.ok(!/<script[^>]+src="https:/i.test(source),'SDK must load only after invitation URL is scrubbed');
assert.ok(!/<link[^>]+href="https:/i.test(source),'activation shell must not load external styles');
for(const script of source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))assert.equal(script[1].trim(),'','external controller only');
const html=source.replace('<head>','<head><script src="/__qa/owner-fixture.js"></script>')
 .replace('</body>','<script defer src="/__qa/owner-scenarios.js"></script></body>');
const files=new Map([
 ['/owner-activate.html',['text/html',html]],['/assets/owner-activation.js',['text/javascript',app]],
 ['/velora-ui.css',['text/css',read('velora-ui.css')]],
 ['/__qa/owner-fixture.js',['text/javascript',read('tests/owner-activation.fixture.js')]],
 ['/__qa/owner-scenarios.js',['text/javascript',read('tests/owner-activation.scenarios.js')]]
]);
const server=createServer((req,res)=>{
 const path=new URL(req.url,'http://127.0.0.1').pathname,entry=files.get(path);
 if(!entry){res.statusCode=404;res.end();return;}
 for(const rule of config.headers||[])if(new RegExp('^'+rule.source+'$').test(path))for(const h of rule.headers)res.setHeader(h.key,h.value);
 res.setHeader('Content-Type',entry[0]+'; charset=utf-8');res.end(entry[1]);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{
 for(const width of [1440,390]){
  const checks=[];
  for(let i=0;i<25;i++){
   const result=await runChromePage('http://127.0.0.1:'+server.address().port+'/owner-activate.html?__qa_index='+i,{width,height:width===390?844:1000});
   assert.equal(result.success,true,JSON.stringify(result));assert.equal(result.checks.length,1);assert.equal(result.actualWidth,width);
   checks.push(...result.checks);
  }
  assert.equal(new Set(checks).size,25,'all activation cases must be distinct');
  console.log('PASS owner activation '+width+' (mock Auth/CDN, accelerated deadlines, deployment headers): '+checks.join('; '));
 }
}finally{await new Promise(r=>server.close(r));}
