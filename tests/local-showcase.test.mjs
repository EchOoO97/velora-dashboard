import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalShowcaseServer} from '../scripts/local-showcase.mjs';

async function withServer(fn){
 const server=createLocalShowcaseServer();
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 try{await fn('http://127.0.0.1:'+server.address().port)}
 finally{await new Promise(resolve=>server.close(resolve))}
}
test('local showcase serves exactly the two allowed static files and no live client',()=>withServer(async origin=>{
 const page=await fetch(origin+'/');
 assert.equal(page.status,200);
 const html=await page.text();
 assert.match(html,/5Roosters/);
 assert.match(html,/سليم الحلاق/);
 assert.match(html,/assets\/brand-showcase\.js/);
 assert.doesNotMatch(html,/supabase\.co|sb_publishable_|fetch\(|<form\b|<input\b/);
 const script=await fetch(origin+'/assets/brand-showcase.js');
 assert.equal(script.status,200);
 const js=await script.text();
 assert.match(js,/stamps/);assert.match(js,/points/);
 assert.doesNotMatch(js,/fetch\(|supabase\.co|sb_publishable_/);
 for(const response of [page,script]){
  assert.match(response.headers.get('content-security-policy'),/connect-src 'none'/);
  assert.match(response.headers.get('content-security-policy'),/script-src 'self'/);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.equal(response.headers.get('referrer-policy'),'no-referrer');
 }
}));
test('local showcase rejects private app paths and write requests',()=>withServer(async origin=>{
 for(const item of ['/index.html','/store-dashboard.html','/card.html','/supabase/functions/register/index.ts','/.env','/tests/smoke.test.mjs','/wallet/native-pass-model.mjs']){
  const response=await fetch(origin+item);
  assert.equal(response.status,404,item+' must not be served');
 }
 const post=await fetch(origin+'/',{method:'POST',body:'not-allowed'});
 assert.equal(post.status,405);
 assert.equal(post.headers.get('allow'),'GET, HEAD');
 const head=await fetch(origin+'/',{method:'HEAD'});
 assert.equal(head.status,200);assert.equal(await head.text(),'');
}));
