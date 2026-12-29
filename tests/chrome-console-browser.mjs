import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {runChromePage} from './chrome-driver.mjs';

// Exercise the same CDP console transport as the real Supabase cashier,
// without any database or network access other than loopback.
const server=createServer((_req,res)=>{
 res.setHeader('Content-Type','text/html; charset=utf-8');
 res.setHeader('Cache-Control','no-store');
 res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><script>console.log("VELORA_QA_STEP:scenario_loaded");'+
 'console.log("VELORA_QA_RESULT:"+JSON.stringify({success:true,checks:["console transport",' +
 'innerWidth===390?"mobile viewport":"desktop viewport"],innerWidth:window.innerWidth}));</script></body></html>');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
try{
 const url='http://127.0.0.1:'+server.address().port+'/';
 for(const width of [1440,390]){
  const result=await runChromePage(url,{width,height:1000,timeout:15000,
   startupTimeout:25000,commandTimeout:12000,resultViaConsole:true});
  assert.equal(result.success,true,'CDP console result received');
  assert.equal(result.innerWidth,width,'Actual Chrome emulation result received');
  assert.equal(result.actualWidth,width,'Driver result preserves configured viewport');
  console.log('PASS event-driven Chrome console acceptance '+width+'px');
 }
}finally{await new Promise(resolve=>server.close(resolve))}
