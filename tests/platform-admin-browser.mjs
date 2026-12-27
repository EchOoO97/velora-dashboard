import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
const root=new URL('../',import.meta.url);
const read=path=>readFileSync(new URL(path,root),'utf8');
const app=read('assets/platform-admin.js');new Function(app);
const original=read('index.html');
assert.ok(!original.includes('platform-admin.mock'),'production shell must not load test fixtures');
const html=original.replace(/<script defer src="https:\/\/cdn[^>]+><\/script>/,'<script src="/__qa/mock.js"></script>').replace('</body>','<script defer src="/__qa/scenarios.js"></script></body>');
const allowed=new Map([['/index.html',['text/html',html]],['/assets/platform-admin.js',['text/javascript',app]],['/assets/platform-admin.css',['text/css',read('assets/platform-admin.css')]],['/__qa/mock.js',['text/javascript',read('tests/platform-admin.mock.js')]],['/__qa/scenarios.js',['text/javascript',read('tests/platform-admin.scenarios.js')]]]);
const server=createServer((req,res)=>{const path=new URL(req.url,'http://127.0.0.1').pathname;const item=allowed.get(path);if(!item){res.statusCode=404;res.end();return}res.setHeader('Content-Type',item[0]+'; charset=utf-8');res.end(item[1]);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
try{
 for(const viewport of ['1440,1000','390,844']){
  const output=await new Promise((resolve,reject)=>{
   const child=spawn(process.env.CHROME_BIN||'google-chrome',['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--disable-gpu','--window-size='+viewport,'--virtual-time-budget=12000','--dump-dom',base+'/index.html'],{stdio:['ignore','pipe','pipe']});
   let stdout='',stderr='';const timer=setTimeout(()=>{child.kill();reject(Error('Admin browser timeout'))},45000);
   child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);
   child.on('error',e=>{clearTimeout(timer);reject(e)});child.on('close',code=>{clearTimeout(timer);code===0?resolve(stdout):reject(Error('Chrome failed: '+stderr.slice(-600)))});
  });
  const match=output.match(/<pre id="qa-result">([\s\S]*?)<\/pre>/);assert.ok(match,'missing browser result');
  const result=JSON.parse(match[1].replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"'));
  assert.equal(result.success,true,JSON.stringify(result));assert.equal(result.checks.length,15);
  console.log('PASS platform admin '+viewport+' (actual width '+result.viewport+'): '+result.checks.join('; '));
 }
}finally{await new Promise(r=>server.close(r))}
