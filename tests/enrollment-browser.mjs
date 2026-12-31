import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {runChromePage} from './chrome-driver.mjs';
import {sourceHeaderRules} from './deployment-fixture.mjs';
const root=new URL('../',import.meta.url),read=name=>readFileSync(new URL(name,root),'utf8');
const source=read('register.html'),app=read('assets/enrollment.js'),config={headers:sourceHeaderRules()};
new Function(app);
assert.ok(source.includes('assets/enrollment.js'),'enrollment controller missing');
assert.ok(!source.includes('__qa')&&!source.includes('enrollment-fixture'),'production must not load fixtures');
const html=source.replace(/<link[^>]+(?:fonts\.googleapis|fonts\.gstatic)[^>]*>/g,'')
 .replace('<script defer src="assets/enrollment.js"></script>','<script src="/__qa/enrollment-fixture.js"></script><script defer src="assets/enrollment.js"></script>')
 .replace('</body>','<script defer src="/__qa/enrollment-scenarios.js"></script></body>');
const files=new Map([
 ['/register.html',['text/html',html]],['/assets/enrollment.js',['text/javascript',app]],
 ['/velora-ui.css',['text/css',read('velora-ui.css')]],
 ['/__qa/enrollment-fixture.js',['text/javascript',read('tests/enrollment-fixture.js')]],
 ['/__qa/enrollment-scenarios.js',['text/javascript',read('tests/enrollment-scenarios.js')]]
]);
const server=createServer((req,res)=>{
 const pathname=new URL(req.url,'http://127.0.0.1').pathname,entry=files.get(pathname);
 if(!entry){res.statusCode=404;res.end();return;}
 for(const rule of config.headers||[])if(new RegExp('^'+rule.source+'$').test(pathname))for(const h of rule.headers)res.setHeader(h.key,h.value);
 res.setHeader('Content-Type',entry[0]+'; charset=utf-8');res.end(entry[1]);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{
 for(const width of [1440,390,320,820]){
  const result=await runChromePage('http://127.0.0.1:'+server.address().port+'/register.html?store=qa-start',{width,height:width===320?568:width===390?844:width===820?1180:1000});
  assert.equal(result.success,true,JSON.stringify(result));assert.equal(result.checks.length,28);assert.equal(result.actualWidth,width);
  console.log('PASS enrollment browser '+width+' (mock API/clipboard, accelerated deadline, deployment headers): '+result.checks.join('; '));
 }
}finally{await new Promise(r=>server.close(r));}
