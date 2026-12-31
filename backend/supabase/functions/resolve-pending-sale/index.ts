import {createClient} from "npm:@supabase/supabase-js@2.121.0";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const send=(d:unknown,status=200)=>new Response(JSON.stringify(d),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const uuid=(v:unknown)=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return send({error:"Method not allowed"},405);
 try{
 const token=req.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return send({error:"Unauthorized"},401);
 const key=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default,url=Deno.env.get("SUPABASE_URL");if(!key||!url)return send({error:"Configuration unavailable"},500);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:auth,error:ae}=await db.auth.getUser(token);if(ae||!auth.user)return send({error:"Unauthorized"},401);
 if(!req.body)return send({error:"Invalid JSON"},400);
 const reader=req.body.getReader(),decoder=new TextDecoder();let size=0,raw="";
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2048){await reader.cancel();return send({error:"Request too large"},413)}raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode();
 let b;try{b=JSON.parse(raw)}catch(_){return send({error:"Invalid JSON"},400)}
 if(!b||!uuid(b.store_id)||!uuid(b.request_id)||!["status","close"].includes(b.action))return send({error:"Invalid request"},400);
 const {data,error}=await db.rpc("resolve_pending_sale",{p_store_id:b.store_id,p_actor_id:auth.user.id,p_request_id:b.request_id,p_close:b.action==="close"});
 if(error)return send({error:error.code==="42501"?"ليس لديك صلاحية مراجعة هذا الطلب":"تعذر التحقق من الفاتورة"},error.code==="42501"?403:500);
 return send(data);
 }catch(_){return send({error:"تعذر التحقق من الفاتورة"},500)}
});