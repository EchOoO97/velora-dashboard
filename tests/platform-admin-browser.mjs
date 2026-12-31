import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {runChromePage} from './chrome-driver.mjs';
import {sourceHeaderRules} from './deployment-fixture.mjs';
const root=new URL('../',import.meta.url);
const read=path=>readFileSync(new URL(path,root),'utf8');
const app=read('assets/platform-admin.js');new Function(app);
const original=read('index.html'),config={headers:sourceHeaderRules()};
assert.ok(!original.includes('platform-admin.mock'),'production shell must not load test fixtures');
const html=original.replace(/<script defer src="https:\/\/cdn[^>]+><\/script>/,'<script src="/__qa/mock.js"></script>').replace('</body>','<script defer src="/__qa/scenarios.js"></script></body>');
const allowed=new Map([['/index.html',['text/html',html]],['/assets/platform-admin.js',['text/javascript',app]],['/assets/platform-admin.css',['text/css',read('assets/platform-admin.css')]],['/__qa/mock.js',['text/javascript',read('tests/platform-admin.mock.js')]],['/__qa/scenarios.js',['text/javascript',read('tests/platform-admin.scenarios.js')]]]);
const server=createServer((req,res)=>{
 const path=new URL(req.url,'http://127.0.0.1').pathname;
 for(const rule of config.headers)if(new RegExp('^'+rule.source+'$').test(path))for(const item of rule.headers)res.setHeader(item.key,item.value);
 const item=allowed.get(path);if(!item){res.statusCode=404;res.end();return}res.setHeader('Content-Type',item[0]+'; charset=utf-8');res.end(item[1]);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
try{
 for(const width of [1440,390,320,820]){
  const result=await runChromePage(base+'/index.html',{width,height:width===320?568:width===390?844:width===820?1180:1000});
  assert.equal(result.success,true,JSON.stringify(result));assert.equal(result.checks.length,19);
  assert.equal(result.viewport,width,'scenario viewport must match requested width');
  assert.equal(result.actualWidth,width,'browser viewport must not use the CLI minimum');
  console.log('PASS platform admin '+width+' under deployment headers: '+result.checks.join('; '));
 }
}finally{await new Promise(r=>server.close(r))}
