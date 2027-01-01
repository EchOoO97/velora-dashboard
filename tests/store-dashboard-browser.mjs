import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {runChromePage} from './chrome-driver.mjs';
import {hardenStoreDashboard} from '../scripts/store-session-hardening.mjs';
import {hardenPointsAdjustment} from '../scripts/store-points-adjustment.mjs';
import {compileDeploymentText,deploymentHeaders} from '../scripts/deployment-config.mjs';
import {STAGING_CONFIG} from './deployment-fixture.mjs';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const original=read('public/store-dashboard.html');
assert.equal(original,hardenPointsAdjustment(hardenStoreDashboard(compileDeploymentText('store-dashboard.html',read('store-dashboard.html'),STAGING_CONFIG))),'test the exact staged published session shell');
const manifest=JSON.parse(read('public/velora-deployment.json'));
assert.equal(manifest.mode,'staging');assert.equal(manifest.projectRef,STAGING_CONFIG.projectRef);assert.equal(manifest.appOrigin,STAGING_CONFIG.appOrigin);
assert.ok(!original.includes('__storeQA'),'fixtures must not be shipped');
const html=original.replace(/<script src="https:\/\/cdn[^>]+><\/script>/,'<script src="/__qa/store-fixture.js"></script>')
 .replace(/<link[^>]+(?:fonts\.googleapis|fonts\.gstatic)[^>]*>/g,'')
 .replace('</body>','<script defer src="/__qa/store-scenarios.js"></script></body>');
const config={headers:deploymentHeaders(STAGING_CONFIG)};
const files=new Map([
 ['/store.webmanifest',['application/manifest+json',read('public/store.webmanifest')]],
 ...[192,512].map(n=>['/assets/store-'+n+'.png',['image/png',readFileSync(new URL('public/assets/store-'+n+'.png',root))]]),
 ['/store-dashboard.html',['text/html',html]],['/velora-ui.css',['text/css',read('public/velora-ui.css')]],
 ['/__qa/store-fixture.js',['text/javascript',read('tests/store-dashboard.fixture.js')]],
 ['/__qa/store-scenarios.js',['text/javascript',read('tests/store-dashboard.scenarios.js')]]
]);
const server=createServer((req,res)=>{
 const path=new URL(req.url,'http://127.0.0.1').pathname,item=files.get(path);
 if(!item){res.statusCode=404;res.end();return;}
 for(const rule of config.headers||[])if(new RegExp('^'+rule.source+'$').test(path))for(const h of rule.headers)res.setHeader(h.key,h.value);
 res.setHeader('Content-Type',item[0]+'; charset=utf-8');res.end(item[1]);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const cases=['campaign-search','customer-activity','loyalty-retention','loyalty-reconciliation','overview','premium-ui','launch-points','launch-stamps','launch-hybrid','admin','cashier','expired','sdk-missing','read-switch','stale-form','mutation-lock','mutation-logout','failed-write','signout-pending','signout-error','external-signout','login-race','page-restore','report-csv','stale-report','failed-report','wallet-link-refresh-failure','wallet-disable-refresh-failure','wallet-link-store-switch','wallet-designer-points','wallet-designer-stamps','designer-min','designer-hybrid','loyalty-points','loyalty-stamps','loyalty-hybrid','viewport','designer-cover-crop'];
try{
 const responsive=cases.filter(name=>/^(campaign-search|customer-activity|premium-ui|launch-hybrid|loyalty-|wallet-designer-|designer-|viewport)/.test(name));
 for(const width of [1440,390,320,820])for(const name of (width===320||width===820?responsive:cases)){
  const result=await runChromePage('http://127.0.0.1:'+server.address().port+'/store-dashboard.html?case='+name,{width,height:width===320?568:width===390?844:width===820?1180:1000,timeout:15000});
  assert.equal(result.success,true,JSON.stringify(result));assert.equal(result.actualWidth,width);assert.deepEqual(result.checks,[name]);
  console.log('PASS built store dashboard '+width+' '+name+' (mock Auth/API; real DOM and CSV bytes)');
 }
}finally{await new Promise(r=>server.close(r));}
