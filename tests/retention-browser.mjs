import {runChromePage} from './chrome-driver.mjs';
import {createServer} from 'node:http';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const html=execFileSync(process.execPath,[fileURLToPath(new URL('../scripts/export-retention-demo.mjs',import.meta.url))]);
const server=createServer((req,res)=>{
 if(req.url!=='/'){res.writeHead(404);res.end();return}
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(html)
});
function scenario(){
 const $=id=>document.getElementById(id),checks=[];
 function check(ok,title){if(!ok)throw Error(title);checks.push(title)}
 function age(value){$('age').value=value;$('age').dispatchEvent(new Event('input'))}
 function click(id){$(id).click()}
 const out=document.createElement('pre');out.id='qa-result';
 try{
  check($('delay').value==='21'&&$('note').textContent.includes('مستحق'),'salon preset');
  age(20);check($('note').textContent.includes('باقي'),'wait day 20');
  age(21);click('prepare');click('opt');click('prepare');
  check($('note').textContent.includes('أوقفت'),'late opt-out');
  click('opt');click('prepare');click('visit');click('prepare');
  check($('note').textContent.includes('أوقفت'),'late visit');
  click('cancel');click('night');check($('note').textContent.includes('الراحة'),'quiet hours');
  click('night');click('prepare');click('prepare');click('prepare');
  check($('note').textContent.includes('بالفعل'),'deduplication');
  for(const [kind,days] of [['shop',30],['cafe',7],['salon',21]]){
   document.querySelector('[data-kind="'+kind+'"]').click();
   check($('delay').valueAsNumber===days&&document.documentElement.scrollWidth<=innerWidth+1,'RTL '+kind);
  }
  out.textContent=JSON.stringify({success:true,checks});
 }catch(error){out.textContent=JSON.stringify({success:false,error:error.message,checks})}
 document.body.append(out);
}
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{
 const origin='http://127.0.0.1:'+server.address().port;
 for(const width of [320,390,820,1440]){
  const result=await runChromePage(origin+'/',{width,preloadScript:"window.addEventListener('load',"+scenario.toString()+");",
   interceptRequest:req=>{if(new URL(req.url).origin!==origin)throw Error('Unexpected external request');return null}});
  assert.equal(result.success,true,JSON.stringify(result));assert.equal(result.actualWidth,width);
  console.log('PASS offline retention simulation',width,result.checks.length);
 }
}finally{server.close()}
