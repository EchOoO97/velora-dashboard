/* Test-only services. No request is sent to Supabase, no real QR is generated. */
(() => {
'use strict';
function failFast(message){
 if(document.getElementById('qa-result'))return;
 const out=document.createElement('pre');out.id='qa-result';out.hidden=true;
 out.textContent=JSON.stringify({success:false,error:String(message),checks:[]});document.body.append(out);
}
window.addEventListener('error',event=>failFast(event.message));
window.addEventListener('unhandledrejection',event=>failFast(event.reason?.message||'Unhandled rejection'));
const token='a'.repeat(32),other='b'.repeat(32);
const qa=window.__memberQA={calls:[],copied:[],mode:'ok',held:[],qrMode:'ok',clipboardFail:false,aborted:0};
qa.reset=()=>{qa.calls=[];qa.copied=[];qa.mode='ok';qa.held=[];qa.qrMode='ok';qa.clipboardFail=false;qa.aborted=0;window.QRCode=QRCode;qa.card={store_name:'QA Coffee',customer_name:'QA Member',serial_number:'QA-001',points_balance:250,points_enabled:true};};qa.reset();
const timer=window.setTimeout.bind(window);
window.setTimeout=(fn,ms,...args)=>timer(fn,ms===15000?80:ms,...args);
Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{if(qa.clipboardFail)throw Error('clipboard blocked');qa.copied.push(value);}}});
function QRCode(host,options){if(qa.qrMode==='throw')throw Error('QR render error');const item=document.createElement('span');item.dataset.qr=options.text;item.textContent='QA QR PLACEHOLDER';host.append(item);}
QRCode.CorrectLevel={M:0};window.QRCode=QRCode;
const response=(card,status=200)=>({ok:status===200,status,json:async()=>({success:true,card})});
window.fetch=async(url,options)=>{
 const body=JSON.parse(options.body);qa.calls.push({url,body,method:options.method,cache:options.cache,credentials:options.credentials,referrerPolicy:options.referrerPolicy});
 options.signal.addEventListener('abort',()=>{qa.aborted++;});
 if(qa.mode==='offline')throw Error('private backend diagnostic '+token);
 if(qa.mode==='timeout')return new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError'))));
 if(qa.mode==='hold')return new Promise(resolve=>qa.held.push({resolve,body}));
 if(qa.mode==='badjson')return {ok:true,status:200,json:async()=>{throw SyntaxError('secret '+token)}};
 if(qa.mode==='invalid')return response({...qa.card,points_balance:'NaN'});
 if(qa.mode==='denied')return response(null,404);
 if(qa.mode==='limited')return response(null,429);
 return response({...qa.card,...(body.public_token===other?{customer_name:'Second Member',points_balance:99}:{})});
};
qa.release=(index,card=qa.card)=>qa.held[index].resolve(response(card));
})();
