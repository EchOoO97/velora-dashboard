// Real superadmin browser acceptance. The only API host is loopback Supabase.
// No production session, no remote deploy, no actual billing.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {execFileSync} from 'node:child_process';
import {runChromePage} from '../../tests/chrome-driver.mjs';
import {localStatus} from './write_local_edge_env.mjs';

const {api,anon,service}=localStatus();
if(api!=='http://127.0.0.1:54321')throw Error('Refusing non-local platform API');
const umdPath=process.env.VELORA_LOCAL_SUPABASE_UMD,runnerTemp=process.env.RUNNER_TEMP||'/tmp';
if(!umdPath||!umdPath.startsWith(runnerTemp+'/velora-browser-sdk/node_modules/')||!umdPath.endsWith('/supabase.js'))
 throw Error('Pinned browser Supabase UMD in temporary runner directory is required');
const umd=readFileSync(umdPath,'utf8');
assert.ok(umd.length>100000,'Browser SDK UMD not found');
async function apiPost(route,data,key,token){
 const url=api+route,headers={apikey:key,'Content-Type':'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 const response=await fetch(url,{method:'POST',headers,body:JSON.stringify(data),redirect:'manual',
  cache:'no-store',signal:AbortSignal.timeout(20000)});
 assert.equal(response.url,url);
 return {status:response.status,data:await response.json()};
}
function sql(query){return execFileSync('docker',['exec','-i','supabase_db_velora-portable-local',
 'psql','-U','postgres','-d','postgres','-X','-v','ON_ERROR_STOP=1','-At'],
 {input:query,encoding:'utf8',timeout:15000,stdio:['pipe','pipe','pipe']}).trim()}
const email='velora-platform-'+randomUUID()+'@example.invalid',password=randomBytes(27).toString('hex');
const created=await apiPost('/auth/v1/admin/users',{email,password,email_confirm:true},service,service);
assert.ok([200,201].includes(created.status),'Synthetic superadmin Auth account');
const owner=created.data.id||created.data.user?.id;
assert.match(owner,/^[0-9a-f-]{36}$/i);
const login=await apiPost('/auth/v1/token?grant_type=password',{email,password},anon);
assert.equal(login.status,200,'Local superadmin sign-in');
const st='abababab-abab-4bab-8bab-abababababab';
sql("INSERT INTO public.profiles(id,platform_role) VALUES ('"+owner+"','super_admin') ON CONFLICT(id) DO UPDATE SET platform_role='super_admin';\n"
 +"INSERT INTO public.stores(id,name,slug,status) VALUES ('"+st+"','QA Actual Platform Store','qa-actual-platform-store','active');\n"
 +"INSERT INTO public.subscriptions(store_id,plan_name,status,agreed_price,agreed_currency,billing_period,starts_at,ends_at)"
 +" VALUES ('"+st+"','اتفاق خاص','active',450,'EGP','monthly',now(),now()+interval '28 days');");
const src=name=>readFileSync(new URL('../../'+name,import.meta.url),'utf8');
let js=src('assets/platform-admin.js'),html=src('index.html');
const production='https://tmxdujzbhbygywxccoye.supabase.co';
const publishable='sb_publishable_D91tjBXNzor_RRbIwjr1Sg_0fwGfwg6';
assert.equal(js.split(production).length,2,'Exactly one platform backend origin');
assert.equal(js.split(publishable).length,2,'Exactly one platform frontend key');
js=js.replace(production,api).replace(publishable,anon);
assert.ok(!js.includes(production)&&!js.includes(publishable),'No production client settings in local UI');
const cdn='<script defer src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0"></script>';
assert.equal(html.split(cdn).length,2,'Original browser SDK tag changed');
html=html.replace(cdn,'<script defer src="/__qa/supabase.js"></script>');
html=html.replace('</body>','<script defer src="/__qa/platform-scenario.js"></script></body>');
const files=new Map([
 ['/index.html',['text/html',html]],['/assets/platform-admin.js',['application/javascript',js]],
 ['/assets/platform-admin.css',['text/css',src('assets/platform-admin.css')]],
 ['/__qa/supabase.js',['application/javascript',umd]],
 ['/__qa/platform-scenario.js',['application/javascript',src('backend/tests/platform_browser.scenario.js')]]
]);
const server=createServer((req,res)=>{
 const route=new URL(req.url,'http://127.0.0.1').pathname,item=files.get(route);
 if(!item){res.statusCode=404;res.end();return}
 res.setHeader('Content-Type',item[0]+'; charset=utf-8');res.setHeader('Cache-Control','no-store');res.end(item[1]);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
try{
 for(const width of [1440,390]){
  const result=await runChromePage('http://127.0.0.1:'+server.address().port+'/index.html',
   {width,height:width===390?844:1000,timeout:70000,startupTimeout:35000,
    preloadScript:'window.__LOCAL_PLATFORM_CREDENTIALS='+JSON.stringify({email,password})+';'});
  assert.equal(result.success,true,JSON.stringify(result).slice(0,900));
  assert.equal(result.actualWidth,width);
  assert.equal(result.checks.length,6);
  console.log('PASS REAL SUPERADMIN BROWSER '+width+': '+result.checks.join('; '));
 }
}finally{await new Promise(resolve=>server.close(resolve))}
