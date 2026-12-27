import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';

// Dependency-free CDP runner: emulate the real viewport instead of Chrome CLI's minimum window width.
export async function runChromePage(url,{width=1440,height=1000,timeout=25000}={}){
 if(![1440,390].includes(width)||!Number.isInteger(height)||height<500)throw Error('Unsupported QA viewport');
 const origin=new URL(url);if(origin.hostname!=='127.0.0.1')throw Error('QA browser is restricted to the local fixture server');
 const profile=await mkdtemp(path.join(tmpdir(),'velora-chrome-'));
 const child=spawn(process.env.CHROME_BIN||'google-chrome',[
  '--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--disable-gpu',
  '--no-first-run','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'
 ],{stdio:['ignore','ignore','pipe']});
 let socket,closed=false,stderr='',sequence=0;const waiting=new Map();
 const fail=error=>{for(const item of waiting.values()){clearTimeout(item.timer);item.reject(error)}waiting.clear()};
 try{
  const endpoint=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Chrome startup timeout')),10000);
   child.once('error',e=>{clearTimeout(timer);reject(e)});
   child.once('exit',()=>{clearTimeout(timer);reject(Error('Chrome exited during startup'))});
   child.stderr.on('data',bytes=>{stderr=(stderr+bytes.toString()).slice(-8192);const match=stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);if(match){clearTimeout(timer);resolve(match[1])}});
  });
  socket=new WebSocket(endpoint);
  socket.addEventListener('message',event=>{const msg=JSON.parse(event.data);if(msg.id&&waiting.has(msg.id)){const item=waiting.get(msg.id);waiting.delete(msg.id);clearTimeout(item.timer);msg.error?item.reject(Error(msg.error.message)):item.resolve(msg.result)}});
  socket.addEventListener('close',()=>{closed=true;fail(Error('Chrome debugger disconnected'))});
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Debugger connection timeout')),10000);socket.addEventListener('open',()=>{clearTimeout(timer);resolve()},{once:true});socket.addEventListener('error',()=>{clearTimeout(timer);reject(Error('Chrome debugger connection failed'))},{once:true})});
  function call(method,params={},sessionId){
   if(closed)throw Error('Debugger closed');
   return new Promise((resolve,reject)=>{const id=++sequence;const timer=setTimeout(()=>{waiting.delete(id);reject(Error('Debugger timeout: '+method))},10000);waiting.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}))});
  }
  const target=await call('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await call('Target.attachToTarget',{targetId:target.targetId,flatten:true});
  await call('Page.enable',{},sessionId);await call('Runtime.enable',{},sessionId);
  await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<600},sessionId);
  const navigation=await call('Page.navigate',{url},sessionId);if(navigation.errorText)throw Error('Navigation failed: '+navigation.errorText);
  const started=Date.now();
  while(Date.now()-started<timeout){
   const output=await call('Runtime.evaluate',{expression:"document.getElementById('qa-result')?.textContent||''",returnByValue:true},sessionId);
   if(output.result?.value){
    const result=JSON.parse(output.result.value);
    // A long diagnostic <pre> is not part of the app's mobile layout.
    const metrics=await call('Runtime.evaluate',{expression:"(()=>{document.getElementById('qa-result').hidden=true;return window.innerWidth})()",returnByValue:true},sessionId);
    return {...result,actualWidth:metrics.result.value};
   }
   await new Promise(r=>setTimeout(r,100));
  }
  throw Error('Browser scenario timeout; no qa-result reported');
 }finally{
  fail(Error('Browser finished'));socket?.close();
  if(child.exitCode===null){child.kill('SIGTERM');await Promise.race([new Promise(r=>child.once('exit',r)),new Promise(r=>setTimeout(r,1000))]);if(child.exitCode===null)child.kill('SIGKILL');}
  await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100});
 }
}
