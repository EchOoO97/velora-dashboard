import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {runChromePage} from './chrome-driver.mjs';

// Exercise the same CDP console + real browser-confirm transport as the
// cashier, using only a local HTML fixture without any account/API calls.
const expectedConfirm='تأكيد اعتماد الفاتورة وإضافة المستحق للعميل؟';
const server=createServer((req,res)=>{
 res.setHeader('Content-Type','text/html; charset=utf-8');
 res.setHeader('Cache-Control','no-store');
 const dialog=new URL(req.url,'http://127.0.0.1').pathname==='/confirm';
 const code=dialog
  ? 'const yes=confirm('+JSON.stringify(expectedConfirm)+');console.log("VELORA_QA_RESULT:"+JSON.stringify({success:yes,checks:["one native invoice confirmation"],innerWidth:window.innerWidth}));'
  : 'console.log("VELORA_QA_STEP:scenario_loaded");console.log("VELORA_QA_RESULT:"+JSON.stringify({success:true,checks:["console transport"],innerWidth:window.innerWidth}));';
 res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><script>'+code+'</script></body></html>');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
try{
 const url='http://127.0.0.1:'+server.address().port;
 for(const width of [1440,390]){
  for(const confirmDialog of [false,true]){
   const result=await runChromePage(url+(confirmDialog?'/confirm':'/'),{
    width,height:1000,timeout:15000,startupTimeout:25000,commandTimeout:12000,
    resultViaConsole:true,...(confirmDialog?{expectedConfirmText:expectedConfirm}:{})
   });
   assert.equal(result.success,true,'Chrome console result and native confirm received');
   assert.equal(result.innerWidth,width,'Actual browser viewport confirmed by page');
   assert.equal(result.actualWidth,width,'Driver viewport matches actual browser');
   assert.equal(result.checks.length,1);
   console.log('PASS Chrome '+(confirmDialog?'native confirmation':'console result')+' '+width+'px');
  }
 }
}finally{await new Promise(resolve=>server.close(resolve))}
