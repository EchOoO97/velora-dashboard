import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {runChromePage} from './chrome-driver.mjs';
import {deploymentHeaders} from '../scripts/deployment-config.mjs';
import {STAGING_CONFIG} from './deployment-fixture.mjs';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const built=read('public/store-dashboard.html');
assert.ok(built.includes("call('manage-points-adjustment'"));
assert.ok(!built.includes('call("adjust-customer-points"'));
assert.equal(JSON.parse(read('public/velora-deployment.json')).projectRef,STAGING_CONFIG.projectRef);
const html=built.replace(/<script src="https:\/\/cdn[^>]+><\/script>/,'<script src="/__qa/store-fixture.js"></script><script src="/__qa/points-fixture.js"></script>')
.replace(/<link[^>]+(?:fonts\.googleapis|fonts\.gstatic)[^>]*>/g,'')
.replace('</body>','<script defer src="/__qa/points-scenarios.js"></script></body>');
const entries=new Map([['/store-dashboard.html',['text/html',html]],['/velora-ui.css',['text/css',read('public/velora-ui.css')]],['/__qa/store-fixture.js',['text/javascript',read('tests/store-dashboard.fixture.js')]],['/__qa/points-fixture.js',['text/javascript',read('tests/points-adjustment.fixture.js')]],['/__qa/points-scenarios.js',['text/javascript',read('tests/points-adjustment.scenarios.js')]]]);
const server=createServer((req,res)=>{const p=new URL(req.url,'http://127.0.0.1').pathname,item=entries.get(p);if(!item){res.statusCode=404;res.end();return}for(const rule of deploymentHeaders(STAGING_CONFIG))if(new RegExp('^'+rule.source+'$').test(p))for(const h of rule.headers)res.setHeader(h.key,h.value);res.setHeader('Content-Type',item[0]+'; charset=utf-8');res.end(item[1])});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const cases=['success','debit','invalid','cancel-confirm','double-submit','lost-response','close-applied','close-missing','restored','malformed','corrupt-marker','storage-failure','store-switch','logout-during','large-balance'];
try{for(const width of [1440,390])for(const c of cases){const result=await runChromePage('http://127.0.0.1:'+server.address().port+'/store-dashboard.html?case='+c,{width,height:width===390?844:1000,timeout:10000});assert.equal(result.success,true,JSON.stringify(result));assert.deepEqual(result.checks,[c]);assert.equal(result.actualWidth,width);console.log('PASS points adjustment '+width+' '+c+' (built UI, mock Auth/API; no real balance change)')}}finally{await new Promise(r=>server.close(r))}
