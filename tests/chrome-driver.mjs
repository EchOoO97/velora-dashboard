import {spawn} from 'node:child_process';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';

// Dependency-free CDP runner: emulate the real viewport instead of Chrome CLI's minimum window width.
export async function runChromePage(url,{width=1440,height=1000,timeout=25000,startupTimeout=25000,commandTimeout=10000,preloadScript=null,interceptRequest=null,resultViaConsole=false,expectedConfirmText=null,checkPosterPrint=false,publicScreenshotPath=null}={}){
 if(![1440,390,320,820].includes(width)||!Number.isInteger(height)||height<500)throw Error('Unsupported QA viewport');
 if(!Number.isInteger(startupTimeout)||startupTimeout<1000||startupTimeout>45000)throw Error('Invalid Chrome startup window');
 if(!Number.isInteger(commandTimeout)||commandTimeout<1000||commandTimeout>45000)throw Error('Invalid CDP command deadline');
 if(preloadScript!==null&&typeof preloadScript!=='string')throw Error('QA preload must be JavaScript text');
 if(interceptRequest!==null&&typeof interceptRequest!=='function')throw Error('QA request interceptor must be a function');
 if(typeof resultViaConsole!=='boolean')throw Error('Invalid browser result transport');
 const confirmations=expectedConfirmText===null?[]:[].concat(expectedConfirmText);
 if(confirmations.some(label=>typeof label!=='string'||label.length<5||label.length>180))throw Error('Invalid expected browser confirmation');
 const origin=new URL(url);if(origin.hostname!=='127.0.0.1')throw Error('QA browser is restricted to the local fixture server');
 if(checkPosterPrint&&origin.pathname!=='/registration-qr.html')throw Error('Only synthetic public posters can use the print check');
 // Never capture authenticated pages, real member cards or user-controlled URLs.
 if(publicScreenshotPath!==null&&(typeof publicScreenshotPath!=='string'||resultViaConsole||origin.pathname!=='/velora-home.html'||origin.search||!['','#designer'].includes(origin.hash)||!interceptRequest||preloadScript!==null))
  throw Error('Screenshots are restricted to the isolated public marketing fixture');
 const profile=await mkdtemp(path.join(tmpdir(),'velora-chrome-'));
 const child=spawn(process.env.CHROME_BIN||'google-chrome',[
  '--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--disable-gpu',
  '--no-first-run','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'
 ],{stdio:['ignore','ignore','pipe']});
 let socket,closed=false,stderr='',sequence=0,pageSessionId,interceptionError=null,consoleResult=null,consoleError=null;const qaSteps=[];let dialogsSeen=0,dialogError=null;const waiting=new Map();
 const fail=error=>{for(const item of waiting.values()){clearTimeout(item.timer);item.reject(error)}waiting.clear()};
 try{
  const endpoint=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Chrome startup timeout'+(stderr?' | '+stderr.slice(-320):''))),startupTimeout);
   child.once('error',e=>{clearTimeout(timer);reject(e)});
   child.once('exit',()=>{clearTimeout(timer);reject(Error('Chrome exited during startup'))});
   child.stderr.on('data',bytes=>{stderr=(stderr+bytes.toString()).slice(-8192);const match=stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);if(match){clearTimeout(timer);resolve(match[1])}});
  });
  socket=new WebSocket(endpoint);
  socket.addEventListener('message',event=>{
   const msg=JSON.parse(event.data);
   if(msg.id&&waiting.has(msg.id)){const item=waiting.get(msg.id);waiting.delete(msg.id);clearTimeout(item.timer);msg.error?item.reject(Error(msg.error.message)):item.resolve(msg.result)}
   else if(resultViaConsole&&msg.method==='Runtime.consoleAPICalled'&&msg.sessionId===pageSessionId){
    for(const arg of msg.params?.args||[]){
     const output=arg?.value;
     if(typeof output!=='string')continue;
     if(output.startsWith('VELORA_QA_STEP:')){
      const label=output.slice('VELORA_QA_STEP:'.length);
      if(/^[a-z_]{1,50}$/.test(label)&&qaSteps.length<50)qaSteps.push(label);
      continue;
     }
     if(!output.startsWith('VELORA_QA_RESULT:'))continue;
     try{
      const parsed=JSON.parse(output.slice('VELORA_QA_RESULT:'.length));
      if(!parsed||typeof parsed!=='object'||typeof parsed.success!=='boolean'||!Array.isArray(parsed.checks))
       throw Error('Invalid browser acceptance result payload');
      consoleResult=parsed;
     }catch(error){consoleError=Error('Invalid browser acceptance message: '+String(error?.message||error));}
    }
   }
   else if(msg.method==='Page.javascriptDialogOpening'&&msg.sessionId===pageSessionId){
    const dialog=msg.params||{};
    const approved=dialogsSeen<confirmations.length&&dialog.type==='confirm'&&dialog.message===confirmations[dialogsSeen];
    dialogsSeen++;
    if(!approved)dialogError=Error('Unexpected browser confirmation; real cashier dialogue was not auto-approved');
    void call('Page.handleJavaScriptDialog',{accept:approved},pageSessionId).catch(()=>{
     dialogError=Error('Unable to handle browser confirmation safely');
    });
   }
   else if(interceptRequest&&msg.method==='Fetch.requestPaused'&&msg.sessionId===pageSessionId){
    void (async()=>{
     const {requestId,request,resourceType}=msg.params;
     try{
      const response=await interceptRequest({...request,resourceType});
      if(response===null||response===undefined)await call('Fetch.continueRequest',{requestId},pageSessionId);
      else await call('Fetch.fulfillRequest',{requestId,responseCode:response.statusCode??200,responseHeaders:[{name:'Content-Type',value:response.contentType||'text/plain; charset=utf-8'},{name:'Cache-Control',value:'no-store'}],body:Buffer.from(response.body||'','utf8').toString('base64')},pageSessionId);
     }catch(error){
      interceptionError=error instanceof Error?error:Error('QA request interception failed');
      try{await call('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'},pageSessionId)}catch(_){}
     }
    })();
   }
  });
  socket.addEventListener('close',()=>{closed=true;fail(Error('Chrome debugger disconnected'))});
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Debugger connection timeout')),10000);socket.addEventListener('open',()=>{clearTimeout(timer);resolve()},{once:true});socket.addEventListener('error',()=>{clearTimeout(timer);reject(Error('Chrome debugger connection failed'))},{once:true})});
  function call(method,params={},sessionId){
   if(closed)throw Error('Debugger closed');
   return new Promise((resolve,reject)=>{const id=++sequence;const timer=setTimeout(()=>{waiting.delete(id);reject(Error('Debugger timeout: '+method))},commandTimeout);waiting.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}))});
  }
  const target=await call('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await call('Target.attachToTarget',{targetId:target.targetId,flatten:true});
  pageSessionId=sessionId;
  await call('Page.enable',{},sessionId);await call('Runtime.enable',{},sessionId);
  if(preloadScript!==null)await call('Page.addScriptToEvaluateOnNewDocument',{source:preloadScript},sessionId);
  if(interceptRequest)await call('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'}]},sessionId);
  await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<600},sessionId);
  const navigation=await call('Page.navigate',{url},sessionId);if(navigation.errorText)throw Error('Navigation failed: '+navigation.errorText);
  const started=Date.now();
  while(Date.now()-started<timeout){
   if(interceptionError)throw interceptionError;
   if(dialogError)throw dialogError;
   if(consoleError)throw consoleError;
   if(resultViaConsole){
    if(consoleResult){if(dialogsSeen!==confirmations.length)throw Error('Missing cashier confirmation after '+qaSteps.slice(-3).join(','));return {...consoleResult,actualWidth:width};}
   }else{
    const output=await call('Runtime.evaluate',{expression:"document.getElementById('qa-result')?.textContent||''",returnByValue:true},sessionId);
    if(output.result?.value){
     if(interceptionError)throw interceptionError;
     if(dialogError)throw dialogError;
     if(dialogsSeen!==confirmations.length)throw Error('Missing browser confirmation');
     const result=JSON.parse(output.result.value);
     // A long diagnostic <pre> is not part of the app's mobile layout.
     const metrics=await call('Runtime.evaluate',{expression:"(()=>{document.getElementById('qa-result').hidden=true;return window.innerWidth})()",returnByValue:true},sessionId);
     if(result.success&&checkPosterPrint){
      // Check Chrome's rendered paper size and pagination in memory. Never save or log the PDF.
      for(const [size,w,h] of [['A4',595,842],['A5',420,595]]){
       const action=await call('Runtime.evaluate',{expression:"(()=>{const paper=document.getElementById('paper');paper.value='"+size+"';paper.dispatchEvent(new Event('change'));return !paper.disabled&&!!document.querySelector('#qr canvas')})()",returnByValue:true},sessionId);
       if(!action.result.value)throw Error('Poster is not printable');
       const output=await call('Page.printToPDF',{preferCSSPageSize:true,printBackground:true,displayHeaderFooter:false},sessionId);
       const pdf=Buffer.from(output.data,'base64').toString('latin1');
       const box=pdf.match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)/);
       const pages=pdf.match(/\/Type\s*\/Page\b/g)?.length;
       if(pages!==1||!box||Math.abs(Number(box[1])-w)>3||Math.abs(Number(box[2])-h)>3)
        throw Error('Unexpected '+size+' print dimensions or page count: '+JSON.stringify([box?.slice(1),pages]));
      }
     }
     if(result.success&&publicScreenshotPath!==null){
      const shot=await call('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false},sessionId);
      const bytes=Buffer.from(shot.data,'base64');
      if(bytes.length<1000||bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||bytes.readUInt32BE(16)!==width||bytes.readUInt32BE(20)!==height)
       throw Error('Unexpected public preview screenshot dimensions or format');
      await writeFile(publicScreenshotPath,bytes,{flag:'wx'});
     }
     return {...result,actualWidth:metrics.result.value};
    }
   }
   await new Promise(r=>setTimeout(r,100));
  }
  throw Error('Browser scenario timeout; last safe milestones: '+(qaSteps.length?qaSteps.slice(-12).join(','):'none; script or console events may not be running'));
 }finally{
  fail(Error('Browser finished'));socket?.close();
  if(child.exitCode===null){child.kill('SIGTERM');await Promise.race([new Promise(r=>child.once('exit',r)),new Promise(r=>setTimeout(r,1000))]);if(child.exitCode===null)child.kill('SIGKILL');}
  await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100});
 }
}
