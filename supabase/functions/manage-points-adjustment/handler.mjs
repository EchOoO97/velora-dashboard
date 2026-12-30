// Shared by Deno and Node contract tests. Never accepts an actor ID from a client.
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,x-client-info,apikey,content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const send=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}});
async function readBody(req){
 if(Number(req.headers.get('content-length')||0)>4096)throw Object.assign(Error(),{http:413});
 if(!req.body)throw Object.assign(Error(),{http:400});
 const reader=req.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let size=0,text='';
 try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>4096){await reader.cancel();throw Object.assign(Error(),{http:413})}text+=decoder.decode(part.value,{stream:true})}text+=decoder.decode();return JSON.parse(text)}
 catch(error){throw Object.assign(Error(),{http:error.http===413?413:400})}finally{reader.releaseLock()}
}
export function makeHandler(createClient,env){
 return async function handle(req){
  if(req.method==='OPTIONS')return new Response('ok',{headers:{...cors,'Cache-Control':'no-store'}});
  if(req.method!=='POST')return send({error:'Method not allowed',code:'method'},405);
  const token=req.headers.get('Authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if(!token||token.length>8192)return send({error:'Unauthorized',code:'unauthorized'},401);
  let b;try{b=await readBody(req)}catch(e){return send({error:e.http===413?'Request too large':'Invalid JSON',code:'invalid'},e.http)}
  if(!b||typeof b!=='object'||Array.isArray(b)||!uuid(b.store_id)||!uuid(b.request_id)||!['submit','status','close'].includes(b.action))return send({error:'Invalid request',code:'invalid'},400);
  if(b.action==='submit'){
   if(!uuid(b.customer_id)||!Number.isSafeInteger(b.points)||b.points===0||Math.abs(b.points)>1000000||typeof b.reason!=='string'||b.reason.trim().length<3||b.reason.trim().length>250)return send({error:'Invalid adjustment data',code:'invalid'},400);
  }else if(['customer_id','points','reason'].some(k=>Object.hasOwn(b,k)))return send({error:'Unexpected adjustment data',code:'invalid'},400);
  try{
   const url=env('SUPABASE_URL'),keys=JSON.parse(env('SUPABASE_SECRET_KEYS')||'{}');
   if(!url||typeof keys.default!=='string'||!keys.default)return send({error:'Service unavailable',code:'unavailable'},503);
   const db=createClient(url,keys.default,{auth:{persistSession:false,autoRefreshToken:false}});
   const auth=await db.auth.getUser(token);
   if(auth.error||!auth.data?.user?.id)return send({error:'Unauthorized',code:'unauthorized'},401);
   const args={p_store_id:b.store_id.toLowerCase(),p_actor_id:auth.data.user.id,p_request_id:b.request_id.toLowerCase(),p_action:b.action};
   if(b.action==='submit')Object.assign(args,{p_customer_id:b.customer_id.toLowerCase(),p_points:b.points,p_reason:b.reason.trim()});
   const {data,error}=await db.rpc('manage_points_adjustment',args);
   if(error){const code=error.code;return send({error:code==='42501'?'Access denied':code==='22023'?'Invalid or closed request':code==='P0001'?'Adjustment rejected':'Could not confirm adjustment',code:code==='42501'?'denied':code==='22023'?'invalid':code==='P0001'?'rejected':'unavailable'},code==='42501'?403:code==='22023'?400:code==='P0001'?409:500)}
   if(!data||data.success!==true||data.request_id!==args.p_request_id||!['applied','closed','not_found'].includes(data.state))return send({error:'Could not confirm adjustment',code:'unavailable'},500);
   return send(data);
  }catch(_){return send({error:'Could not confirm adjustment',code:'unavailable'},500)}
 };
}
