import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {runChromePage} from './chrome-driver.mjs';
import {sourceHeaderRules} from './deployment-fixture.mjs';
const root=new URL('../',import.meta.url),read=name=>readFileSync(new URL(name,root),'utf8');
const source=read('card.html'),app=read('assets/member-card.js'),config={headers:sourceHeaderRules()};
new Function(app);
assert.ok(source.includes('assets/member-card.js'),'member controller missing');
assert.ok(!source.includes('__qa')&&!source.includes('member-card.fixture'),'fixtures must not be published');
const html=source.replace(/<link[^>]+(?:fonts\.googleapis|fonts\.gstatic)[^>]*>/g,'')
 .replace(/<script defer src="https:\/\/cdnjs[^>]+><\/script>/,'<script defer src="/__qa/member-fixture.js"></script>')
 .replace('</body>','<script defer src="/__qa/member-scenarios.js"></script></body>');
const files=new Map([
 ['/card.html',['text/html',html]],['/assets/member-card.js',['text/javascript',app]],
 ['/velora-ui.css',['text/css',read('velora-ui.css')]],
 ['/__qa/member-fixture.js',['text/javascript',read('tests/member-card.fixture.js')]],
 ['/__qa/member-scenarios.js',['text/javascript',read('tests/member-card.scenarios.js')]]
]);
const server=createServer((req,res)=>{
 const path=new URL(req.url,'http://127.0.0.1').pathname,entry=files.get(path);
 if(!entry){res.statusCode=404;res.end();return;}
 for(const rule of config.headers||[])if(new RegExp('^'+rule.source+'$').test(path))for(const h of rule.headers)res.setHeader(h.key,h.value);
 res.setHeader('Content-Type',entry[0]+'; charset=utf-8');res.end(entry[1]);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{
 for(const width of [1440,390,320,820]){
  const result=await runChromePage('http://127.0.0.1:'+server.address().port+'/card.html#token='+'a'.repeat(32),{width,height:width===320?568:width===390?844:width===820?1180:1000});
  assert.equal(result.success,true,JSON.stringify(result));assert.equal(result.checks.length,35);assert.equal(result.actualWidth,width);
  console.log('PASS member web card '+width+' (service/QR mocks, accelerated timeout, deployment headers): '+result.checks.join('; '));
 }
}finally{await new Promise(r=>server.close(r));}
